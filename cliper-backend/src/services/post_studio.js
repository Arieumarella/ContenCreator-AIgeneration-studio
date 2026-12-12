import { join, dirname, resolve } from 'path'
import { fileURLToPath } from 'url'
import { existsSync, mkdirSync, unlinkSync } from 'fs'
import axios from 'axios'
import sharp from 'sharp'
import { getDb } from '../db/index.js'
import { generateImage } from './image_gen.js'
import { loadAssetsByIds, buildDocumentContextBlock } from './studio_pipeline.js'

const __dirname = dirname(fileURLToPath(import.meta.url))
export const POSTS_UPLOAD_ROOT = resolve(__dirname, '..', '..', 'uploads', 'posts')

if (!existsSync(POSTS_UPLOAD_ROOT)) {
  mkdirSync(POSTS_UPLOAD_ROOT, { recursive: true })
}

export const POST_THEMES = {
  edu_dark: {
    id: 'edu_dark',
    name: 'Edu Dark (Lentera)',
    bg1: '#0f172a',
    bg2: '#1e1b4b',
    accent: '#38bdf8',
    textPrimary: '#f8fafc',
    textSecondary: '#cbd5e1',
    cardBg: 'rgba(15,23,42,0.80)',
    pillText: '#082f49',
    isLight: false,
  },
  clean_editorial: {
    id: 'clean_editorial',
    name: 'Clean Editorial',
    bg1: '#f8fafc',
    bg2: '#e2e8f0',
    accent: '#4f46e5',
    textPrimary: '#0f172a',
    textSecondary: '#334155',
    cardBg: 'rgba(255,255,255,0.88)',
    pillText: '#ffffff',
    isLight: true,
  },
  shopee_promo: {
    id: 'shopee_promo',
    name: 'Shopee / Affiliate Promo',
    bg1: '#022c22',
    bg2: '#0f172a',
    accent: '#10b981',
    textPrimary: '#ffffff',
    textSecondary: '#d1fae5',
    cardBg: 'rgba(6,78,59,0.84)',
    pillText: '#022c22',
    isLight: false,
  },
  bold_highlight: {
    id: 'bold_highlight',
    name: 'Bold Viral Highlight',
    bg1: '#18181b',
    bg2: '#09090b',
    accent: '#facc15',
    textPrimary: '#ffffff',
    textSecondary: '#e4e4e7',
    cardBg: 'rgba(24,24,27,0.85)',
    pillText: '#09090b',
    isLight: false,
  },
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

function escapeXml(str) {
  return String(str || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;')
}

function wrapText(text, maxChars = 26, maxLines = 4) {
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

function getPostDimensions(aspectRatio) {
  if (aspectRatio === '1:1') return { width: 1080, height: 1080 }
  if (aspectRatio === '16:9') return { width: 1280, height: 720 }
  return { width: 1080, height: 1350 } // 4:5 IG Carousel standard
}

function collectPostVisualCandidates(attachedAssets = []) {
  const list = []
  for (const a of attachedAssets) {
    if (!a) continue
    if (a.type === 'image' && a.file_path && existsSync(a.file_path)) {
      list.push({ workspaceAssetId: a.id, assetPageIndex: null, path: a.file_path })
    } else if (a.type === 'pdf') {
      const pages = parseJsonSafe(a.extracted_pages_json, [])
      const valid = Array.isArray(pages) ? pages.filter((p) => p?.imagePath && existsSync(p.imagePath)) : []
      for (const p of valid.slice(0, 5)) {
        list.push({ workspaceAssetId: a.id, assetPageIndex: Math.max(0, (p.page || 1) - 1), path: p.imagePath })
      }
    }
  }
  return list
}

/**
 * Generate structured Carousel/Single Image slides + multi-platform captions via DeepSeek,
 * or normalize manualSlides directly if supplied.
 */
export async function generatePostPlan({
  prompt,
  brand = null,
  product = null,
  attachedAssets = [],
  format = 'carousel',
  slideCount = 5,
  designTheme = 'edu_dark',
  deepseekKey,
  manualSlides = null,
  sourceJobContext = null,
}) {
  const targetCount = format === 'single_image' ? 1 : Math.min(7, Math.max(3, Number(slideCount) || 5))
  const productImageAssets = Array.isArray(product?.assets)
    ? product.assets.filter((a) => a.type === 'image' && a.path && existsSync(a.path))
    : []
  const postVisuals = collectPostVisualCandidates(attachedAssets)

  if (Array.isArray(manualSlides) && manualSlides.length > 0) {
    const slides = manualSlides.map((s, idx) => {
      const matched = s.productAssetId ? productImageAssets.find((a) => a.id === s.productAssetId) : null
      const wsId = s.workspaceAssetId || null
      let visualSource = ['solid_theme', 'ai_image', 'product_asset', 'workspace_asset'].includes(s.visualSource)
        ? s.visualSource
        : null
      if (!visualSource) {
        if (wsId) visualSource = 'workspace_asset'
        else if (matched) visualSource = 'product_asset'
        else visualSource = 'solid_theme'
      }
      const rawPageIdx = s.assetPageIndex
      const assetPageIndex = (rawPageIdx !== undefined && rawPageIdx !== null && rawPageIdx !== '')
        ? Math.max(0, parseInt(rawPageIdx, 10) || 0)
        : null

      return {
        tag: (s.tag || (idx === 0 ? 'COVER' : `POIN ${idx}`)).trim(),
        heading: (s.heading || prompt).trim(),
        body: (s.body || '').trim(),
        visualSource,
        visualPrompt: (s.visualPrompt || prompt).trim(),
        productAssetId: matched?.id || s.productAssetId || null,
        workspaceAssetId: wsId,
        assetPageIndex,
        renderedPath: null,
      }
    })

    const linkNote = product?.affiliate_url || product?.product_url
      ? `\n\nCek produknya di sini: ${product.affiliate_url || product.product_url}`
      : ''

    return {
      title: prompt.slice(0, 120),
      slides,
      captions: {
        instagram_facebook: `${prompt}${linkNote}\n\nSimpan postingan ini & tulis pendapatmu di komentar!`,
        x_threads: `${prompt.slice(0, 200)}${linkNote}`,
        youtube_linkedin: `${prompt}${linkNote}`,
      },
    }
  }

  if (!deepseekKey) {
    throw new Error('API Key DeepSeek wajib diisi untuk membuat rancangan slide & narasi otomatis')
  }

  const brandBlock = brand
    ? `KONTEKS WORKSPACE / BRAND KIT:
- Nama Brand/Persona: ${brand.name}
- Tipe Workspace: ${brand.brand_type} (${brand.brand_type === 'content' ? 'Edukasi/Persona NON-JUALAN' : brand.brand_type === 'store' ? 'Toko Online/Affiliate' : 'Hybrid Edukasi + Promosi'})
- Niche: ${brand.niche || '-'}
- Gaya Bahasa (Tone of Voice): ${brand.tone_of_voice || 'informatif'}
- Karakter Persona: ${brand.persona_description || '-'}
- Default CTA: ${brand.default_cta || '-'}`
    : 'KONTEKS WORKSPACE: Umum'

  const productBlock = product
    ? `DATA PRODUK KATALOG:
- Nama Produk: ${product.name}
- Marketplace: ${product.marketplace || 'shopee'}
- Harga Normal: ${formatRupiahCompact(product.price) || '-'}
- Harga Promo: ${formatRupiahCompact(product.promo_price) || '-'}
- Deskripsi & Keunggulan: ${product.description || '-'}
- Link Produk/Affiliate: ${product.affiliate_url || product.product_url || '-'}`
    : ''

  const sourceBlock = sourceJobContext
    ? `SUMBER KONVERSI MULTI-FORMAT (Dari Naskah Video Studio):
Judul Video: ${sourceJobContext.title || '-'}
Ringkasan Adegan: ${(sourceJobContext.narrations || []).join(' | ').slice(0, 1800)}`
    : ''

  const documentBlock = buildDocumentContextBlock(attachedAssets)

  const formatInstruction = format === 'single_image'
    ? `Buat TEPAT 1 slide infografis/poster berdampak tinggi (hook kuat + poin inti singkat).`
    : `Buat TEPAT ${targetCount} slide carousel berurutan:
- Slide 1: Cover Hook yang memancing rasa ingin tahu (tag misal "WAJIB TAHU" atau "HOOK").
- Slide 2 s.d. ${targetCount - 1}: Poin inti / fakta / langkah / keunggulan produk (masing-masing heading 4-8 kata, body 15-30 kata padat & jelas).
- Slide ${targetCount}: Kesimpulan & CTA (ajak simpan/diskusi untuk konten edukasi, atau cek keranjang/link untuk toko).`

  const systemPrompt = `Kamu adalah Social Media Content Strategist & Copywriter profesional.
Tugasmu merancang konten visual (${format === 'single_image' ? 'Single Image Post' : `Carousel ${targetCount} Slide`}) beserta narasi/caption panjang yang disesuaikan untuk berbagai platform sosial media.

${formatInstruction}

${brandBlock}
${productBlock}
${sourceBlock}
${documentBlock}

Tema Visual Terpilih: ${POST_THEMES[designTheme]?.name || designTheme}

ATURAN FORMAT KELUARAN:
Kembalikan HANYA JSON murni valid tanpa markdown backticks, tanpa newline literal di dalam nilai string (gunakan \\n hanya pada captions jika perlu atau tulis rapi dalam 1 baris), dan hindari tanda kutip ganda (") di dalam string (pakai tanda kutip tunggal ' saja).
Skema JSON:
{
  "title": "Judul proyek post/carousel",
  "slides": [
    {
      "tag": "Label Pill Singkat (maks 18 karakter)",
      "heading": "Judul utama slide (maks 10 kata)",
      "body": "Isi penjelasan singkat yang tajam dan mudah dibaca di layar HP (12-32 kata)",
      "visualPrompt": "English description of clean background illustration without any text"
    }
  ],
  "captions": {
    "instagram_facebook": "Caption IG/FB lengkap dengan hook, penjelasan naratif bernilai tinggi, CTA, dan 5 hashtag relevan",
    "x_threads": "Narasi ringkas tajam untuk X/Threads (maks 260 karakter) + 2 hashtag",
    "youtube_linkedin": "Narasi edukatif/profesional terstruktur untuk YouTube Community Post & LinkedIn"
  }
}`

  let parsed = null
  for (let attempt = 1; attempt <= 3; attempt++) {
    const res = await axios.post(
      'https://api.deepseek.com/chat/completions',
      {
        model: 'deepseek-v4-flash',
        messages: [
          { role: 'system', content: systemPrompt },
          { role: 'user', content: `Buat rancangan konten ${format} untuk topik/brief: "${prompt}"` },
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
      if (attempt === 3) throw new Error('DeepSeek tidak mengembalikan JSON rancangan post yang valid')
      continue
    }

    const cleaned = content.slice(sIdx, eIdx + 1).replace(/,\s*([}\]])/g, '$1')
    try {
      const obj = JSON.parse(cleaned)
      if (Array.isArray(obj.slides) && obj.slides.length > 0) {
        parsed = obj
        break
      }
    } catch (err) {
      if (attempt === 3) throw new Error(`Gagal parsing JSON post: ${err.message}`)
    }
  }

  if (!parsed) throw new Error('Gagal menghasilkan rancangan slide')

  const slides = parsed.slides.slice(0, targetCount).map((sc, idx) => {
    const assignedProductAsset = productImageAssets.length > 0 && (idx === 0 || idx < productImageAssets.length)
      ? productImageAssets[idx % productImageAssets.length]
      : null
    const assignedWsVisual = !assignedProductAsset && postVisuals.length > 0 && (idx === 0 || idx < postVisuals.length)
      ? postVisuals[idx % postVisuals.length]
      : null

    let visualSource = 'solid_theme'
    if (assignedProductAsset) visualSource = 'product_asset'
    else if (assignedWsVisual) visualSource = 'workspace_asset'

    return {
      tag: (sc.tag || (idx === 0 ? 'HIGHLIGHT' : `SLIDE ${idx + 1}`)).trim().slice(0, 28),
      heading: (sc.heading || prompt).trim(),
      body: (sc.body || '').trim(),
      visualSource,
      visualPrompt: (sc.visualPrompt || prompt).trim(),
      productAssetId: assignedProductAsset?.id || null,
      workspaceAssetId: assignedWsVisual?.workspaceAssetId || null,
      assetPageIndex: assignedWsVisual?.assetPageIndex ?? null,
      renderedPath: null,
    }
  })

  return {
    title: parsed.title || prompt.slice(0, 120),
    slides,
    captions: {
      instagram_facebook: parsed.captions?.instagram_facebook || prompt,
      x_threads: parsed.captions?.x_threads || prompt.slice(0, 240),
      youtube_linkedin: parsed.captions?.youtube_linkedin || prompt,
    },
  }
}

/**
 * Render a single Carousel / Post slide to high-res JPEG via Sharp.
 */
export async function renderSlideImage({
  slide,
  slideIndex,
  totalSlides,
  aspectRatio = '4:5',
  designTheme = 'edu_dark',
  brand = null,
  product = null,
  assetMap = new Map(),
  openaiKey = '',
  outputPath,
}) {
  const { width, height } = getPostDimensions(aspectRatio)
  const theme = POST_THEMES[designTheme] || POST_THEMES.edu_dark
  const isLandscape = width > height
  const padX = Math.round(width * 0.075)
  const contentW = width - padX * 2

  const productAssets = Array.isArray(product?.assets) ? product.assets : []
  const matchedAsset = slide.productAssetId
    ? productAssets.find((a) => a.id === slide.productAssetId && a.path && existsSync(a.path))
    : productAssets.find((a) => a.type === 'image' && a.path && existsSync(a.path))

  const hasProductVisual = slide.visualSource === 'product_asset' && matchedAsset && existsSync(matchedAsset.path)

  let wsVisualPath = null
  if (slide.visualSource === 'workspace_asset' && slide.workspaceAssetId) {
    const wsAsset = assetMap.get(slide.workspaceAssetId)
    if (wsAsset) {
      if (wsAsset.type === 'image' && wsAsset.file_path && existsSync(wsAsset.file_path)) {
        wsVisualPath = wsAsset.file_path
      } else if (wsAsset.type === 'pdf') {
        const pages = parseJsonSafe(wsAsset.extracted_pages_json, [])
        const pIdx = Math.max(0, Number(slide.assetPageIndex) || 0)
        const target = pages[pIdx] || pages[0]
        if (target?.imagePath && existsSync(target.imagePath)) {
          wsVisualPath = target.imagePath
        }
      }
    }
  }

  const showcasePath = hasProductVisual ? matchedAsset.path : wsVisualPath
  const hasShowcaseVisual = Boolean(showcasePath)

  let baseBuffer
  if (hasShowcaseVisual) {
    // Blurred backdrop + crisp uploaded/product visual showcase in upper/middle zone
    const bgBlur = await sharp(showcasePath)
      .resize(width, height, { fit: 'cover', position: 'center' })
      .blur(28)
      .modulate({ brightness: theme.isLight ? 1.05 : 0.4 })
      .toBuffer()

    const boxW = isLandscape ? Math.round(width * 0.38) : Math.round(contentW * 0.85)
    const boxH = isLandscape ? Math.round(height * 0.56) : Math.round(height * 0.34)
    const fgProd = await sharp(showcasePath)
      .resize(boxW, boxH, { fit: 'contain', background: { r: 0, g: 0, b: 0, alpha: 0 } })
      .png()
      .toBuffer()

    const fgMeta = await sharp(fgProd).metadata()
    const prodLeft = isLandscape
      ? width - padX - (fgMeta.width || boxW)
      : Math.round((width - (fgMeta.width || boxW)) / 2)
    const prodTop = isLandscape
      ? Math.round((height - (fgMeta.height || boxH)) / 2)
      : Math.round(height * 0.14)

    baseBuffer = await sharp(bgBlur)
      .composite([{ input: fgProd, left: Math.max(0, prodLeft), top: Math.max(0, prodTop) }])
      .png()
      .toBuffer()
  } else if (slide.visualSource === 'ai_image') {
    const tempBgPath = `${outputPath}.bg.jpg`
    try {
      await generateImage(slide.visualPrompt || slide.heading, openaiKey, tempBgPath)
      const resizedBg = await sharp(tempBgPath)
        .resize(width, height, { fit: 'cover', position: 'center' })
        .modulate({ brightness: theme.isLight ? 1.05 : 0.45 })
        .png()
        .toBuffer()
      baseBuffer = resizedBg
    } finally {
      if (existsSync(tempBgPath)) {
        try { unlinkSync(tempBgPath) } catch {}
      }
    }
  } else {
    // Clean geometric themed gradient canvas
    const bgSvg = `
      <svg width="${width}" height="${height}" xmlns="http://www.w3.org/2000/svg">
        <defs>
          <linearGradient id="postBg" x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stop-color="${theme.bg1}" />
            <stop offset="100%" stop-color="${theme.bg2}" />
          </linearGradient>
          <pattern id="grid" width="48" height="48" patternUnits="userSpaceOnUse">
            <path d="M 48 0 L 0 0 0 48" fill="none" stroke="${theme.accent}" stroke-opacity="0.06" stroke-width="1"/>
          </pattern>
        </defs>
        <rect width="100%" height="100%" fill="url(#postBg)" />
        <rect width="100%" height="100%" fill="url(#grid)" />
        <circle cx="${Math.round(width * 0.88)}" cy="${Math.round(height * 0.14)}" r="${Math.round(width * 0.24)}" fill="${theme.accent}" fill-opacity="0.09" />
        <circle cx="${Math.round(width * 0.12)}" cy="${Math.round(height * 0.86)}" r="${Math.round(width * 0.20)}" fill="${theme.accent}" fill-opacity="0.07" />
      </svg>
    `
    baseBuffer = await sharp(Buffer.from(bgSvg)).png().toBuffer()
  }

  // Layout geometry for text card
  const textAreaWidth = (hasShowcaseVisual && isLandscape) ? Math.round(contentW * 0.54) : contentW
  const headingMaxChars = (hasShowcaseVisual && isLandscape) ? 18 : (isLandscape ? 32 : 21)
  const bodyMaxChars = (hasShowcaseVisual && isLandscape) ? 28 : (isLandscape ? 46 : 36)

  const headingLines = wrapText(slide.heading || '', headingMaxChars, 3)
  const bodyLines = wrapText(slide.body || '', bodyMaxChars, 5)

  const headingFontSize = isLandscape ? 42 : (slideIndex === 0 ? 54 : 48)
  const headingStep = headingFontSize + 12
  const bodyFontSize = isLandscape ? 24 : 28
  const bodyStep = bodyFontSize + 12

  const cardInnerH = headingLines.length * headingStep + (bodyLines.length > 0 ? 22 + bodyLines.length * bodyStep : 0) + 72
  const cardY = hasShowcaseVisual && !isLandscape
    ? Math.round(height * 0.51)
    : Math.max(Math.round(height * 0.17), Math.round((height - cardInnerH) / 2))

  // Price card when product has price on slide 0 or last slide in promo/store mode
  const showPriceBadge = Boolean(
    product &&
    (product.promo_price !== null || product.price !== null) &&
    (designTheme === 'shopee_promo' || brand?.brand_type === 'store' || brand?.brand_type === 'hybrid') &&
    (slideIndex === 0 || slideIndex === totalSlides - 1)
  )

  let priceSvg = ''
  if (showPriceBadge) {
    const promoStr = formatRupiahCompact(product.promo_price)
    const normalStr = formatRupiahCompact(product.price)
    const mainPrice = promoStr || normalStr
    const pW = 360
    const pH = promoStr && normalStr ? 84 : 62
    const pX = padX
    const pY = Math.round(height * 0.83) - pH
    priceSvg = `
      <rect x="${pX}" y="${pY}" width="${pW}" height="${pH}" rx="16" fill="#065f46" stroke="#34d399" stroke-width="2" />
      ${promoStr && normalStr ? `<text x="${pX + 22}" y="${pY + 30}" font-family="Arial, Helvetica, sans-serif" font-size="18" text-decoration="line-through" fill="#a7f3d0">${escapeXml(normalStr)}</text>` : ''}
      <text x="${pX + 22}" y="${pY + (promoStr && normalStr ? 64 : 41)}" font-family="Arial, Helvetica, sans-serif" font-size="30" font-weight="bold" fill="#ffffff">${escapeXml(mainPrice)}</text>
    `
  }

  const tagLabel = (slide.tag || (slideIndex === 0 ? 'COVER' : `POIN ${slideIndex}`)).toUpperCase()
  const tagPillW = Math.min(340, Math.max(130, tagLabel.length * 14 + 44))
  const topY = Math.round(height * 0.05)

  const brandName = brand?.name || 'Cliper AI Studio'
  const brandSub = brand?.niche ? `• ${brand.niche}` : ''
  const footerY = Math.round(height * 0.93)
  const swipeHint = totalSlides > 1 && slideIndex < totalSlides - 1 ? 'Geser →' : ''

  const hasBrandLogo = Boolean(brand?.logo_path && existsSync(brand.logo_path))
  const counterX = width - padX - 92

  const overlaySvg = `
    <svg width="${width}" height="${height}" xmlns="http://www.w3.org/2000/svg">
      <!-- Top Tag Pill -->
      <rect x="${padX}" y="${topY}" width="${tagPillW}" height="42" rx="21" fill="${theme.accent}" />
      <text x="${padX + Math.round(tagPillW / 2)}" y="${topY + 27}" font-family="Arial, Helvetica, sans-serif" font-size="18" font-weight="bold" fill="${theme.pillText}" text-anchor="middle">${escapeXml(tagLabel)}</text>

      <!-- Carousel Counter -->
      ${totalSlides > 1 ? `
        <rect x="${counterX}" y="${topY}" width="92" height="42" rx="21" fill="${theme.cardBg}" stroke="${theme.accent}" stroke-width="1.5" />
        <text x="${counterX + 46}" y="${topY + 27}" font-family="Arial, Helvetica, sans-serif" font-size="18" font-weight="bold" fill="${theme.textPrimary}" text-anchor="middle">${slideIndex + 1} / ${totalSlides}</text>
      ` : ''}

      <!-- Main Typography Card -->
      <rect x="${padX}" y="${cardY}" width="${textAreaWidth}" height="${cardInnerH}" rx="24" fill="${theme.cardBg}" stroke="${theme.accent}" stroke-opacity="0.35" stroke-width="2" />
      <rect x="${padX + 28}" y="${cardY + 26}" width="64" height="6" rx="3" fill="${theme.accent}" />

      ${headingLines.map((line, i) => `
        <text x="${padX + 28}" y="${cardY + 46 + headingFontSize + i * headingStep}" font-family="Arial, Helvetica, sans-serif" font-size="${headingFontSize}" font-weight="bold" fill="${theme.textPrimary}">
          ${escapeXml(line)}
        </text>
      `).join('')}

      ${bodyLines.map((line, i) => `
        <text x="${padX + 28}" y="${cardY + 46 + headingLines.length * headingStep + 22 + bodyFontSize + i * bodyStep}" font-family="Arial, Helvetica, sans-serif" font-size="${bodyFontSize}" fill="${theme.textSecondary}">
          ${escapeXml(line)}
        </text>
      `).join('')}

      ${priceSvg}

      <!-- Bottom Branding Bar -->
      <line x1="${padX}" y1="${footerY - 34}" x2="${width - padX}" y2="${footerY - 34}" stroke="${theme.textSecondary}" stroke-opacity="0.22" stroke-width="1.5" />
      <text x="${padX}" y="${footerY}" font-family="Arial, Helvetica, sans-serif" font-size="20" font-weight="bold" fill="${theme.textPrimary}">${escapeXml(`${brandName} ${brandSub}`.trim().slice(0, 48))}</text>
      ${swipeHint ? `<text x="${width - padX}" y="${footerY}" font-family="Arial, Helvetica, sans-serif" font-size="20" font-weight="bold" fill="${theme.accent}" text-anchor="end">${escapeXml(swipeHint)}</text>` : ''}
    </svg>
  `

  const composites = [{ input: Buffer.from(overlaySvg), top: 0, left: 0 }]

  if (hasBrandLogo) {
    try {
      const logoSize = 54
      const logoBuf = await sharp(brand.logo_path)
        .resize(logoSize, logoSize, { fit: 'contain', background: { r: 15, g: 23, b: 42, alpha: 0.5 } })
        .png()
        .toBuffer()
      const logoLeft = totalSlides > 1 ? counterX - logoSize - 14 : width - padX - logoSize
      composites.push({ input: logoBuf, top: Math.max(8, topY - 6), left: Math.max(8, logoLeft) })
    } catch (logoErr) {
      console.warn('[PostStudio] Gagal menempel logo brand:', logoErr.message)
    }
  }

  await sharp(baseBuffer)
    .composite(composites)
    .jpeg({ quality: 92 })
    .toFile(outputPath)

  return outputPath
}

/**
 * Render all slides for a content_posts record to disk and update status in DB.
 */
export async function renderContentPost(postId, keys = {}) {
  const db = getDb()
  const [rows] = await db.execute(`SELECT * FROM content_posts WHERE id = ?`, [postId])
  if (rows.length === 0) throw new Error('Proyek Post/Carousel tidak ditemukan')
  const post = rows[0]

  let brand = null
  if (post.brand_id) {
    const [bRows] = await db.execute(`SELECT * FROM brands WHERE id = ?`, [post.brand_id])
    if (bRows.length > 0) brand = bRows[0]
  }

  let product = null
  if (post.product_id) {
    const [pRows] = await db.execute(`SELECT * FROM brand_products WHERE id = ?`, [post.product_id])
    if (pRows.length > 0) {
      const assets = parseJsonSafe(pRows[0].assets_json, [])
      product = { ...pRows[0], assets: Array.isArray(assets) ? assets : [] }
    }
  }

  const slides = parseJsonSafe(post.slides_json, [])
  if (!Array.isArray(slides) || slides.length === 0) {
    throw new Error('Tidak ada slide untuk dirender')
  }

  const attachedIds = parseJsonSafe(post.attached_asset_ids_json, [])
  const slideWsIds = slides.map((s) => s.workspaceAssetId).filter(Boolean)
  const loadedAssets = await loadAssetsByIds([...(Array.isArray(attachedIds) ? attachedIds : []), ...slideWsIds], post.user_id)
  const assetMap = new Map(loadedAssets.map((a) => [a.id, a]))

  await db.execute(`UPDATE content_posts SET status = 'rendering', error_message = NULL WHERE id = ?`, [postId])

  const postDir = join(POSTS_UPLOAD_ROOT, postId)
  if (!existsSync(postDir)) {
    mkdirSync(postDir, { recursive: true })
  }

  try {
    const renderedSlides = []
    for (let i = 0; i < slides.length; i++) {
      const slide = slides[i]
      const outPath = join(postDir, `slide-${i}.jpg`)
      await renderSlideImage({
        slide,
        slideIndex: i,
        totalSlides: slides.length,
        aspectRatio: post.aspect_ratio || '4:5',
        designTheme: post.design_theme || 'edu_dark',
        brand,
        product,
        assetMap,
        openaiKey: keys.openaiKey || '',
        outputPath: outPath,
      })
      renderedSlides.push({
        ...slide,
        renderedPath: outPath,
      })
    }

    await db.execute(
      `UPDATE content_posts SET slides_json = ?, slide_count = ?, status = 'complete', updated_at = NOW() WHERE id = ?`,
      [JSON.stringify(renderedSlides), renderedSlides.length, postId]
    )

    const [updated] = await db.execute(`SELECT * FROM content_posts WHERE id = ?`, [postId])
    return updated[0]
  } catch (err) {
    await db.execute(
      `UPDATE content_posts SET status = 'failed', error_message = ?, updated_at = NOW() WHERE id = ?`,
      [err.message, postId]
    )
    throw err
  }
}
