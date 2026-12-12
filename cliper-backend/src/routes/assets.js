import { Router } from 'express'
import { v4 as uuidv4 } from 'uuid'
import { existsSync, unlinkSync } from 'fs'
import { resolve } from 'path'
import { getDb } from '../db/index.js'
import { ASSETS_UPLOAD_ROOT, uploadWorkspaceAssets } from '../middleware/upload.js'
import { processUploadedAsset, cleanupAssetFiles } from '../services/asset_processor.js'
import {
  getPexelsStatus,
  getDecryptedPexelsKey,
  savePexelsKey,
  clearPexelsKey,
  searchPexelsMedia,
  importStockMediaToAsset,
} from '../services/stock_media.js'

const router = Router()

const VALID_ASSET_TYPES = ['image', 'pdf', 'text', 'video', 'audio']

function parseJsonSafe(val, fallback) {
  if (val === null || val === undefined || val === '') return fallback
  if (typeof val === 'object') return val
  try {
    return JSON.parse(val)
  } catch {
    return fallback
  }
}

function handleUploadMiddleware(req, res, next) {
  uploadWorkspaceAssets.array('files', 10)(req, res, (err) => {
    if (err) {
      const msg = err.code === 'LIMIT_FILE_SIZE'
        ? 'Ukuran setiap file aset maksimal 100 MB'
        : err.message
      return res.status(400).json({ error: msg })
    }
    next()
  })
}

export function formatAssetRow(row, { includeFullText = false } = {}) {
  const rawPages = parseJsonSafe(row.extracted_pages_json, [])
  const pages = (Array.isArray(rawPages) ? rawPages : []).map((p, idx) => {
    const hasImg = Boolean(p?.imagePath && existsSync(p.imagePath))
    return {
      page: p?.page || idx + 1,
      textPreview: String(p?.text || '').slice(0, 240),
      hasImage: hasImg,
      imageUrl: hasImg ? `/api/assets/${row.id}/pages/${idx}` : null,
    }
  })
  const metadata = parseJsonSafe(row.metadata_json, {})
  const hasFile = Boolean(row.file_path && existsSync(row.file_path))
  const hasThumb = Boolean(row.thumbnail_path && existsSync(row.thumbnail_path))

  const result = {
    id: row.id,
    brandId: row.brand_id || null,
    brandName: row.brand_name || null,
    jobId: row.job_id || null,
    postId: row.post_id || null,
    type: row.type,
    originalName: row.original_name,
    mimeType: row.mime_type || null,
    fileSize: Number(row.file_size || 0),
    fileUrl: hasFile ? `/api/assets/${row.id}/file` : null,
    thumbnailUrl: hasThumb ? `/api/assets/${row.id}/thumbnail` : null,
    durationSec: row.duration_sec !== null && row.duration_sec !== undefined ? parseFloat(row.duration_sec) : null,
    hasExtractedText: Boolean(row.extracted_text && row.extracted_text.trim()),
    textPreview: row.extracted_text ? row.extracted_text.slice(0, 500) : '',
    pageCount: pages.length || Number(metadata.pageCount || 0),
    pages,
    metadata,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  }

  if (includeFullText) {
    result.extractedText = row.extracted_text || ''
  }

  return result
}

// ============================================================
// LIST & UPLOAD WORKSPACE ASSETS
// ============================================================

router.get('/', async (req, res) => {
  try {
    const db = getDb()
    const { brandId, includeGlobal, type } = req.query

    let sql = `
      SELECT a.*, b.name AS brand_name
      FROM assets a
      LEFT JOIN brands b ON b.id = a.brand_id
    `
    const conditions = ['a.user_id = ?']
    const params = [req.user.id]

    if (brandId && brandId !== 'all') {
      if (includeGlobal === 'true' || includeGlobal === '1') {
        conditions.push(`(a.brand_id = ? OR a.brand_id IS NULL)`)
        params.push(brandId)
      } else {
        conditions.push(`a.brand_id = ?`)
        params.push(brandId)
      }
    }

    if (type && VALID_ASSET_TYPES.includes(type)) {
      conditions.push(`a.type = ?`)
      params.push(type)
    }

    if (conditions.length > 0) {
      sql += ` WHERE ` + conditions.join(' AND ')
    }
    sql += ` ORDER BY a.created_at DESC`

    const [rows] = await db.execute(sql, params)
    res.json({ assets: rows.map((r) => formatAssetRow(r)) })
  } catch (err) {
    res.status(500).json({ error: 'Gagal mengambil daftar aset: ' + err.message })
  }
})

