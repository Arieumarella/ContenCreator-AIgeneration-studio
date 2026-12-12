import { join, dirname, relative } from 'path'
import { fileURLToPath } from 'url'
import { existsSync, mkdirSync, writeFileSync, readFileSync, copyFileSync, unlinkSync } from 'fs'
import { spawn } from 'child_process'
import axios from 'axios'
import sharp from 'sharp'
import { getDb } from '../db/index.js'
import { generateSpeech } from './tts.js'
import { validateVoiceProfileReady } from './voice_cloning.js'
import { generateImage } from './image_gen.js'
import { transcribeAudio, getAudioDuration } from './transcription.js'
import { generateSubtitle, selectRandomBacksound } from './renderer.js'
import { getEngineAdapter, getDecryptedEngineConfig } from './engines/index.js'

const __dirname = dirname(fileURLToPath(import.meta.url))
const UPLOAD_DIR = join(__dirname, '..', '..', 'uploads')
const RAW_DIR = join(UPLOAD_DIR, 'raw_videos')
const CLIPS_DIR = join(UPLOAD_DIR, 'clips')
const THUMBS_DIR = join(UPLOAD_DIR, 'thumbnails')
const SUBS_DIR = join(UPLOAD_DIR, 'subtitles')

for (const dir of [RAW_DIR, CLIPS_DIR, THUMBS_DIR, SUBS_DIR]) {
  if (!existsSync(dir)) {
    mkdirSync(dir, { recursive: true })
  }
}

const DURATION_BLUEPRINTS = {
  '15-30s': { minScenes: 3, maxScenes: 4, wordsRange: '14-24', secPerScene: 6, label: '15-30 detik (Short / Iklan Cepat)' },
  '30-60s': { minScenes: 4, maxScenes: 6, wordsRange: '20-34', secPerScene: 8, label: '30-60 detik (Shorts / Reels / TikTok)' },
  '1-3m': { minScenes: 7, maxScenes: 9, wordsRange: '40-60', secPerScene: 16, label: '1-3 menit (Penjelasan / Review Menengah)' },
  '5-15m': { minScenes: 12, maxScenes: 15, wordsRange: '110-145', secPerScene: 50, label: '5-15 menit (YouTube Dokumenter / Esai Panjang)' },
}

function esc(p) {
  return String(p || '').replace(/\\/g, '/')
}

function parseJsonSafe(val, fallback) {
  if (val === null || val === undefined || val === '') return fallback
  if (typeof val === 'object') return val
  try {
    return JSON.parse(val)
  } catch {
    return fallback
  }
}

function getDimensions(aspectRatio) {
  if (aspectRatio === '16:9') return { width: 1280, height: 720 }
  if (aspectRatio === '1:1') return { width: 720, height: 720 }
  return { width: 720, height: 1280 }
}

