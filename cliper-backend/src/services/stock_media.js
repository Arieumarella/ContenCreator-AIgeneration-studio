import axios from 'axios'
import { join } from 'path'
import { statSync, existsSync, unlinkSync } from 'fs'
import { v4 as uuidv4 } from 'uuid'
import { getDb } from '../db/index.js'
import { encrypt, decrypt } from './encryption.js'
import { downloadFileFromUrl } from './engines/utils.js'
import { ASSETS_UPLOAD_ROOT } from '../middleware/upload.js'
import { processUploadedAsset } from './asset_processor.js'

const STOCK_PROVIDER_ID = 'pexels'

function maskKey(plainKey) {
  if (!plainKey || typeof plainKey !== 'string') return null
  if (plainKey.length <= 6) return '••••••'
  return `••••${plainKey.slice(-4)}`
}

export async function getPexelsStatus(userId) {
  const db = getDb()
  const [rows] = await db.execute(
    `SELECT encrypted_api_key FROM video_engine_configs WHERE provider = ? AND user_id = ?`,
    [STOCK_PROVIDER_ID, userId]
  )
  const enc = rows[0]?.encrypted_api_key
  if (!enc) return { configured: false, keyPreview: null }
  try {
    const plain = decrypt(enc)
    return { configured: Boolean(plain), keyPreview: maskKey(plain) }
  } catch {
    return { configured: true, keyPreview: '••••••' }
  }
}

export async function getDecryptedPexelsKey(overrideHeaderKey = '', userId) {
  if (typeof overrideHeaderKey === 'string' && overrideHeaderKey.trim()) {
    return overrideHeaderKey.trim()
  }
  const db = getDb()
  const [rows] = await db.execute(
    `SELECT encrypted_api_key FROM video_engine_configs WHERE provider = ? AND user_id = ?`,
    [STOCK_PROVIDER_ID, userId]
  )
  if (!rows[0]?.encrypted_api_key) return null
  try {
    return decrypt(rows[0].encrypted_api_key)
  } catch {
    return null
  }
}

export async function savePexelsKey(apiKey, userId) {
  if (!apiKey || !String(apiKey).trim()) {
    throw new Error('API Key Pexels tidak boleh kosong')
  }
  const clean = String(apiKey).trim()
  const encrypted = encrypt(clean)
  const db = getDb()

  await db.execute(
    `INSERT INTO video_engine_configs
      (user_id, provider, display_name, encrypted_api_key, base_url, is_enabled)
     VALUES (?, ?, 'Pexels Stock HD', ?, 'https://api.pexels.com', 1)
     ON DUPLICATE KEY UPDATE
       encrypted_api_key = VALUES(encrypted_api_key),
       updated_at = NOW()`,
    [userId, STOCK_PROVIDER_ID, encrypted]
  )

  return { configured: true, keyPreview: maskKey(clean) }
}

export async function clearPexelsKey(userId) {
  const db = getDb()
  await db.execute(
    `UPDATE video_engine_configs SET encrypted_api_key = NULL, updated_at = NOW() WHERE provider = ? AND user_id = ?`,
    [STOCK_PROVIDER_ID, userId]
  )
  return { configured: false, keyPreview: null }
}

/**
 * Search HD stock photos or B-Roll videos via Pexels API.
 */
