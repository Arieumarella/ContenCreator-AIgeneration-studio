import multer from 'multer'
import { join, dirname, resolve } from 'path'
import { fileURLToPath } from 'url'
import { existsSync, mkdirSync } from 'fs'

const __dirname = dirname(fileURLToPath(import.meta.url))
const UPLOAD_DIR = join(__dirname, '..', '..', 'uploads', 'raw_videos')
const BRAND_LOGOS_DIR = join(__dirname, '..', '..', 'uploads', 'brands', 'logos')
const PRODUCT_ASSETS_DIR = join(__dirname, '..', '..', 'uploads', 'brands', 'products')
export const STYLE_PREVIEWS_DIR = resolve(__dirname, '..', '..', 'uploads', 'style_previews')
export const ASSETS_UPLOAD_ROOT = resolve(__dirname, '..', '..', 'uploads', 'assets')
export const ASSETS_THUMBS_DIR = join(ASSETS_UPLOAD_ROOT, 'thumbs')
export const ASSETS_PAGES_DIR = join(ASSETS_UPLOAD_ROOT, 'pages')
export const PUBLISH_VARIANTS_DIR = resolve(__dirname, '..', '..', 'uploads', 'publish_variants')
export const VOICE_SAMPLES_DIR = resolve(__dirname, '..', '..', 'uploads', 'voice_samples')

for (const dir of [
  UPLOAD_DIR,
  BRAND_LOGOS_DIR,
  PRODUCT_ASSETS_DIR,
  STYLE_PREVIEWS_DIR,
  ASSETS_UPLOAD_ROOT,
  ASSETS_THUMBS_DIR,
  ASSETS_PAGES_DIR,
  PUBLISH_VARIANTS_DIR,
  VOICE_SAMPLES_DIR,
]) {
  if (!existsSync(dir)) {
    mkdirSync(dir, { recursive: true })
  }
}

const ALLOWED_MIMES = ['video/mp4', 'video/x-matroska', 'video/quicktime']
const ALLOWED_EXTS = ['.mp4', '.mkv', '.mov']

const storage = multer.diskStorage({
  destination: (_req, _file, cb) => cb(null, UPLOAD_DIR),
  filename: (_req, file, cb) => {
    const ext = file.originalname.match(/\.\w+$/)?.[0] || '.mp4'
    cb(null, `${Date.now()}-${Math.random().toString(36).slice(2, 8)}${ext}`)
  },
})

const fileFilter = (_req, file, cb) => {
  const ext = file.originalname.toLowerCase().match(/\.\w+$/)?.[0]
  if (ALLOWED_MIMES.includes(file.mimetype) || ALLOWED_EXTS.includes(ext)) {
    cb(null, true)
  } else {
    cb(new Error('Format file tidak didukung. Gunakan .mp4, .mkv, atau .mov'))
  }
}

export const uploadVideo = multer({
  storage,
  fileFilter,
  limits: { fileSize: parseInt(process.env.MAX_FILE_SIZE) || 524288000 },
})

// === BRAND LOGO UPLOADER ===
const LOGO_MIMES = ['image/jpeg', 'image/png', 'image/webp', 'image/svg+xml']
const LOGO_EXTS = ['.jpg', '.jpeg', '.png', '.webp', '.svg']

const logoStorage = multer.diskStorage({
  destination: (_req, _file, cb) => cb(null, BRAND_LOGOS_DIR),
  filename: (_req, file, cb) => {
    const ext = file.originalname.toLowerCase().match(/\.\w+$/)?.[0] || '.png'
    cb(null, `logo-${Date.now()}-${Math.random().toString(36).slice(2, 8)}${ext}`)
  },
})

export const uploadBrandLogo = multer({
  storage: logoStorage,
  fileFilter: (_req, file, cb) => {
    const ext = file.originalname.toLowerCase().match(/\.\w+$/)?.[0]
    if (LOGO_MIMES.includes(file.mimetype) || LOGO_EXTS.includes(ext)) {
      cb(null, true)
    } else {
      cb(new Error('Format logo tidak didukung. Gunakan .jpg, .png, .webp, atau .svg'))
    }
  },
  limits: { fileSize: 5 * 1024 * 1024 },
})

// === PRODUCT ASSETS UPLOADER (Images, PDF, Short Video) ===
const ASSET_MIMES = [
  'image/jpeg', 'image/png', 'image/webp',
  'application/pdf',
  'video/mp4', 'video/quicktime',
]
const ASSET_EXTS = ['.jpg', '.jpeg', '.png', '.webp', '.pdf', '.mp4', '.mov']

const productAssetStorage = multer.diskStorage({
  destination: (_req, _file, cb) => cb(null, PRODUCT_ASSETS_DIR),
  filename: (_req, file, cb) => {
    const ext = file.originalname.toLowerCase().match(/\.\w+$/)?.[0] || ''
    cb(null, `asset-${Date.now()}-${Math.random().toString(36).slice(2, 8)}${ext}`)
  },
})