function escapeXml(str) {
  return String(str || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;')
}

function wrapLines(text, maxChars = 28, maxLines = 2) {
  const words = String(text || '').trim().split(/\s+/).filter(Boolean)
  const lines = []
  let curr = ''
  for (const w of words) {
    if ((curr + ' ' + w).trim().length <= maxChars) {
      curr = (curr + ' ' + w).trim()
    } else {
      if (curr) lines.push(curr)
      curr = w
      if (lines.length >= maxLines) break
    }
  }
  if (curr && lines.length < maxLines) lines.push(curr)
  return lines
}

function formatRupiahCompact(val) {
  if (val === null || val === undefined || val === '') return null
  const num = Number(val)
  if (!Number.isFinite(num)) return null
  return new Intl.NumberFormat('id-ID', { style: 'currency', currency: 'IDR', maximumFractionDigits: 0 }).format(num)
}

function formatDurationString(sec) {
  const safe = Math.max(0, Math.floor(sec || 0))
  const m = Math.floor(safe / 60)
  const s = safe % 60
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`
}

function runFFmpeg(args) {
  return new Promise((resolve, reject) => {
    const proc = spawn('ffmpeg', args)
    let stderr = ''
    proc.stderr.on('data', (d) => { stderr += d.toString() })
    proc.on('close', (code) => {
      if (code === 0) resolve()
      else reject(new Error(`FFmpeg Studio gagal (code ${code}): ${stderr.slice(-500)}`))
    })
    proc.on('error', reject)
  })
}

function hasAudioStream(filePath) {
  return new Promise((resolve) => {
    const proc = spawn('ffprobe', [
      '-v', 'error',
      '-select_streams', 'a',
      '-show_entries', 'stream=codec_type',
      '-of', 'default=noprint_wrappers=1:nokey=1',
      filePath,
    ])
    let stdout = ''
    proc.stdout.on('data', (d) => { stdout += d.toString() })
    proc.on('close', () => resolve(stdout.trim().length > 0))
    proc.on('error', () => resolve(false))
  })
}

/**
 * Convert a local image file to a Data URI for third-party Image-to-Video APIs when no public URL is available.
 */
export function fileToDataUri(filePath) {
  if (!filePath || !existsSync(filePath)) return null
  const lower = filePath.toLowerCase()
  let mime = 'image/jpeg'
  if (lower.endsWith('.png')) mime = 'image/png'
  else if (lower.endsWith('.webp')) mime = 'image/webp'
  const b64 = readFileSync(filePath).toString('base64')
  return `data:${mime};base64,${b64}`
}

export async function updateStudioJobStatus(jobId, status, errorMsg = null) {
  const db = getDb()
  if (errorMsg !== null) {
    await db.execute(
      `UPDATE jobs SET status = ?, error_message = ?, updated_at = NOW() WHERE id = ?`,
      [status, errorMsg, jobId]
    )
  } else {
    await db.execute(
      `UPDATE jobs SET status = ?, error_message = NULL, updated_at = NOW() WHERE id = ?`,
      [status, jobId]
    )
  }
}

/**
 * Load multiple asset rows by ID, preserving input order.
 */
export async function loadAssetsByIds(assetIds = [], userId = null) {
  const cleanIds = Array.from(
    new Set((Array.isArray(assetIds) ? assetIds : []).map((id) => String(id || '').trim()).filter(Boolean))
  )
  if (cleanIds.length === 0) return []
  const db = getDb()
  const placeholders = cleanIds.map(() => '?').join(',')
  const [rows] = await db.execute(
    `SELECT a.*, b.name AS brand_name
     FROM assets a
     LEFT JOIN brands b ON b.id = a.brand_id
     WHERE a.id IN (${placeholders})${userId ? ' AND a.user_id = ?' : ''}`,
    userId ? [...cleanIds, userId] : cleanIds
  )
  const byId = new Map(rows.map((r) => [r.id, r]))
  return cleanIds.map((id) => byId.get(id)).filter(Boolean)
}

/**
 * Build a concise context-grounding block from uploaded PDF or TXT/MD documents.
 */
export function buildDocumentContextBlock(attachedAssets = []) {
  const docs = (Array.isArray(attachedAssets) ? attachedAssets : []).filter(
    (a) => (a.type === 'pdf' || a.type === 'text') && a.extracted_text && String(a.extracted_text).trim()
  )
  if (docs.length === 0) return ''

  let budget = 6000
  const parts = []
  for (const doc of docs) {
    if (budget <= 0) break
    const slice = String(doc.extracted_text).trim().slice(0, budget)
    budget -= slice.length
    parts.push(`[Dokumen: ${doc.original_name}]\n${slice}`)
  }

  return `\nSUMBER DOKUMEN / PDF PENGGUNA (REFERENSI FAKTA UTAMA):
${parts.join('\n\n')}
Instruksi Dokumen: Gunakan isi, angka, rumus, dan argumen dari dokumen di atas secara akurat ke dalam naskah tanpa mengarang fakta di luar konteks.`
}

function collectVisualAssetCandidates(attachedAssets = []) {
  const list = []
  for (const asset of attachedAssets) {
    if (!asset) continue
    if (asset.type === 'image' && asset.file_path && existsSync(asset.file_path)) {
      list.push({ assetId: asset.id, pageIndex: null, mediaType: 'image', path: asset.file_path })
    } else if (asset.type === 'video' && asset.file_path && existsSync(asset.file_path)) {
      list.push({ assetId: asset.id, pageIndex: null, mediaType: 'video', path: asset.file_path })
    } else if (asset.type === 'pdf') {
      const pages = parseJsonSafe(asset.extracted_pages_json, [])
      const validPages = Array.isArray(pages) ? pages.filter((p) => p?.imagePath && existsSync(p.imagePath)) : []
      for (const p of validPages.slice(0, 4)) {
        list.push({
          assetId: asset.id,
          pageIndex: Math.max(0, (p.page || 1) - 1),
          mediaType: 'image',
          path: p.imagePath,
        })
      }
    }
  }
  return list
}

/**
 * Load job, brand, product, style, attached assets, and ordered storyboard scenes from MySQL.
 */
export async function loadStudioContext(jobId) {
  const db = getDb()
  const [jobRows] = await db.execute(`SELECT * FROM jobs WHERE id = ?`, [jobId])
  if (jobRows.length === 0) return null
  const job = jobRows[0]

  let brand = null
  if (job.brand_id) {
    const [bRows] = await db.execute(`SELECT * FROM brands WHERE id = ?`, [job.brand_id])
    if (bRows.length > 0) brand = bRows[0]
  }

  let product = null
  if (job.product_id) {
    const [pRows] = await db.execute(`SELECT * FROM brand_products WHERE id = ?`, [job.product_id])
    if (pRows.length > 0) {
      const raw = pRows[0]
      const assets = parseJsonSafe(raw.assets_json, [])
      product = {
        ...raw,
        assets: Array.isArray(assets) ? assets : [],
      }
    }
  }

  let style = null
  if (job.style_id) {
    const [sRows] = await db.execute(`SELECT * FROM video_styles WHERE id = ?`, [job.style_id])
    if (sRows.length > 0) {
      const raw = sRows[0]
      style = {
        ...raw,
        supportedEngines: parseJsonSafe(raw.supported_engines_json, ['local_ffmpeg']),
        engineConfig: parseJsonSafe(raw.engine_config_json, {}),
      }
    }
  }

  const [sceneRows] = await db.execute(
    `SELECT * FROM studio_scenes WHERE job_id = ? ORDER BY scene_index ASC`,
    [jobId]
  )

  const attachedIds = parseJsonSafe(job.attached_asset_ids_json, [])
  const sceneAssetIds = sceneRows.map((s) => s.workspace_asset_id).filter(Boolean)
  const allAssets = await loadAssetsByIds([...(Array.isArray(attachedIds) ? attachedIds : []), ...sceneAssetIds], job.user_id)
  const sceneAssetsMap = new Map(allAssets.map((a) => [a.id, a]))
  const attachedAssets = (Array.isArray(attachedIds) ? attachedIds : [])
    .map((id) => sceneAssetsMap.get(id))
    .filter(Boolean)

  return { job, brand, product, style, scenes: sceneRows, attachedAssets, sceneAssetsMap }
}

function buildManualStoryboard(prompt, manualScenes, { product, engineProvider, engineModel, renderMode, attachedAssets = [] }) {
  const productAssets = Array.isArray(product?.assets)
    ? product.assets.filter((a) => a.type === 'image' || a.type === 'video')
    : []
  const attachedMap = new Map((attachedAssets || []).map((a) => [a.id, a]))

  const normalized = manualScenes.map((s) => {
    const matchedAsset = s.productAssetId
      ? productAssets.find((a) => a.id === s.productAssetId)
      : null
    const wsAssetId = s.workspaceAssetId || s.workspace_asset_id || null
    const matchedWsAsset = wsAssetId ? attachedMap.get(wsAssetId) : null

    let visualSource = s.visualSource || s.visual_source
    let mediaType = s.mediaType || s.media_type

    if (!visualSource) {
      if (wsAssetId) {
        visualSource = 'workspace_asset'
      } else if (matchedAsset) {
        visualSource = 'product_asset'
      } else if (engineProvider && engineProvider !== 'local_ffmpeg' && renderMode === 'scene_based') {
        visualSource = 'ai_video'
      } else {
        visualSource = 'ai_image'
      }
    }
    if (!mediaType) {
      if (matchedWsAsset) {
        mediaType = matchedWsAsset.type === 'video' ? 'video' : 'image'
      } else if (matchedAsset) {
        mediaType = matchedAsset.type === 'video' ? 'video' : 'image'
      } else {
        mediaType = visualSource === 'ai_video' ? 'video' : 'image'
      }
    }

    const rawPageIdx = s.assetPageIndex ?? s.asset_page_index
    const assetPageIndex = (rawPageIdx !== undefined && rawPageIdx !== null && rawPageIdx !== '')
      ? Math.max(0, parseInt(rawPageIdx, 10) || 0)
      : (matchedWsAsset?.type === 'pdf' ? 0 : null)

    return {
      headline_overlay: (s.headlineOverlay ?? s.headline_overlay ?? '').trim() || null,
      narration_text: (s.narrationText ?? s.narration_text ?? '').trim() || prompt,
      media_type: mediaType,
      visual_source: visualSource,
      visual_prompt: (s.visualPrompt ?? s.visual_prompt ?? prompt).trim(),
      motion_prompt: (s.motionPrompt ?? s.motion_prompt ?? 'zoom_in').trim(),
      product_asset_id: matchedAsset?.id || s.productAssetId || s.product_asset_id || null,
      workspace_asset_id: wsAssetId,
      asset_page_index: assetPageIndex,
      trim_start_sec: Math.max(0, Number(s.trimStartSec ?? s.trim_start_sec) || 0),
      engine_provider: s.engineProvider || s.engine_provider || engineProvider || 'local_ffmpeg',
      engine_model: s.engineModel || s.engine_model || engineModel || null,
      duration_sec: Number(s.durationSec ?? s.duration_sec) || 5,
    }
  })

  return {
    title: prompt.slice(0, 120),
    youtube_title: `${prompt.slice(0, 85)} #Shorts`,
    youtube_description: product
      ? `${prompt}\n\nLink Produk: ${product.affiliate_url || product.product_url || ''}`.trim()
      : prompt,
    tiktok_caption: `${prompt.slice(0, 120)} #fyp`,
    cta_text: 'Tulis pendapatmu di kolom komentar!',
    scenes: normalized,
  }
}

