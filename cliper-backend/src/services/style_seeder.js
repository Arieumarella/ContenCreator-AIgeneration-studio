import { join } from 'path'
import { existsSync } from 'fs'
import { spawn } from 'child_process'
import sharp from 'sharp'
import { getDb } from '../db/index.js'
import { STYLE_PREVIEWS_DIR } from '../middleware/upload.js'

/**
 * Default System Style Library presets (Engine-Ready for Local FFmpeg, Seedance 2.5, MAGI-2, HeyGen, Creatify).
 */
export const SYSTEM_STYLES = [
  {
    id: 'affiliate-shopee-showcase',
    name: 'Shopee / TikTok Affiliate Showcase',
    category: 'affiliate',
    description: 'Style iklan produk cepat dengan badge harga promo, coret harga normal, animasi zoom produk, & panah CTA keranjang kuning.',
    aspect_ratio: '9:16',
    duration_preset: '15-30s',
    render_mode: 'scene_based',
    default_engine: 'local_ffmpeg',
    default_model: 'bytedance/seedance-2.5/image-to-video',
    supported_engines_json: ['local_ffmpeg', 'fal', 'gateway', 'creatify'],
    script_prompt_template: 'Susun naskah iklan konversi tinggi dengan struktur: Hook masalah/kebutuhan (3 detik) -> Solusi produk & fitur unggulan -> Bukti/Promo harga -> CTA cek keranjang kuning.',
    visual_prompt_style: 'Commercial studio product photography, bright lighting, crisp focus, subtle motion showcase, clean background',
    engine_config_json: {
      subtitleStyle: 'tiktok-yellow',
      motion: 'zoom_in',
      transition: 'fade',
      showPriceBadge: true,
      showCtaArrow: true,
      useNativeAudio: false,
    },
  },
  {
    id: 'ai-cinematic-seedance',
    name: 'Cinematic AI Motion (Seedance 2.5 / MAGI-2)',
    category: 'shorts',
    description: 'Video AI beranimasi penuh dari teks atau foto produk menggunakan ByteDance Seedance 2.5 / MAGI-2 lengkap dengan native audio.',
    aspect_ratio: '9:16',
    duration_preset: '15-30s',
    render_mode: 'scene_based',
    default_engine: 'fal',
    default_model: 'bytedance/seedance-2.5/text-to-video',
    supported_engines_json: ['fal', 'gateway', 'replicate', 'local_ffmpeg'],
    script_prompt_template: 'Buat narasi visual sinematik per scene (maks 5 detik per klip) dengan deskripsi gerakan kamera (dolly, tracking shot, orbit) dan suasana suara.',
    visual_prompt_style: 'Ultra-detailed 8k cinematic film, dynamic camera dolly movement, volumetric lighting, realistic physics',
    engine_config_json: {
      subtitleStyle: 'cyberpunk',
      motion: 'dolly_in',
      transition: 'dissolve',
      useNativeAudio: true,
      clipDurationSec: 5,
    },
  },
  {
    id: 'ai-story-magi2',
    name: 'Native Audio Story / Film Pendek (MAGI-2)',
    category: 'shorts',
    description: 'Penceritaan visual panjang hingga 30 detik per shot dengan dialog/SFX native audio & konsistensi karakter Omni-Reference MAGI-2.',
    aspect_ratio: '9:16',
    duration_preset: '30-60s',
    render_mode: 'scene_based',
    default_engine: 'gateway',
    default_model: 'magi-2',
    supported_engines_json: ['gateway', 'replicate', 'fal', 'local_ffmpeg'],
    script_prompt_template: 'Buat naskah cerita dramatis atau studi kasus singkat dengan dialog natural, efek suara lingkungan (foley), dan konsistensi karakter antar adegan.',
    visual_prompt_style: 'Photorealistic narrative film shot, 25fps cinema texture, consistent character appearance, expressive lighting',
    engine_config_json: {
      subtitleStyle: 'classic-white',
      motion: 'pan_right',
      transition: 'fade',
      useNativeAudio: true,
      omniReference: true,
      clipDurationSec: 10,
    },
  },
  {
    id: 'faceless-viral-shorts',
    name: 'Faceless Viral Storytelling',
    category: 'shorts',
    description: 'Style Shorts/Reels populer tanpa wajah: hook provokatif di 2 detik awal, pergerakan visual cepat, dan subtitle besar Hormozi Box.',
    aspect_ratio: '9:16',
    duration_preset: '30-60s',
    render_mode: 'scene_based',
    default_engine: 'local_ffmpeg',
    default_model: 'ffmpeg-kenburns',
    supported_engines_json: ['local_ffmpeg', 'fal', 'gateway', 'replicate'],
    script_prompt_template: 'Tulis naskah storytelling retensi tinggi: kalimat pembuka mengejutkan, fakta tak terduga tiap 5 detik, dan penutup memicu diskusi komentar.',
    visual_prompt_style: 'Moody high-contrast editorial illustration, dramatic shadows, gripping focal point',
    engine_config_json: {
      subtitleStyle: 'hormozi-box',
      motion: 'zoom_in',
      transition: 'slideleft',
      useNativeAudio: false,
    },
  },
  {
    id: 'edu-micro-explainer',
    name: 'Edukasi & Persona Explainer (Lentera Style)',
    category: 'explainer',
    description: 'Dirancang untuk konten edukasi/sains/persona non-jualan (seperti Lentera Fisika): visual diagram bersih, narasi tenang, mudah dipahami.',
    aspect_ratio: '9:16',
    duration_preset: '30-60s',
    render_mode: 'scene_based',
    default_engine: 'local_ffmpeg',
    default_model: 'ffmpeg-kenburns',
    supported_engines_json: ['local_ffmpeg', 'fal', 'gateway', 'heygen'],
    script_prompt_template: 'Jelaskan konsep ilmiah atau pengetahuan rumit menggunakan analogi sehari-hari yang mudah dibayangkan, terstruktur, dan akurat.',
    visual_prompt_style: 'Clean minimalist scientific visualization, glowing schematic diagrams on deep slate background, educational art',
    engine_config_json: {
      subtitleStyle: 'neon-green',
      motion: 'zoom_out',
      transition: 'fade',
      useNativeAudio: false,
    },
  },
  {
    id: 'youtube-documentary-long',
    name: 'YouTube Documentary & Video Esai',
    category: 'youtube_long',
    description: 'Format widescreen 16:9 berdurasi panjang (5-15 menit) dengan chapter title, transisi dissolve halus, & audio mixing dokumenter.',
    aspect_ratio: '16:9',
    duration_preset: '5-15m',
    render_mode: 'scene_based',
    default_engine: 'local_ffmpeg',
    default_model: 'ffmpeg-kenburns',
    supported_engines_json: ['local_ffmpeg', 'fal', 'gateway'],
    script_prompt_template: 'Susun naskah dokumenter esai mendalam dalam 10-15 bab kronologis: pembuka misteri/pertanyaan besar, pendalaman sejarah/sains, dan refleksi penutup.',
    visual_prompt_style: 'Atmospheric documentary widescreen photography, warm archival color grading, painterly realism',
    engine_config_json: {
      subtitleStyle: 'classic-white',
      motion: 'ken_burns_alt',
      transition: 'dissolve',
      showChapterCards: true,
      useNativeAudio: false,
    },
  },
  {
    id: 'top5-listicle-countdown',
    name: 'Top 5 / Listicle Countdown',
    category: 'listicle',
    description: 'Format hitung mundur 5-4-3-2-1 untuk rekomendasi produk toko, fakta unik, atau ranking topik dengan badge nomor menonjol.',
    aspect_ratio: '9:16',
    duration_preset: '30-60s',
    render_mode: 'scene_based',
    default_engine: 'local_ffmpeg',
    default_model: 'ffmpeg-kenburns',
    supported_engines_json: ['local_ffmpeg', 'fal', 'gateway'],
    script_prompt_template: 'Buat daftar 5 poin berurutan dari nomor 5 menuju nomor 1 yang paling menarik/rekomendasi terbaik, tiap poin padat dan punchy.',
    visual_prompt_style: 'Vibrant clean commercial showcase, bold focal subject, crisp high-contrast lighting',
    engine_config_json: {
      subtitleStyle: 'tiktok-yellow',
      motion: 'zoom_in',
      transition: 'wiperight',
      showCountdownBadge: true,
      useNativeAudio: false,
    },
  },
  {
    id: 'ugc-avatar-presenter',
    name: 'AI Avatar / UGC Product Review (Turnkey)',
    category: 'ugc',
    description: 'Video utuh langsung jadi tanpa FFmpeg — presenter AI / kreator UGC membawakan review produk atau edukasi secara natural.',
    aspect_ratio: '9:16',
    duration_preset: '30-60s',
    render_mode: 'turnkey_full_video',
    default_engine: 'heygen',
    default_model: 'heygen-avatar-v2',
    supported_engines_json: ['heygen', 'creatify', 'gateway', 'local_ffmpeg'],
    script_prompt_template: 'Tulis naskah monolog orang pertama bergaya kreator UGC yang ramah, jujur, dan persuasif tanpa terasa seperti robot.',
    visual_prompt_style: 'Natural smartphone selfie UGC framing, warm indoor room lighting, authentic creator vibe',
    engine_config_json: {
      subtitleStyle: 'hot-pink',
      motion: 'presenter_frame',
      transition: 'fade',
      useNativeAudio: true,
    },
  },
]