export const uploadProductAssets = multer({
  storage: productAssetStorage,
  fileFilter: (_req, file, cb) => {
    const ext = file.originalname.toLowerCase().match(/\.\w+$/)?.[0]
    if (ASSET_MIMES.includes(file.mimetype) || ASSET_EXTS.includes(ext)) {
      cb(null, true)
    } else {
      cb(new Error('Format aset tidak didukung. Gunakan gambar (.jpg/.png/.webp), .pdf, atau video (.mp4/.mov)'))
    }
  },
  limits: { fileSize: 50 * 1024 * 1024 },
})

// === STYLE PREVIEW VIDEO UPLOADER ===
const PREVIEW_MIMES = ['video/mp4', 'video/webm', 'video/quicktime']
const PREVIEW_EXTS = ['.mp4', '.webm', '.mov']

const stylePreviewStorage = multer.diskStorage({
  destination: (_req, _file, cb) => cb(null, STYLE_PREVIEWS_DIR),
  filename: (_req, file, cb) => {
    const ext = file.originalname.toLowerCase().match(/\.\w+$/)?.[0] || '.mp4'
    cb(null, `preview-${Date.now()}-${Math.random().toString(36).slice(2, 8)}${ext}`)
  },
})

export const uploadStylePreview = multer({
  storage: stylePreviewStorage,
  fileFilter: (_req, file, cb) => {
    const ext = file.originalname.toLowerCase().match(/\.\w+$/)?.[0]
    if (PREVIEW_MIMES.includes(file.mimetype) || PREVIEW_EXTS.includes(ext)) {
      cb(null, true)
    } else {
      cb(new Error('Format preview video tidak didukung. Gunakan .mp4, .webm, atau .mov'))
    }
  },
  limits: { fileSize: 30 * 1024 * 1024 },
})

// === UNIVERSAL WORKSPACE ASSETS UPLOADER (Images, PDF, TXT/MD, B-Roll Video, Audio) ===
const WS_ASSET_MIMES = [
  'image/jpeg', 'image/png', 'image/webp',
  'application/pdf',
  'text/plain', 'text/markdown',
  'video/mp4', 'video/quicktime', 'video/x-matroska', 'video/webm',
  'audio/mpeg', 'audio/wav', 'audio/mp4', 'audio/x-m4a',
]
const WS_ASSET_EXTS = [
  '.jpg', '.jpeg', '.png', '.webp',
  '.pdf', '.txt', '.md',
  '.mp4', '.mov', '.mkv', '.webm',
  '.mp3', '.wav', '.m4a',
]

const workspaceAssetStorage = multer.diskStorage({
  destination: (_req, _file, cb) => cb(null, ASSETS_UPLOAD_ROOT),
  filename: (_req, file, cb) => {
    const ext = file.originalname.toLowerCase().match(/\.\w+$/)?.[0] || ''
    cb(null, `ws-${Date.now()}-${Math.random().toString(36).slice(2, 8)}${ext}`)
  },
})

export const uploadWorkspaceAssets = multer({
  storage: workspaceAssetStorage,
  fileFilter: (_req, file, cb) => {
    const ext = file.originalname.toLowerCase().match(/\.\w+$/)?.[0] || ''
    if (WS_ASSET_MIMES.includes(file.mimetype) || WS_ASSET_EXTS.includes(ext)) {
      cb(null, true)
    } else {
      cb(new Error('Format file tidak didukung. Gunakan Gambar (.jpg/.png/.webp), PDF, Teks (.txt/.md), Video B-Roll (.mp4/.mov/.mkv), atau Audio (.mp3/.wav)'))
    }
  },
  limits: { fileSize: 100 * 1024 * 1024 },
})

// === VOICE CLONING AUDIO SAMPLE UPLOADER ===
const VOICE_MIMES = [
  'audio/mpeg', 'audio/mp3', 'audio/wav', 'audio/x-wav', 'audio/wave',
  'audio/mp4', 'audio/m4a', 'audio/x-m4a', 'audio/aac',
  'audio/ogg', 'audio/webm', 'video/webm', 'audio/flac',
]
const VOICE_EXTS = ['.mp3', '.wav', '.m4a', '.ogg', '.webm', '.aac', '.flac']

const voiceSampleStorage = multer.diskStorage({
  destination: (_req, _file, cb) => cb(null, VOICE_SAMPLES_DIR),
  filename: (_req, file, cb) => {
    const ext = file.originalname.toLowerCase().match(/\.\w+$/)?.[0] || '.webm'
    cb(null, `voice-raw-${Date.now()}-${Math.random().toString(36).slice(2, 8)}${ext}`)
  },
})

export const uploadVoiceSample = multer({
  storage: voiceSampleStorage,
  fileFilter: (_req, file, cb) => {
    const ext = file.originalname.toLowerCase().match(/\.\w+$/)?.[0] || ''
    const baseMime = String(file.mimetype || '').split(';')[0].trim().toLowerCase()
    if (VOICE_MIMES.includes(baseMime) || VOICE_EXTS.includes(ext)) {
      cb(null, true)
    } else {
      cb(new Error('Format sampel suara tidak didukung. Gunakan .mp3, .wav, .m4a, .ogg, .webm, .aac, atau .flac'))
    }
  },
  limits: { fileSize: 25 * 1024 * 1024 },
})