/**
 * Generate a structured multi-scene storyboard via DeepSeek (or normalize manualScenes if supplied),
 * grounded in active Workspace Brand Kit, Style preset, attached PDF/TXT docs, and Product Catalog data.
 */
export async function generateStudioStoryboard({
  prompt,
  brand = null,
  product = null,
  style = null,
  attachedAssets = [],
  durationPreset = '30-60s',
  engineProvider = 'local_ffmpeg',
  engineModel = null,
  renderMode = 'scene_based',
  deepseekKey,
  manualScenes = null,
}) {
  if (Array.isArray(manualScenes) && manualScenes.length > 0) {
    return buildManualStoryboard(prompt, manualScenes, {
      product,
      engineProvider,
      engineModel,
      renderMode,
      attachedAssets,
    })
  }

  if (!deepseekKey) {
    throw new Error('API Key DeepSeek wajib diisi untuk menyusun naskah & storyboard otomatis')
  }

  const bp = DURATION_BLUEPRINTS[durationPreset] || DURATION_BLUEPRINTS['30-60s']

  const brandBlock = brand
    ? `KONTEKS WORKSPACE / BRAND KIT:
- Nama Brand/Persona: ${brand.name}
- Tipe Workspace: ${brand.brand_type} (${brand.brand_type === 'content' ? 'Konten Edukasi/Persona NON-JUALAN' : brand.brand_type === 'store' ? 'Toko Online / Affiliate Jualan' : 'Hybrid Edukasi + Promosi'})
- Niche: ${brand.niche || '-'}
- Gaya Bahasa (Tone of Voice): ${brand.tone_of_voice || 'informatif'}
- Karakter/Persona AI: ${brand.persona_description || '-'}
- Default CTA: ${brand.default_cta || '-'}`
    : 'KONTEKS WORKSPACE: Umum (tanpa brand spesifik)'

  const productBlock = product
    ? `DATA PRODUK KATALOG:
- Nama Produk: ${product.name}
- Marketplace: ${product.marketplace || 'shopee'}
- Harga Normal: ${formatRupiahCompact(product.price) || '-'}
- Harga Promo: ${formatRupiahCompact(product.promo_price) || '-'}
- Deskripsi & Keunggulan: ${product.description || '-'}
- Link Produk/Affiliate: ${product.affiliate_url || product.product_url || '-'}`
    : ''

  const styleBlock = style
    ? `STYLE VIDEO TERPILIH:
- Nama Style: ${style.name} (${style.category})
- Instruksi Struktur Naskah: ${style.script_prompt_template || '-'}
- Gaya Visual: ${style.visual_prompt_style || '-'}`
    : ''

  const documentBlock = buildDocumentContextBlock(attachedAssets)

  const systemPrompt = `Kamu adalah Creative Director & Scriptwriter AI profesional untuk platform AI Video Studio.
Tugasmu menyusun storyboard multi-scene + metadata copywriting siap publish berdasarkan topik/brief pengguna, Brand Kit, Style, dokumen terlampir, dan Produk (jika ada).

TARGET DURASI & STRUKTUR:
- Target durasi total: ${bp.label}
- Buat TEPAT antara ${bp.minScenes} sampai ${bp.maxScenes} scene berurutan.
- Panjang narasi suara (narration_text) per scene: sekitar ${bp.wordsRange} kata (mengalir alami, jangan kaku).
- Untuk setiap scene sertakan:
  1. "headline_overlay": Judul singkat layar (maks 5 kata, boleh kosong "" pada scene tengah jika tidak perlu).
  2. "narration_text": Teks narasi Bahasa Indonesia untuk dibacakan TTS/Avatar sesuai Tone Brand Kit.
  3. "visual_prompt": Prompt deskripsi visual berbahasa Inggris yang detail (tanpa teks di dalam gambar) sesuai gaya visual style.
  4. "motion_prompt": Instruksi gerak kamera singkat berbahasa Inggris atau preset ("zoom_in", "zoom_out", "pan_left", "pan_right", atau deskripsi dolly/orbit jika memakai AI Video).
  5. "duration_sec": Estimasi durasi detik (angka bulat antara 4 dan 65, mendekati ${bp.secPerScene}).

${brandBlock}
${productBlock}
${styleBlock}
${documentBlock}

ATURAN FORMAT KELUARAN:
Kembalikan HANYA JSON murni valid tanpa markdown backticks, tanpa komentar, tanpa newline di dalam string, dan hindari tanda kutip ganda (") di dalam isi string (gunakan tanda kutip tunggal ' jika perlu).
Skema JSON:
{
  "title": "Judul utama video yang menarik",
  "youtube_title": "Judul SEO YouTube (maks 95 karakter)",
  "youtube_description": "Deskripsi YouTube informatif + CTA + hashtag relevan",
  "tiktok_caption": "Hook singkat + konteks + hashtag niche #fyp",
  "cta_text": "Kalimat CTA penutup sesuai brand/produk",
  "scenes": [
    {
      "headline_overlay": "Judul Layar Singkat",
      "narration_text": "Narasi scene 1...",
      "visual_prompt": "Detailed English visual prompt...",
      "motion_prompt": "zoom_in",
      "duration_sec": ${bp.secPerScene}
    }
  ]
}`

  const userMessage = `Buat storyboard lengkap untuk ide/brief berikut: "${prompt}"`

  let parsed = null
  for (let attempt = 1; attempt <= 3; attempt++) {
    const res = await axios.post(
      'https://api.deepseek.com/chat/completions',
      {
        model: 'deepseek-v4-flash',
        messages: [
          { role: 'system', content: systemPrompt },
          { role: 'user', content: userMessage },
        ],
        temperature: 0.45,
      },
      {
        headers: {
          Authorization: `Bearer ${deepseekKey}`,
          'Content-Type': 'application/json',
        },
        timeout: 120000,
      }
    )

    let content = res.data?.choices?.[0]?.message?.content || ''
    content = content.replace(/```json\s*/gi, '').replace(/```\s*/g, '').trim()
    const sIdx = content.indexOf('{')
    const eIdx = content.lastIndexOf('}')
    if (sIdx === -1 || eIdx === -1) {
      if (attempt === 3) throw new Error('DeepSeek tidak mengembalikan blok JSON storyboard yang valid')
      continue
    }

    const cleaned = content.slice(sIdx, eIdx + 1).replace(/,\s*([}\]])/g, '$1')
    try {
      const obj = JSON.parse(cleaned)
      if (Array.isArray(obj.scenes) && obj.scenes.length > 0) {
        parsed = obj
        break
      }
    } catch (err) {
      if (attempt === 3) throw new Error(`Gagal parsing JSON storyboard: ${err.message}`)
    }
  }

  if (!parsed) throw new Error('Gagal menghasilkan scene storyboard')

  const productAssets = Array.isArray(product?.assets)
    ? product.assets.filter((a) => (a.type === 'image' || a.type === 'video') && a.path && existsSync(a.path))
    : []
  const attachedVisuals = collectVisualAssetCandidates(attachedAssets)

  const defaultNonProductSource = (engineProvider && engineProvider !== 'local_ffmpeg' && renderMode === 'scene_based')
    ? 'ai_video'
    : 'ai_image'

  const scenes = parsed.scenes.map((sc, idx) => {
    // Round-robin attach product assets when product has media files
    const assignedProduct = productAssets.length > 0 && (idx === 0 || idx % 2 === 1 || idx < productAssets.length)
      ? productAssets[idx % productAssets.length]
      : null

    // If no product asset on this scene, optionally attach uploaded workspace visual/B-Roll/PDF slide
    const assignedWs = !assignedProduct && attachedVisuals.length > 0 && (idx === 0 || idx % 2 === 1 || idx < attachedVisuals.length)
      ? attachedVisuals[idx % attachedVisuals.length]
      : null

    let visualSource = defaultNonProductSource
    let mediaType = visualSource === 'ai_video' ? 'video' : 'image'
    if (assignedProduct) {
      visualSource = 'product_asset'
      mediaType = assignedProduct.type === 'video' ? 'video' : 'image'
    } else if (assignedWs) {
      visualSource = 'workspace_asset'
      mediaType = assignedWs.mediaType
    }

    return {
      headline_overlay: (sc.headline_overlay || '').trim() || null,
      narration_text: (sc.narration_text || '').trim() || prompt,
      media_type: mediaType,
      visual_source: visualSource,
      visual_prompt: (sc.visual_prompt || '').trim() || prompt,
      motion_prompt: (sc.motion_prompt || 'zoom_in').trim(),
      product_asset_id: assignedProduct?.id || null,
      workspace_asset_id: assignedWs?.assetId || null,
      asset_page_index: assignedWs?.pageIndex ?? null,
      trim_start_sec: 0,
      engine_provider: engineProvider || 'local_ffmpeg',
      engine_model: engineModel || null,
      duration_sec: Math.max(3, Math.min(90, Number(sc.duration_sec) || bp.secPerScene)),
    }
  })

  return {
    title: parsed.title || prompt.slice(0, 120),
    youtube_title: parsed.youtube_title || `${(parsed.title || prompt).slice(0, 85)}`,
    youtube_description: parsed.youtube_description || prompt,
    tiktok_caption: parsed.tiktok_caption || `${(parsed.title || prompt).slice(0, 120)} #fyp`,
    cta_text: parsed.cta_text || brand?.default_cta || 'Tulis pendapatmu di kolom komentar!',
    scenes,
  }
}