const CATEGORY_THEMES = {
  affiliate: { c1: '#064e3b', c2: '#0f172a', accent: '#10b981', tag: 'AFFILIATE SHOWCASE' },
  shorts: { c1: '#311042', c2: '#0f172a', accent: '#ec4899', tag: 'AI SHORTS MOTION' },
  explainer: { c1: '#0c4a6e', c2: '#0f172a', accent: '#38bdf8', tag: 'EDU & PERSONA' },
  youtube_long: { c1: '#1e1b4b', c2: '#090d16', accent: '#818cf8', tag: 'YOUTUBE DOCUMENTARY' },
  listicle: { c1: '#451a03', c2: '#0f172a', accent: '#f59e0b', tag: 'TOP 5 LISTICLE' },
  ugc: { c1: '#4c1d95', c2: '#0f172a', accent: '#c084fc', tag: 'TURNKEY AI AVATAR' },
  carousel: { c1: '#1e293b', c2: '#0f172a', accent: '#22d3ee', tag: 'CAROUSEL / VISUAL' },
}

function escapeXml(str) {
  return String(str || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;')
}

function wrapLines(text, maxChars = 24, maxLines = 2) {
  const words = String(text || '').trim().split(/\s+/).filter(Boolean)
  const lines = []
  let line = ''
  for (const w of words) {
    if ((line + ' ' + w).trim().length <= maxChars) {
      line = (line + ' ' + w).trim()
    } else {
      if (line) lines.push(line)
      line = w
      if (lines.length >= maxLines) break
    }
  }
  if (line && lines.length < maxLines) lines.push(line)
  return lines.length > 0 ? lines : ['Style Preview']
}

function getPreviewDimensions(aspectRatio) {
  if (aspectRatio === '16:9') return { width: 640, height: 360 }
  if (aspectRatio === '1:1') return { width: 480, height: 480 }
  return { width: 360, height: 640 }
}

function buildCategoryMockupSvg(style, w, h, theme) {
  const cat = style.category
  const cx = Math.round(w / 2)
  const cy = Math.round(h / 2)

  if (cat === 'affiliate') {
    return `
      <rect x="${cx - 95}" y="${cy - 90}" width="190" height="170" rx="18" fill="rgba(255,255,255,0.06)" stroke="${theme.accent}" stroke-width="1.5" />
      <circle cx="${cx}" cy="${cy - 25}" r="42" fill="rgba(16,185,129,0.18)" stroke="${theme.accent}" stroke-width="1.5" />
      <text x="${cx}" y="${cy - 18}" font-family="Arial, sans-serif" font-size="14" font-weight="bold" fill="#ecfdf5" text-anchor="middle">PRODUK</text>
      <rect x="${cx - 75}" y="${cy + 32}" width="150" height="32" rx="8" fill="${theme.accent}" />
      <text x="${cx}" y="${cy + 53}" font-family="Arial, sans-serif" font-size="13" font-weight="bold" fill="#022c22" text-anchor="middle">PROMO Rp199K</text>
    `
  }

  if (cat === 'listicle') {
    return `
      <rect x="${cx - 80}" y="${cy - 80}" width="160" height="145" rx="18" fill="rgba(245,158,11,0.12)" stroke="${theme.accent}" stroke-width="1.5" />
      <text x="${cx}" y="${cy - 5}" font-family="Arial, sans-serif" font-size="54" font-weight="bold" fill="${theme.accent}" text-anchor="middle">#5</text>
      <text x="${cx}" y="${cy + 35}" font-family="Arial, sans-serif" font-size="12" font-weight="bold" fill="#fef3c7" text-anchor="middle">COUNTDOWN LIST</text>
    `
  }

  if (cat === 'explainer') {
    return `
      <circle cx="${cx}" cy="${cy - 15}" r="66" fill="none" stroke="rgba(56,189,248,0.35)" stroke-width="1.5" stroke-dasharray="6 4" />
      <ellipse cx="${cx}" cy="${cy - 15}" rx="86" ry="30" fill="none" stroke="${theme.accent}" stroke-width="1.5" />
      <circle cx="${cx}" cy="${cy - 15}" r="14" fill="${theme.accent}" />
      <circle cx="${cx + 68}" cy="${cy - 15}" r="6" fill="#f8fafc" />
    `
  }

  if (cat === 'ugc') {
    return `
      <rect x="${cx - 72}" y="${cy - 85}" width="144" height="155" rx="22" fill="rgba(192,132,252,0.12)" stroke="${theme.accent}" stroke-width="1.5" />
      <circle cx="${cx}" cy="${cy - 30}" r="26" fill="rgba(192,132,252,0.35)" />
      <path d="M ${cx - 40} ${cy + 42} Q ${cx} ${cy + 2} ${cx + 40} ${cy + 42}" fill="rgba(192,132,252,0.35)" />
      <text x="${cx}" y="${cy + 60}" font-family="Arial, sans-serif" font-size="10" font-weight="bold" fill="#f3e8ff" text-anchor="middle">AI PRESENTER / UGC</text>
    `
  }

  // shorts / youtube_long / carousel waveform & cinematic frame
  return `
    <rect x="${cx - 110}" y="${cy - 70}" width="220" height="125" rx="16" fill="rgba(255,255,255,0.05)" stroke="${theme.accent}" stroke-width="1.5" />
    <polygon points="${cx - 12},${cy - 22} ${cx - 12},${cy + 8} ${cx + 16},${cy - 7}" fill="${theme.accent}" />
    <rect x="${cx - 70}" y="${cy + 26}" width="140" height="6" rx="3" fill="rgba(255,255,255,0.16)" />
    <rect x="${cx - 70}" y="${cy + 26}" width="84" height="6" rx="3" fill="${theme.accent}" />
  `
}

function runFfmpeg(args) {
  return new Promise((resolve, reject) => {
    const proc = spawn('ffmpeg', args)
    let stderr = ''
    proc.stderr.on('data', (d) => { stderr += d.toString() })
    proc.on('close', (code) => {
      if (code === 0) resolve()
      else reject(new Error(`FFmpeg preview gagal (code ${code}): ${stderr.slice(-300)}`))
    })
    proc.on('error', reject)
  })
}

/**
 * Render a polished 5-second animated MP4 preview + JPG thumbnail for any video_style entry.
 */
export async function generateStylePreview(style) {
  const { width, height } = getPreviewDimensions(style.aspect_ratio)
  const theme = CATEGORY_THEMES[style.category] || CATEGORY_THEMES.shorts
  const titleLines = wrapLines(style.name, width >= 480 ? 28 : 20, 2)
  const cx = Math.round(width / 2)
  const engineLabel = (style.default_model || style.default_engine || 'local_ffmpeg').toUpperCase()
  const titleStartY = Math.round(height * 0.2)

  const titleSvg = titleLines
    .map((line, i) => `<text x="${cx}" y="${titleStartY + i * 26}" font-family="Arial, sans-serif" font-size="20" font-weight="bold" fill="#f8fafc" text-anchor="middle">${escapeXml(line)}</text>`)
    .join('\n')

  const svg = `
    <svg width="${width}" height="${height}" viewBox="0 0 ${width} ${height}" xmlns="http://www.w3.org/2000/svg">
      <defs>
        <linearGradient id="bg" x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stop-color="${theme.c1}" />
          <stop offset="100%" stop-color="${theme.c2}" />
        </linearGradient>
      </defs>
      <rect width="100%" height="100%" fill="url(#bg)" />
      <rect x="16" y="16" width="${width - 32}" height="${height - 32}" rx="18" fill="none" stroke="rgba(255,255,255,0.12)" stroke-width="1" />

      <rect x="${cx - 90}" y="${Math.round(height * 0.08)}" width="180" height="24" rx="12" fill="rgba(15,23,42,0.75)" stroke="${theme.accent}" stroke-width="1" />
      <text x="${cx}" y="${Math.round(height * 0.08) + 16}" font-family="Arial, sans-serif" font-size="10" font-weight="bold" fill="${theme.accent}" text-anchor="middle">${escapeXml(theme.tag)}</text>

      ${titleSvg}
      ${buildCategoryMockupSvg(style, width, height, theme)}

      <rect x="${cx - 125}" y="${Math.round(height * 0.78)}" width="250" height="32" rx="8" fill="rgba(2,6,23,0.82)" stroke="rgba(255,255,255,0.15)" stroke-width="1" />
      <text x="${cx}" y="${Math.round(height * 0.78) + 20}" font-family="Arial, sans-serif" font-size="12" font-weight="bold" fill="#facc15" text-anchor="middle">SUBTITLE &amp; MOTION PREVIEW</text>

      <text x="${cx}" y="${Math.round(height * 0.91)}" font-family="Arial, sans-serif" font-size="10" font-weight="bold" fill="#94a3b8" text-anchor="middle">${escapeXml(`${style.aspect_ratio} • ${style.duration_preset} • ${engineLabel.slice(0, 26)}`)}</text>
    </svg>
  `

  const thumbPath = join(STYLE_PREVIEWS_DIR, `${style.id}.jpg`)
  const videoPath = join(STYLE_PREVIEWS_DIR, `${style.id}.mp4`)

  await sharp(Buffer.from(svg))
    .jpeg({ quality: 90 })
    .toFile(thumbPath)

  await runFfmpeg([
    '-y',
    '-loop', '1',
    '-i', thumbPath,
    '-vf', `scale=${width * 2}:${height * 2},zoompan=z='min(zoom+0.0012,1.15)':x='iw/2-(iw/zoom/2)':y='ih/2-(ih/zoom/2)':d=125:s=${width}x${height}:fps=25,fade=t=in:st=0:d=0.35,fade=t=out:st=4.4:d=0.6`,
    '-c:v', 'libx264',
    '-preset', 'ultrafast',
    '-t', '5',
    '-pix_fmt', 'yuv420p',
    '-movflags', '+faststart',
    videoPath,
  ])

  const db = getDb()
  await db.execute(
    `UPDATE video_styles SET preview_video_path = ?, preview_thumbnail_path = ? WHERE id = ?`,
    [videoPath, thumbPath, style.id]
  )

  return { videoPath, thumbPath }
}

async function generateMissingPreviews(styles) {
  for (const style of styles) {
    try {
      await generateStylePreview(style)
    } catch (err) {
      console.warn(`[Styles] Gagal membuat preview untuk ${style.id}:`, err.message)
    }
  }
}

/**
 * Seed default system styles into video_styles (preserving user customizations)
 * and ensure every style has an animated preview video & thumbnail on disk.
 */
export async function seedSystemStyles({ waitForPreviews = false } = {}) {
  const db = getDb()

  for (const s of SYSTEM_STYLES) {
    await db.execute(
      `INSERT IGNORE INTO video_styles
        (id, name, category, description, aspect_ratio, duration_preset, render_mode, default_engine, default_model, supported_engines_json, script_prompt_template, visual_prompt_style, engine_config_json, is_system)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1)`,
      [
        s.id,
        s.name,
        s.category,
        s.description,
        s.aspect_ratio,
        s.duration_preset,
        s.render_mode,
        s.default_engine,
        s.default_model,
        JSON.stringify(s.supported_engines_json),
        s.script_prompt_template,
        s.visual_prompt_style,
        JSON.stringify(s.engine_config_json),
      ]
    )
  }

  const [rows] = await db.execute(`SELECT * FROM video_styles`)
  const missing = rows.filter(
    (r) =>
      !r.preview_video_path ||
      !existsSync(r.preview_video_path) ||
      !r.preview_thumbnail_path ||
      !existsSync(r.preview_thumbnail_path)
  )

  if (missing.length > 0) {
    console.log(`[Styles] Menyiapkan ${missing.length} video preview style...`)
    if (waitForPreviews) {
      await generateMissingPreviews(missing)
    } else {
      generateMissingPreviews(missing).catch((err) => console.error('[Styles] Preview background error:', err.message))
    }
  }
}