router.post('/upload', handleUploadMiddleware, async (req, res) => {
  const files = req.files || []
  if (files.length === 0) {
    return res.status(400).json({ error: 'Minimal 1 file aset wajib diunggah' })
  }

  const brandId = (req.body.brandId || '').trim() || null
  const createdAssets = []

  try {
    const db = getDb()

    if (brandId) {
      const [bRows] = await db.execute(`SELECT id FROM brands WHERE id = ? AND user_id = ?`, [brandId, req.user.id])
      if (bRows.length === 0) {
        for (const f of files) {
          if (f.path && existsSync(f.path)) unlinkSync(f.path)
        }
        return res.status(404).json({ error: 'Workspace / Brand tidak ditemukan' })
      }
    }

    for (const file of files) {
      const assetId = uuidv4()
      const processed = await processUploadedAsset({
        assetId,
        filePath: file.path,
        originalName: file.originalname,
        mimeType: file.mimetype,
      })

      await db.execute(
        `INSERT INTO assets
          (id, user_id, brand_id, type, original_name, mime_type, file_size, file_path, thumbnail_path, extracted_text, extracted_pages_json, duration_sec, metadata_json)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [
          assetId,
          req.user.id,
          brandId,
          processed.type,
          file.originalname,
          file.mimetype || null,
          file.size || 0,
          file.path,
          processed.thumbnailPath,
          processed.extractedText,
          JSON.stringify(processed.extractedPages || []),
          processed.durationSec,
          JSON.stringify(processed.metadata || {}),
        ]
      )

      const [rows] = await db.execute(
        `SELECT a.*, b.name AS brand_name FROM assets a LEFT JOIN brands b ON b.id = a.brand_id WHERE a.id = ?`,
        [assetId]
      )
      if (rows.length > 0) {
        createdAssets.push(rows[0])
      }
    }

    res.status(201).json({ assets: createdAssets.map((r) => formatAssetRow(r)) })
  } catch (err) {
    for (const f of files) {
      const stillTracked = createdAssets.some((a) => a.file_path === f.path)
      if (!stillTracked && f.path && existsSync(f.path)) {
        try { unlinkSync(f.path) } catch {}
      }
    }
    res.status(500).json({ error: 'Gagal memproses unggahan aset: ' + err.message })
  }
})

// ============================================================
// PEXELS STOCK MEDIA HD (STATIC ROUTES BEFORE /:assetId)
// ============================================================

router.get('/stock/config', async (req, res) => {
  try {
    res.json(await getPexelsStatus(req.user.id))
  } catch (err) {
    res.status(500).json({ error: 'Gagal membaca status API Key Pexels: ' + err.message })
  }
})

router.put('/stock/config', async (req, res) => {
  try {
    const apiKey = req.body?.apiKey
    if (!apiKey || !String(apiKey).trim()) {
      return res.status(400).json({ error: 'API Key Pexels wajib diisi' })
    }
    const status = await savePexelsKey(apiKey, req.user.id)
    res.json({ success: true, ...status })
  } catch (err) {
    res.status(500).json({ error: 'Gagal menyimpan API Key Pexels: ' + err.message })
  }
})

router.delete('/stock/config', async (req, res) => {
  try {
    const status = await clearPexelsKey(req.user.id)
    res.json({ success: true, ...status })
  } catch (err) {
    res.status(500).json({ error: 'Gagal menghapus API Key Pexels: ' + err.message })
  }
})

router.get('/stock/search', async (req, res) => {
  try {
    const apiKey = await getDecryptedPexelsKey(req.headers['x-pexels-api-key'] || '', req.user.id)
    if (!apiKey) {
      return res.status(400).json({
        error: 'API Key Pexels belum dikonfigurasi. Ambil key gratis di pexels.com/api lalu simpan di pengaturan Stock Media.',
        configured: false,
      })
    }

    const { q = '', type = 'video', orientation = 'portrait', perPage = 8 } = req.query
    const items = await searchPexelsMedia({
      query: q,
      type: type === 'photo' ? 'photo' : 'video',
      orientation,
      perPage,
      apiKey,
    })

    res.json({ items, configured: true })
  } catch (err) {
    const status = err.response?.status === 401 || err.response?.status === 403 ? 400 : 500
    res.status(status).json({ error: err.message || 'Gagal mencari media di Pexels' })
  }
})

router.post('/stock/import', async (req, res) => {
  try {
    const { downloadUrl, type = 'photo', title = 'pexels-stock', brandId = null } = req.body || {}
    if (!downloadUrl) {
      return res.status(400).json({ error: 'downloadUrl wajib diisi' })
    }

    const db = getDb()
    const cleanBrandId = (brandId || '').trim() || null
    if (cleanBrandId) {
      const [bRows] = await db.execute(`SELECT id FROM brands WHERE id = ? AND user_id = ?`, [cleanBrandId, req.user.id])
      if (bRows.length === 0) {
        return res.status(404).json({ error: 'Workspace tidak ditemukan' })
      }
    }

    const row = await importStockMediaToAsset({
      downloadUrl,
      type: type === 'video' ? 'video' : 'photo',
      title,
      brandId: cleanBrandId,
      userId: req.user.id,
    })

    const [joined] = await db.execute(
      `SELECT a.*, b.name AS brand_name FROM assets a LEFT JOIN brands b ON b.id = a.brand_id WHERE a.id = ?`,
      [row.id]
    )
    res.status(201).json({ asset: formatAssetRow(joined[0] || row) })
  } catch (err) {
    res.status(500).json({ error: 'Gagal mengimpor stock media: ' + err.message })
  }
})

// ============================================================
// SINGLE ASSET DETAIL, FILE SERVING & DELETE
// ============================================================

router.get('/:assetId', async (req, res) => {
  try {
    const db = getDb()
    const [rows] = await db.execute(
      `SELECT a.*, b.name AS brand_name FROM assets a LEFT JOIN brands b ON b.id = a.brand_id WHERE a.id = ? AND a.user_id = ?`,
      [req.params.assetId, req.user.id]
    )
    if (rows.length === 0) {
      return res.status(404).json({ error: 'Aset tidak ditemukan' })
    }
    res.json({ asset: formatAssetRow(rows[0], { includeFullText: true }) })
  } catch (err) {
    res.status(500).json({ error: 'Gagal mengambil detail aset: ' + err.message })
  }
})

router.get('/:assetId/file', async (req, res) => {
  try {
    const db = getDb()
    const [rows] = await db.execute(`SELECT file_path FROM assets WHERE id = ? AND user_id = ?`, [req.params.assetId, req.user.id])
    if (rows.length === 0 || !rows[0].file_path) {
      return res.status(404).json({ error: 'File aset tidak ditemukan' })
    }
    const target = resolve(rows[0].file_path)
    if (!target.startsWith(ASSETS_UPLOAD_ROOT) || !existsSync(target)) {
      return res.status(404).json({ error: 'File fisik aset tidak ditemukan' })
    }
    res.sendFile(target)
  } catch (err) {
    res.status(500).json({ error: err.message })
  }
})

router.get('/:assetId/thumbnail', async (req, res) => {
  try {
    const db = getDb()
    const [rows] = await db.execute(`SELECT thumbnail_path FROM assets WHERE id = ? AND user_id = ?`, [req.params.assetId, req.user.id])
    if (rows.length === 0 || !rows[0].thumbnail_path) {
      return res.status(404).json({ error: 'Thumbnail aset tidak ditemukan' })
    }
    const target = resolve(rows[0].thumbnail_path)
    if (!target.startsWith(ASSETS_UPLOAD_ROOT) || !existsSync(target)) {
      return res.status(404).json({ error: 'File thumbnail tidak ditemukan' })
    }
    res.sendFile(target)
  } catch (err) {
    res.status(500).json({ error: err.message })
  }
})

router.get('/:assetId/pages/:pageIndex', async (req, res) => {
  try {
    const idx = parseInt(req.params.pageIndex, 10)
    if (!Number.isInteger(idx) || idx < 0) {
      return res.status(400).json({ error: 'Index halaman tidak valid' })
    }

    const db = getDb()
    const [rows] = await db.execute(`SELECT extracted_pages_json FROM assets WHERE id = ? AND user_id = ?`, [req.params.assetId, req.user.id])
    if (rows.length === 0) {
      return res.status(404).json({ error: 'Aset tidak ditemukan' })
    }

    const pages = parseJsonSafe(rows[0].extracted_pages_json, [])
    const imgPath = pages[idx]?.imagePath
    if (!imgPath) {
      return res.status(404).json({ error: 'Gambar halaman PDF tidak ditemukan' })
    }

    const target = resolve(imgPath)
    if (!target.startsWith(ASSETS_UPLOAD_ROOT) || !existsSync(target)) {
      return res.status(404).json({ error: 'File halaman PDF tidak ditemukan di disk' })
    }
    res.sendFile(target)
  } catch (err) {
    res.status(500).json({ error: err.message })
  }
})

router.delete('/:assetId', async (req, res) => {
  try {
    const db = getDb()
    const [rows] = await db.execute(`SELECT * FROM assets WHERE id = ? AND user_id = ?`, [req.params.assetId, req.user.id])
    if (rows.length === 0) {
      return res.status(404).json({ error: 'Aset tidak ditemukan' })
    }

    cleanupAssetFiles(rows[0])
    await db.execute(`DELETE FROM assets WHERE id = ?`, [req.params.assetId])
    res.json({ success: true, message: 'Aset beserta file fisiknya berhasil dihapus' })
  } catch (err) {
    res.status(500).json({ error: 'Gagal menghapus aset: ' + err.message })
  }
})

export default router