/**
 * Composite a scene image to exact target dimensions with dynamic Sharp overlays:
 * blurred product backdrop (for affiliate product photos), Workspace logo watermark,
 * Affiliate Price/Promo card, Listicle #N badge, and top Headline/Chapter bar.
 */
export async function composeSceneImageWithOverlay({
  sourceImagePath,
  outputPath,
  width,
  height,
  brand = null,
  product = null,
  style = null,
  scene = {},
  totalScenes = 1,
}) {
  const isAffiliateProduct = style?.category === 'affiliate' && scene.visual_source === 'product_asset'

  let baseBuffer
  if (isAffiliateProduct) {
    const bgBlur = await sharp(sourceImagePath)
      .resize(width, height, { fit: 'cover', position: 'center' })
      .blur(26)
      .modulate({ brightness: 0.45 })
      .toBuffer()

    const maxFgW = Math.round(width * 0.86)
    const maxFgH = Math.round(height * 0.62)
    const fgProd = await sharp(sourceImagePath)
      .resize(maxFgW, maxFgH, { fit: 'contain', background: { r: 0, g: 0, b: 0, alpha: 0 } })
      .png()
      .toBuffer()

    const meta = await sharp(fgProd).metadata()
    const left = Math.round((width - (meta.width || maxFgW)) / 2)
    const top = Math.round((height - (meta.height || maxFgH)) / 2)

    baseBuffer = await sharp(bgBlur)
      .composite([{ input: fgProd, left: Math.max(0, left), top: Math.max(0, top) }])
      .png()
      .toBuffer()
  } else {
    baseBuffer = await sharp(sourceImagePath)
      .resize(width, height, { fit: 'cover', position: 'center' })
      .png()
      .toBuffer()
  }

  const composites = []
  const svgParts = []

  // 1. Headline / Chapter Card at Top
  if (scene.headline_overlay && scene.headline_overlay.trim()) {
    const maxChars = width >= 1000 ? 34 : 22
    const lines = wrapLines(scene.headline_overlay.trim(), maxChars, 2)
    const boxW = Math.round(width * 0.72)
    const boxX = Math.round(width * 0.05)
    const boxY = Math.round(height * 0.04)
    const boxH = lines.length * 30 + 22
    const fontSize = width >= 1000 ? 24 : 21

    svgParts.push(`
      <rect x="${boxX}" y="${boxY}" width="${boxW}" height="${boxH}" rx="12" fill="rgba(2,6,23,0.72)" stroke="rgba(255,255,255,0.2)" stroke-width="1.5" />
      ${lines.map((line, i) => `<text x="${boxX + 16}" y="${boxY + 28 + i * 28}" font-family="Arial, Helvetica, sans-serif" font-size="${fontSize}" font-weight="bold" fill="#f8fafc">${escapeXml(line)}</text>`).join('')}
    `)
  }

  // 2. Listicle Countdown Badge
  const showCountdown = Boolean(style?.engineConfig?.showCountdownBadge) || style?.category === 'listicle'
  if (showCountdown) {
    const countNum = Math.max(1, totalScenes - Number(scene.scene_index || 0))
    const badgeX = Math.round(width * 0.05)
    const badgeY = Math.round(height * 0.16)
    svgParts.push(`
      <rect x="${badgeX}" y="${badgeY}" width="78" height="44" rx="12" fill="#f59e0b" />
      <text x="${badgeX + 39}" y="${badgeY + 30}" font-family="Arial, Helvetica, sans-serif" font-size="24" font-weight="bold" fill="#0f172a" text-anchor="middle">#${countNum}</text>
    `)
  }

  // 3. Affiliate Price / Promo Card
  const showPrice = Boolean(style?.engineConfig?.showPriceBadge) || style?.category === 'affiliate'
  if (showPrice && product && (product.promo_price !== null || product.price !== null)) {
    const promoStr = formatRupiahCompact(product.promo_price)
    const normalStr = formatRupiahCompact(product.price)
    const mainPrice = promoStr || normalStr
    const cardW = Math.min(340, Math.round(width * 0.56))
    const cardH = promoStr && normalStr ? 74 : 52
    const cardX = Math.round(width * 0.05)
    const cardY = Math.round(height * 0.72)

    svgParts.push(`
      <rect x="${cardX}" y="${cardY}" width="${cardW}" height="${cardH}" rx="14" fill="rgba(6,78,59,0.92)" stroke="#10b981" stroke-width="2" />
      ${promoStr && normalStr ? `<text x="${cardX + 16}" y="${cardY + 24}" font-family="Arial, Helvetica, sans-serif" font-size="14" text-decoration="line-through" fill="#a7f3d0">${escapeXml(normalStr)}</text>` : ''}
      <text x="${cardX + 16}" y="${cardY + (promoStr && normalStr ? 56 : 35)}" font-family="Arial, Helvetica, sans-serif" font-size="24" font-weight="bold" fill="#ffffff">${escapeXml(mainPrice)}</text>
    `)
  }

  if (svgParts.length > 0) {
    const overlaySvg = `<svg width="${width}" height="${height}" xmlns="http://www.w3.org/2000/svg">${svgParts.join('')}</svg>`
    composites.push({ input: Buffer.from(overlaySvg), top: 0, left: 0 })
  }

  // 4. Workspace Logo / Watermark (top-right)
  if (brand?.logo_path && existsSync(brand.logo_path)) {
    try {
      const logoSize = Math.max(48, Math.round(width * 0.11))
      const logoBuf = await sharp(brand.logo_path)
        .resize(logoSize, logoSize, { fit: 'contain', background: { r: 15, g: 23, b: 42, alpha: 0.55 } })
        .png()
        .toBuffer()
      composites.push({
        input: logoBuf,
        top: Math.round(height * 0.04),
        left: width - logoSize - Math.round(width * 0.05),
      })
    } catch (logoErr) {
      console.warn('[Studio] Gagal menempel logo watermark:', logoErr.message)
    }
  }

  let pipeline = sharp(baseBuffer)
  if (composites.length > 0) {
    pipeline = pipeline.composite(composites)
  }
  await pipeline.jpeg({ quality: 90 }).toFile(outputPath)
  return outputPath
}