export async function searchPexelsMedia({
  query,
  type = 'video',
  orientation = 'portrait',
  perPage = 8,
  apiKey,
}) {
  if (!apiKey) {
    throw new Error('API Key Pexels belum dikonfigurasi. Anda dapat mengambil API Key gratis dari pexels.com/api.')
  }
  if (!query || !String(query).trim()) {
    throw new Error('Kata kunci pencarian stock media wajib diisi')
  }

  const cleanOrientation = ['portrait', 'landscape', 'square'].includes(orientation) ? orientation : 'portrait'
  const limit = Math.min(20, Math.max(1, Number(perPage) || 8))

  if (type === 'photo') {
    const res = await axios.get('https://api.pexels.com/v1/search', {
      params: {
        query: query.trim(),
        orientation: cleanOrientation,
        per_page: limit,
      },
      headers: { Authorization: apiKey },
      timeout: 15000,
    })

    return (res.data?.photos || []).map((p) => ({
      id: `pexels-photo-${p.id}`,
      source: 'pexels',
      type: 'photo',
      title: p.alt || `Pexels Photo #${p.id}`,
      author: p.photographer || 'Pexels',
      thumbnailUrl: p.src?.medium || p.src?.small || p.src?.original,
      previewUrl: p.src?.large || p.src?.medium,
      downloadUrl: p.src?.large2x || p.src?.original,
      width: p.width,
      height: p.height,
      duration: null,
    }))
  }

  const res = await axios.get('https://api.pexels.com/videos/search', {
    params: {
      query: query.trim(),
      orientation: cleanOrientation,
      per_page: limit,
    },
    headers: { Authorization: apiKey },
    timeout: 15000,
  })

  return (res.data?.videos || []).map((v) => {
    const mp4Files = (v.video_files || []).filter((f) => f.file_type === 'video/mp4' && f.link)
    mp4Files.sort((a, b) => (b.width || 0) - (a.width || 0))
    const hdFile = mp4Files.find((f) => (f.width || 0) <= 1280) || mp4Files[0]
    const previewFile = mp4Files.find((f) => (f.width || 0) <= 720) || hdFile

    return {
      id: `pexels-video-${v.id}`,
      source: 'pexels',
      type: 'video',
      title: `Pexels B-Roll #${v.id}`,
      author: v.user?.name || 'Pexels',
      thumbnailUrl: v.image,
      previewUrl: previewFile?.link || v.image,
      downloadUrl: hdFile?.link || null,
      width: hdFile?.width || v.width,
      height: hdFile?.height || v.height,
      duration: v.duration || null,
    }
  }).filter((item) => Boolean(item.downloadUrl))
}

/**
 * Download a Pexels HD photo or B-Roll MP4 into the workspace Asset Library.
 */
export async function importStockMediaToAsset({
  downloadUrl,
  type = 'photo',
  title = 'Pexels Stock',
  brandId = null,
  userId = null,
}) {
  if (!downloadUrl || !/^https:\/\//i.test(downloadUrl)) {
    throw new Error('URL unduhan stock media tidak valid')
  }

  const assetId = uuidv4()
  const isVideo = type === 'video'
  const ext = isVideo ? '.mp4' : '.jpg'
  const mimeType = isVideo ? 'video/mp4' : 'image/jpeg'
  const safeBase = String(title || 'pexels-stock').replace(/[^a-zA-Z0-9._-]+/g, '-').slice(0, 60)
  const originalName = `${safeBase}${ext}`
  const localPath = join(ASSETS_UPLOAD_ROOT, `ws-stock-${assetId}${ext}`)

  try {
    await downloadFileFromUrl(downloadUrl, localPath)
    const size = statSync(localPath).size
    const processed = await processUploadedAsset({
      assetId,
      filePath: localPath,
      originalName,
      mimeType,
    })

    const db = getDb()
    await db.execute(
      `INSERT INTO assets
        (id, user_id, brand_id, type, original_name, mime_type, file_size, file_path, thumbnail_path, extracted_text, extracted_pages_json, duration_sec, metadata_json)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        assetId,
        userId,
        brandId || null,
        processed.type,
        originalName,
        mimeType,
        size,
        localPath,
        processed.thumbnailPath,
        processed.extractedText,
        JSON.stringify(processed.extractedPages || []),
        processed.durationSec,
        JSON.stringify({ ...(processed.metadata || {}), source: 'pexels', sourceUrl: downloadUrl }),
      ]
    )

    const [rows] = await db.execute(`SELECT * FROM assets WHERE id = ?`, [assetId])
    return rows[0]
  } catch (err) {
    if (existsSync(localPath)) {
      try { unlinkSync(localPath) } catch {}
    }
    throw err
  }
}