function buildZoompanExpr(motion, totalFrames) {
  const m = String(motion || 'zoom_in').toLowerCase()
  if (m.includes('out')) {
    return `z='if(lte(zoom,1.0),1.14,max(1.001,zoom-0.0012))':x='iw/2-(iw/zoom/2)':y='ih/2-(ih/zoom/2)'`
  }
  if (m.includes('pan_left')) {
    return `z='1.12':x='max(0,(iw-iw/zoom)*(1-on/${totalFrames}))':y='ih/2-(ih/zoom/2)'`
  }
  if (m.includes('pan_right')) {
    return `z='1.12':x='min(iw-iw/zoom,(iw-iw/zoom)*(on/${totalFrames}))':y='ih/2-(ih/zoom/2)'`
  }
  return `z='min(zoom+0.0012,1.14)':x='iw/2-(iw/zoom/2)':y='ih/2-(ih/zoom/2)'`
}

/**
 * Render a single scene (either animated image via Ken Burns zoompan or AI/product/B-Roll video clip)
 * synced to TTS audio or native AI video audio, supporting optional trimStartSec for raw B-Roll.
 */
export async function renderStudioSceneClip({
  imageOrVideoPath,
  mediaType = 'image',
  audioPath = null,
  duration = 5,
  width = 720,
  height = 1280,
  motion = 'zoom_in',
  useNativeAudio = false,
  addEdgeFades = false,
  trimStartSec = 0,
  outputPath,
}) {
  const safeDur = Math.max(2, Number(duration) || 5)
  const fps = 24
  const totalFrames = Math.max(fps * 2, Math.ceil(safeDur * fps))
  const fadeFilter = addEdgeFades && safeDur > 1.2
    ? `,fade=t=in:st=0:d=0.25,fade=t=out:st=${(safeDur - 0.25).toFixed(2)}:d=0.25`
    : ''

  if (mediaType === 'image') {
    const zpW = Math.round(width * 1.25)
    const zpH = Math.round(height * 1.25)
    const zpExpr = buildZoompanExpr(motion, totalFrames)
    const vf = `scale=${zpW}:${zpH},setsar=1,zoompan=${zpExpr}:d=${totalFrames}:s=${width}x${height}:fps=${fps},format=yuv420p${fadeFilter}`

    const args = ['-y', '-loop', '1', '-i', imageOrVideoPath]
    if (audioPath) {
      args.push('-i', audioPath)
    } else {
      args.push('-f', 'lavfi', '-i', `anullsrc=r=44100:cl=stereo`)
    }

    args.push(
      '-map', '0:v:0',
      '-map', '1:a:0',
      '-vf', vf,
      '-c:v', 'libx264',
      '-preset', 'ultrafast',
      '-t', safeDur.toFixed(3),
      '-pix_fmt', 'yuv420p',
      '-r', String(fps),
      '-c:a', 'aac',
      '-b:a', '128k',
      '-ar', '44100',
      '-ac', '2',
      '-shortest',
      outputPath
    )
    await runFFmpeg(args)
    return outputPath
  }

  // Video asset (AI Video clip, product video, or Workspace B-Roll MP4)
  const clipHasAudio = await hasAudioStream(imageOrVideoPath)
  const clipDur = await getAudioDuration(imageOrVideoPath).catch(() => 0)
  let safeTrimStart = Math.max(0, Number(trimStartSec) || 0)
  if (clipDur > 1 && safeTrimStart >= clipDur - 0.5) {
    safeTrimStart = Math.max(0, clipDur - 1)
  }

  const useClipAudio = Boolean(useNativeAudio && clipHasAudio && !audioPath)
  const remainingClipDur = clipDur > safeTrimStart ? clipDur - safeTrimStart : safeDur
  let tpadFilter = ''
  if (safeTrimStart > 0 && !useClipAudio && remainingClipDur < safeDur) {
    const padDur = Math.max(0.5, safeDur - remainingClipDur + 1)
    tpadFilter = `,tpad=stop_mode=clone:stop_duration=${padDur.toFixed(2)}`
  }

  const vf = `scale=${width}:${height}:force_original_aspect_ratio=increase,crop=${width}:${height},setsar=1,fps=${fps},format=yuv420p${tpadFilter}${fadeFilter}`

  const args = ['-y']
  if (safeTrimStart > 0) {
    // Seek before -i without mixing -stream_loop -1
    args.push('-ss', safeTrimStart.toFixed(3))
  } else if (!useClipAudio) {
    args.push('-stream_loop', '-1')
  }
  args.push('-i', imageOrVideoPath)

  if (audioPath) {
    args.push('-i', audioPath)
  } else if (!useClipAudio) {
    args.push('-f', 'lavfi', '-i', `anullsrc=r=44100:cl=stereo`)
  }

  args.push('-vf', vf)
  if (audioPath) {
    args.push('-map', '0:v:0', '-map', '1:a:0', '-t', safeDur.toFixed(3))
  } else if (useClipAudio) {
    args.push('-map', '0:v:0', '-map', '0:a:0')
  } else {
    args.push('-map', '0:v:0', '-map', '1:a:0', '-t', safeDur.toFixed(3))
  }

  args.push(
    '-c:v', 'libx264',
    '-preset', 'ultrafast',
    '-pix_fmt', 'yuv420p',
    '-r', String(fps),
    '-c:a', 'aac',
    '-b:a', '128k',
    '-ar', '44100',
    '-ac', '2',
    '-shortest',
    outputPath
  )

  await runFFmpeg(args)
  return outputPath
}

const XFADE_TRANSITIONS = new Set(['fade', 'dissolve', 'slideleft', 'slideright', 'wiperight', 'wipeleft'])

/**
 * Concatenate rendered scene clips. Uses xfade + acrossfade for <= 8 scenes (with automatic concat fallback),
 * and fast concat demuxer for > 8 scenes to stay fast & light on CPU/RAM.
 */
export async function concatStudioScenes(sceneVideos, durations, transition = 'fade', outputPath, tempDir = RAW_DIR, jobId = 'tmp') {
  if (sceneVideos.length === 0) throw new Error('Tidak ada video scene untuk digabungkan')
  if (sceneVideos.length === 1) {
    copyFileSync(sceneVideos[0], outputPath)
    return outputPath
  }

  const transitionName = XFADE_TRANSITIONS.has(transition) ? transition : 'fade'
  const fadeDur = 0.4
  const canXfade = sceneVideos.length <= 8 && durations.every((d) => Number(d) >= 1.5)

  if (canXfade) {
    try {
      const inputs = []
      for (const vid of sceneVideos) {
        inputs.push('-i', vid)
      }

      const vFilters = []
      const aFilters = []

      for (let i = 0; i < sceneVideos.length; i++) {
        vFilters.push(`[${i}:v]settb=AVTB,fps=24,format=yuv420p[v${i}]`)
      }

      let prevV = '[v0]'
      let prevA = '[0:a]'
      let cumulative = Number(durations[0])

      for (let i = 1; i < sceneVideos.length; i++) {
        const offset = Math.max(0.1, cumulative - fadeDur)
        const outV = i === sceneVideos.length - 1 ? '[vout]' : `[vx${i}]`
        const outA = i === sceneVideos.length - 1 ? '[aout]' : `[ax${i}]`

        vFilters.push(`${prevV}[v${i}]xfade=transition=${transitionName}:duration=${fadeDur}:offset=${offset.toFixed(3)}${outV}`)
        aFilters.push(`${prevA}[${i}:a]acrossfade=d=${fadeDur}${outA}`)

        prevV = outV
        prevA = outA
        cumulative = offset + Number(durations[i])
      }

      const filterComplex = `${vFilters.join(';')};${aFilters.join(';')}`
      await runFFmpeg([
        '-y',
        ...inputs,
        '-filter_complex', filterComplex,
        '-map', '[vout]',
        '-map', '[aout]',
        '-c:v', 'libx264',
        '-preset', 'ultrafast',
        '-pix_fmt', 'yuv420p',
        '-c:a', 'aac',
        '-b:a', '128k',
        '-ar', '44100',
        '-ac', '2',
        outputPath,
      ])
      return outputPath
    } catch (xfadeErr) {
      console.warn('[Studio] xfade fallback ke fast concat demuxer:', xfadeErr.message)
    }
  }

  const listTxtPath = join(tempDir, `studio-${jobId}-concat.txt`)
  writeFileSync(listTxtPath, sceneVideos.map((v) => `file '${esc(v)}'`).join('\n'), 'utf-8')
  try {
    await runFFmpeg(['-y', '-f', 'concat', '-safe', '0', '-i', listTxtPath, '-c', 'copy', outputPath])
  } finally {
    if (existsSync(listTxtPath)) {
      try { unlinkSync(listTxtPath) } catch {}
    }
  }
  return outputPath
}

/**
 * Fallback word-level timing estimator from scene narration text when Whisper transcription is skipped.
 */
export function buildEstimatedWords(scenes, sceneDurations) {
  const words = []
  let cursor = 0
  for (let i = 0; i < scenes.length; i++) {
    const dur = Math.max(0.5, Number(sceneDurations[i]) || Number(scenes[i].duration_sec) || 5)
    const tokens = String(scenes[i].narration_text || '').trim().split(/\s+/).filter(Boolean)
    if (tokens.length > 0) {
      const step = dur / tokens.length
      for (let j = 0; j < tokens.length; j++) {
        words.push({
          word: tokens[j],
          start: Number((cursor + j * step).toFixed(3)),
          end: Number((cursor + (j + 1) * step).toFixed(3)),
        })
      }
    }
    cursor += dur
  }
  return words
}

function getRequiredThirdPartyProviders(job, scenes) {
  const providers = new Set()
  if (job.engine_provider && job.engine_provider !== 'local_ffmpeg') {
    providers.add(job.engine_provider)
  }
  if (job.render_mode !== 'turnkey_full_video') {
    for (const sc of scenes) {
      if (sc.visual_source === 'ai_video' && sc.engine_provider && sc.engine_provider !== 'local_ffmpeg') {
        providers.add(sc.engine_provider)
      }
    }
  }
  return Array.from(providers)
}

export async function validateStudioEngineConfigs(job, scenes) {
  if (job.tts_engine === 'voice_clone') {
    const vCheck = await validateVoiceProfileReady(job.voice_profile_id, job.user_id)
    if (!vCheck.ok) {
      throw new Error(vCheck.error)
    }
  }
  const providers = getRequiredThirdPartyProviders(job, scenes)
  for (const provider of providers) {
    const cfg = await getDecryptedEngineConfig(provider, job.user_id)
    if (!cfg || (cfg.meta.requiresApiKey && !cfg.apiKey)) {
      throw new Error(
        `API Key untuk engine "${cfg?.meta?.name || provider}" belum dikonfigurasi. Silakan isi di menu Style & AI Video -> Integrasi Mesin AI Video.`
      )
    }
  }
}

async function finalizeStudioClip({ jobId, title, videoPath, thumbPath, subPath, duration, product, brand, copywriting = {} }) {
  const db = getDb()
  const productSuffix = product?.affiliate_url || product?.product_url
    ? `\n\nLink Produk: ${product.affiliate_url || product.product_url}`
    : ''

  const ytTitle = (copywriting.youtube_title || `${title}`.slice(0, 95)).slice(0, 250)
  const ytDesc = `${copywriting.youtube_description || title}${productSuffix}`.trim()
  const ttCaption = `${copywriting.tiktok_caption || `${title} #fyp`}`.trim()
  const ctaText = copywriting.cta_text || brand?.default_cta || 'Tulis pendapatmu di kolom komentar!'

  await db.execute(`DELETE FROM clips WHERE job_id = ?`, [jobId])
  await db.execute(
    `INSERT INTO clips (job_id, clip_index, start_time, end_time, headline, score, reason, video_path, thumbnail_path, subtitle_path, youtube_title, youtube_description, tiktok_caption, recommended_cover_time, cta_text)
     VALUES (?, 0, '00:00', ?, ?, 10.0, 'AI Video Studio', ?, ?, ?, ?, ?, ?, '0.0', ?)`,
    [
      jobId,
      formatDurationString(duration),
      title,
      videoPath,
      thumbPath,
      subPath,
      ytTitle,
      ytDesc,
      ttCaption,
      ctaText,
    ]
  )

  await updateStudioJobStatus(jobId, 'complete')
}

/**
 * Execute Studio video rendering (Turnkey Full Video API OR Multi-Scene Hybrid Local/AI Video Pipeline).
 */
export async function executeStudioRender(jobId, keys = {}, copywriting = {}, deps = {}) {
  const tempFiles = []
  const synthesizeFn = deps.synthesizeSpeechFn || generateSpeech

  try {
    const ctx = await loadStudioContext(jobId)
    if (!ctx) throw new Error('Job Studio tidak ditemukan')
    const { job, brand, product, style, scenes, attachedAssets = [], sceneAssetsMap = new Map() } = ctx
    if (!scenes || scenes.length === 0) {
      throw new Error('Storyboard belum memiliki scene')
    }

    await validateStudioEngineConfigs(job, scenes)

    const { width, height } = getDimensions(job.aspect_ratio)
    const title = job.studio_title || job.source_url || 'AI Studio Video'
    const subtitleStyle = job.subtitle_style || style?.engineConfig?.subtitleStyle || brand?.default_subtitle_style || 'tiktok-yellow'
    const ttsEngine = job.tts_engine || 'edge'
    const ttsGender = job.tts_gender || 'male'
    const useSubtitle = Boolean(job.use_subtitle)
    const useNativeAudio = Boolean(job.use_native_audio)

    const finalVideoPath = join(CLIPS_DIR, `studio-final-${jobId}.mp4`)
    const finalThumbPath = join(THUMBS_DIR, `studio-thumb-${jobId}.jpg`)
    const subPath = join(SUBS_DIR, `studio-sub-${jobId}.ass`)

    await updateStudioJobStatus(jobId, 'generating_images')

    // =====================================================
    // BRANCH 1: TURNKEY FULL VIDEO (HeyGen / Creatify)
    // =====================================================
    if (job.render_mode === 'turnkey_full_video' && job.engine_provider && job.engine_provider !== 'local_ffmpeg') {
      const adapter = getEngineAdapter(job.engine_provider)
      const cfg = await getDecryptedEngineConfig(job.engine_provider, job.user_id)
      if (!adapter || typeof adapter.generateFullVideo !== 'function') {
        throw new Error(`Engine "${job.engine_provider}" tidak mendukung mode turnkey_full_video`)
      }

      const fullScript = scenes.map((s) => s.narration_text).join('\n\n')
      await adapter.generateFullVideo({
        modelId: job.engine_model || cfg.defaultModel,
        script: fullScript,
        scenes,
        brand,
        productUrl: product?.product_url || product?.affiliate_url || '',
        productName: product?.name || title,
        aspectRatio: job.aspect_ratio || '9:16',
        apiKey: cfg.apiKey,
        baseUrl: cfg.baseUrl,
        extraConfig: cfg.extraConfig || {},
        outputPath: finalVideoPath,
      })

      await updateStudioJobStatus(jobId, 'rendering')
      await runFFmpeg(['-y', '-ss', '0.5', '-i', finalVideoPath, '-vframes', '1', '-q:v', '2', finalThumbPath])
      const duration = await getAudioDuration(finalVideoPath).catch(() => 30)

      await finalizeStudioClip({
        jobId,
        title,
        videoPath: finalVideoPath,
        thumbPath: finalThumbPath,
        subPath: null,
        duration,
        product,
        brand,
        copywriting,
      })
      return { videoPath: finalVideoPath, thumbPath: finalThumbPath, duration }
    }

    // =====================================================
    // BRANCH 2: SCENE-BASED (Local FFmpeg / Fal / Gateway MAGI-2 & Seedance 2.5 / Replicate)
    // =====================================================
    const db = getDb()
    const sceneVideos = []
    const sceneDurations = []
    const addEdgeFades = scenes.length > 8

    for (let i = 0; i < scenes.length; i++) {
      const scene = scenes[i]
      await db.execute(`UPDATE studio_scenes SET status = 'generating' WHERE id = ?`, [scene.id])

      const sceneProvider = scene.engine_provider || job.engine_provider || 'local_ffmpeg'
      const sceneModel = scene.engine_model || job.engine_model || undefined
      const isThirdPartyClip = scene.visual_source === 'ai_video' && sceneProvider !== 'local_ffmpeg'
      const skipTts = Boolean(useNativeAudio && isThirdPartyClip)

      let audioPath = null
      let duration = Math.max(3, Number(scene.duration_sec) || 5)

      if (!skipTts) {
        audioPath = join(RAW_DIR, `studio-${jobId}-tts-${i}.mp3`)
        tempFiles.push(audioPath)
        await synthesizeFn(
          scene.narration_text,
          ttsEngine,
          ttsGender,
          { openaiKey: keys.openaiKey, googleTtsKey: keys.googleTtsKey, voiceProfileId: job.voice_profile_id || null },
          audioPath
        )
        duration = await getAudioDuration(audioPath)
      }

      // Resolve visual media
      let mediaPath = null
      let resolvedMediaType = scene.media_type || 'image'

      if (scene.visual_source === 'workspace_asset' && scene.workspace_asset_id) {
        const wsAsset = sceneAssetsMap.get(scene.workspace_asset_id)
        if (wsAsset) {
          if (wsAsset.type === 'pdf') {
            const pages = parseJsonSafe(wsAsset.extracted_pages_json, [])
            const pageIdx = Math.max(0, Number(scene.asset_page_index) || 0)
            const chosenPage = pages[pageIdx] || pages[0]
            if (chosenPage?.imagePath && existsSync(chosenPage.imagePath)) {
              mediaPath = chosenPage.imagePath
              resolvedMediaType = 'image'
            }
          } else if (wsAsset.type === 'image' && wsAsset.file_path && existsSync(wsAsset.file_path)) {
            mediaPath = wsAsset.file_path
            resolvedMediaType = 'image'
          } else if (wsAsset.type === 'video' && wsAsset.file_path && existsSync(wsAsset.file_path)) {
            mediaPath = wsAsset.file_path
            resolvedMediaType = 'video'
          }
        }
      } else if (scene.visual_source === 'product_asset' && product?.assets?.length > 0) {
        const asset = product.assets.find((a) => a.id === scene.product_asset_id) || product.assets[0]
        if (asset && asset.path && existsSync(asset.path)) {
          mediaPath = asset.path
          resolvedMediaType = asset.type === 'video' ? 'video' : 'image'
        }
      }

      if (!mediaPath && isThirdPartyClip) {
        const adapter = getEngineAdapter(sceneProvider)
        const cfg = await getDecryptedEngineConfig(sceneProvider, job.user_id)
        if (!adapter || typeof adapter.generateClip !== 'function') {
          throw new Error(`Adapter video klip "${sceneProvider}" tidak tersedia`)
        }
        const aiClipPath = join(RAW_DIR, `studio-${jobId}-aiclip-${i}.mp4`)
        tempFiles.push(aiClipPath)

        // Gather Base64 Data URIs from workspace images/PDF slide + product photos for I2V & MAGI-2 Omni-Reference
        const referenceAssets = []
        for (const wsAsset of attachedAssets) {
          if (referenceAssets.length >= 20) break
          if (wsAsset.type === 'image' && wsAsset.file_path && existsSync(wsAsset.file_path)) {
            const uri = fileToDataUri(wsAsset.file_path)
            if (uri) referenceAssets.push(uri)
          } else if (wsAsset.type === 'pdf') {
            const pages = parseJsonSafe(wsAsset.extracted_pages_json, [])
            if (pages[0]?.imagePath && existsSync(pages[0].imagePath)) {
              const uri = fileToDataUri(pages[0].imagePath)
              if (uri) referenceAssets.push(uri)
            }
          }
        }
        for (const pa of product?.assets || []) {
          if (referenceAssets.length >= 20) break
          if (pa.type === 'image' && pa.path && existsSync(pa.path)) {
            const uri = fileToDataUri(pa.path)
            if (uri) referenceAssets.push(uri)
          }
        }
        const imageUrl = referenceAssets[0] || null

        const clipResult = await adapter.generateClip({
          modelId: sceneModel || cfg.defaultModel,
          prompt: `${scene.visual_prompt || scene.narration_text}${style?.visual_prompt_style ? `. Style: ${style.visual_prompt_style}` : ''}`,
          motionPrompt: scene.motion_prompt,
          imageUrl,
          referenceAssets,
          aspectRatio: job.aspect_ratio || '9:16',
          duration: Math.min(30, Math.max(4, Math.round(duration))),
          generateAudio: useNativeAudio,
          apiKey: cfg.apiKey,
          baseUrl: cfg.baseUrl,
          outputPath: aiClipPath,
        })
        mediaPath = clipResult.videoPath
        resolvedMediaType = 'video'
        if (skipTts) {
          duration = await getAudioDuration(mediaPath).catch(() => duration)
        }
      }

      if (!mediaPath) {
        // AI Image with built-in DALL-E -> LoremFlickr -> Picsum -> Sharp SVG fallback
        const rawImgPath = join(RAW_DIR, `studio-${jobId}-rawimg-${i}.jpg`)
        tempFiles.push(rawImgPath)
        const visualPrompt = `${scene.visual_prompt || scene.narration_text}${style?.visual_prompt_style ? `. ${style.visual_prompt_style}` : ''}`
        await generateImage(visualPrompt, keys.openaiKey, rawImgPath)
        mediaPath = rawImgPath
        resolvedMediaType = 'image'
      }

      if (resolvedMediaType === 'image') {
        const composedImgPath = join(RAW_DIR, `studio-${jobId}-compimg-${i}.jpg`)
        tempFiles.push(composedImgPath)
        await composeSceneImageWithOverlay({
          sourceImagePath: mediaPath,
          outputPath: composedImgPath,
          width,
          height,
          brand,
          product,
          style,
          scene,
          totalScenes: scenes.length,
        })
        mediaPath = composedImgPath
      }

      const sceneVidPath = join(RAW_DIR, `studio-${jobId}-scene-${i}.mp4`)
      tempFiles.push(sceneVidPath)

      const defaultMotion = style?.engineConfig?.motion === 'ken_burns_alt'
        ? (i % 2 === 0 ? 'zoom_in' : 'pan_right')
        : (scene.motion_prompt || style?.engineConfig?.motion || 'zoom_in')

      await renderStudioSceneClip({
        imageOrVideoPath: mediaPath,
        mediaType: resolvedMediaType,
        audioPath,
        duration,
        width,
        height,
        motion: defaultMotion,
        useNativeAudio,
        addEdgeFades,
        trimStartSec: Number(scene.trim_start_sec) || 0,
        outputPath: sceneVidPath,
      })

      await db.execute(
        `UPDATE studio_scenes SET status = 'ready', duration_sec = ?, asset_path = ? WHERE id = ?`,
        [Number(duration.toFixed(2)), sceneVidPath, scene.id]
      )

      sceneVideos.push(sceneVidPath)
      sceneDurations.push(duration)
    }

    // =====================================================
    // STEP 3: Concat Scenes & Extract Thumbnail
    // =====================================================
    await updateStudioJobStatus(jobId, 'rendering')

    const rawJoinedPath = join(RAW_DIR, `studio-${jobId}-joined.mp4`)
    tempFiles.push(rawJoinedPath)
    const transition = style?.engineConfig?.transition || 'fade'
    await concatStudioScenes(sceneVideos, sceneDurations, transition, rawJoinedPath, RAW_DIR, jobId)

    const totalDuration = await getAudioDuration(rawJoinedPath).catch(
      () => sceneDurations.reduce((a, b) => a + b, 0)
    )

    await runFFmpeg(['-y', '-ss', '0.2', '-i', rawJoinedPath, '-vframes', '1', '-q:v', '2', finalThumbPath])

    // =====================================================
    // STEP 4: Subtitles & Optional Backsound Mixing
    // =====================================================
    let finalSubPath = null
    if (useSubtitle) {
      let words = null
      const transcriptionEngine = keys.groqKey ? 'groq' : (keys.openaiKey ? 'openai' : null)
      const transcriptionKey = transcriptionEngine === 'groq' ? keys.groqKey : keys.openaiKey

      if (transcriptionKey && !useNativeAudio) {
        try {
          const combinedAudioPath = join(RAW_DIR, `studio-${jobId}-audio.mp3`)
          tempFiles.push(combinedAudioPath)
          await runFFmpeg(['-y', '-i', rawJoinedPath, '-vn', '-acodec', 'libmp3lame', '-ar', '16000', '-ac', '1', '-b:a', '24k', combinedAudioPath])
          const transcript = await transcribeAudio(combinedAudioPath, transcriptionKey, transcriptionEngine)
          if (transcript?.words?.length > 0) {
            words = transcript.words
          }
        } catch (err) {
          console.warn('[Studio] Transkripsi Whisper dilewati, menggunakan timing kata terestimasi:', err.message)
        }
      }

      if (!words || words.length === 0) {
        words = buildEstimatedWords(scenes, sceneDurations)
      }

      if (words.length > 0) {
        const ctaOverlay = copywriting.cta_text || brand?.default_cta || ''
        generateSubtitle(words, subPath, width, height, subtitleStyle, title, totalDuration, ctaOverlay)
        finalSubPath = subPath
      }
    }

    const backsoundPath = !useNativeAudio ? selectRandomBacksound() : null
    if (!finalSubPath && !backsoundPath) {
      copyFileSync(rawJoinedPath, finalVideoPath)
    } else {
      const ffmpegArgs = ['-y', '-i', rawJoinedPath]
      const filterParts = []

      let videoMap = '0:v'
      if (finalSubPath) {
        const relSub = relative(process.cwd(), finalSubPath).replace(/\\/g, '/')
        filterParts.push(`[0:v]subtitles='${relSub}'[vout]`)
        videoMap = '[vout]'
      }

      let audioMap = '0:a'
      if (backsoundPath) {
        ffmpegArgs.push('-i', backsoundPath)
        filterParts.push(`[1:a]volume=0.08[bg_music];[0:a][bg_music]amix=inputs=2:duration=first[aout]`)
        audioMap = '[aout]'
      }

      ffmpegArgs.push(
        '-filter_complex', filterParts.join(';'),
        '-map', videoMap,
        '-map', audioMap,
        '-c:v', 'libx264',
        '-preset', 'ultrafast',
        '-crf', '18',
        '-c:a', 'aac',
        '-ac', '2',
        '-ar', '44100',
        finalVideoPath
      )
      await runFFmpeg(ffmpegArgs)
    }

    await finalizeStudioClip({
      jobId,
      title,
      videoPath: finalVideoPath,
      thumbPath: finalThumbPath,
      subPath: finalSubPath,
      duration: totalDuration,
      product,
      brand,
      copywriting,
    })

    return { videoPath: finalVideoPath, thumbPath: finalThumbPath, duration: totalDuration }
  } catch (err) {
    console.error(`[StudioPipeline] Gagal memproses job ${jobId}:`, err)
    await updateStudioJobStatus(jobId, 'failed', err.message).catch(() => {})
    throw err
  } finally {
    for (const file of tempFiles) {
      if (existsSync(file)) {
        try { unlinkSync(file) } catch {}
      }
    }
  }
}
