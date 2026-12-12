import { Router } from 'express'
import { existsSync, unlinkSync, readdirSync } from 'fs'
import { join, dirname } from 'path'
import { fileURLToPath } from 'url'
import { getDb } from '../db/index.js'

const router = Router()
const __dirname = dirname(fileURLToPath(import.meta.url))

router.param('jobId', async (req, res, next, jobId) => {
  try {
    const [rows] = await getDb().execute(`SELECT id FROM jobs WHERE id = ? AND user_id = ?`, [jobId, req.user.id])
    if (rows.length === 0) return res.status(404).json({ error: 'Job tidak ditemukan' })
    next()
  } catch (err) {
    res.status(500).json({ error: 'Gagal memeriksa job: ' + err.message })
  }
})

const STEP_ORDER = ['pending', 'downloading', 'extracting', 'transcribing', 'analyzing', 'generating_script', 'draft_storyboard', 'generating_images', 'rendering', 'complete']

router.get('/', async (req, res) => {
  const db = getDb()
  const { brandId } = req.query
  try {
    let sql = `
      SELECT j.id, j.type, j.source_url, j.original_filename, j.status, j.brand_id, j.product_id,
             j.style_id, j.engine_provider, j.engine_model, j.duration_preset, j.studio_title,
             b.name AS brand_name, b.brand_type, j.created_at
      FROM jobs j
      LEFT JOIN brands b ON b.id = j.brand_id
      WHERE j.user_id = ?
    `
    const params = [req.user.id]
    if (brandId && brandId !== 'all') {
      sql += ` AND j.brand_id = ?`
      params.push(brandId)
    }
    sql += ` ORDER BY j.created_at DESC`

    const [rows] = await db.execute(sql, params)
    res.json({ jobs: rows })
  } catch (err) {
    res.status(500).json({ error: 'Gagal mengambil daftar pekerjaan: ' + err.message })
  }
})

router.delete('/:jobId', async (req, res) => {
  const { jobId } = req.params
  const db = getDb()

  try {
    // 1. Dapatkan informasi job
    const [jobRows] = await db.execute(
      `SELECT type, source_url FROM jobs WHERE id = ?`,
      [jobId]
    )

    if (jobRows.length === 0) {
      return res.status(404).json({ error: 'Job tidak ditemukan' })
    }

    const { type, source_url } = jobRows[0]

    // 2. Dapatkan semua klip untuk dihapus berkas fisiknya
    const [clipRows] = await db.execute(
      `SELECT video_path, thumbnail_path, subtitle_path FROM clips WHERE job_id = ?`,
      [jobId]
    )

    for (const clip of clipRows) {
      for (const p of [clip.video_path, clip.thumbnail_path, clip.subtitle_path]) {
        if (p && existsSync(p)) {
          try { unlinkSync(p) } catch {}
        }
      }
    }

    // 3. Hapus berkas video mentah (raw video)
    const rawDir = join(__dirname, '..', '..', 'uploads', 'raw_videos')
    if (existsSync(rawDir)) {
      try {
        const files = readdirSync(rawDir)
        for (const file of files) {
          if (
            file.startsWith(jobId) ||
            file.startsWith(`studio-${jobId}`) ||
            file.startsWith(`essay-${jobId}`) ||
            (type === 'upload' && file === source_url)
          ) {
            const rawPath = join(rawDir, file)
            if (existsSync(rawPath)) {
              unlinkSync(rawPath)
            }
          }
        }
      } catch (err) {
        console.error('Gagal menghapus raw video:', err)
      }
    }

    // 4. Hapus job dari database (secara cascade akan menghapus data clips)
    await db.execute(`DELETE FROM jobs WHERE id = ?`, [jobId])

    res.json({ success: true, message: 'Job dan semua file terkait berhasil dihapus' })
  } catch (err) {
    res.status(500).json({ error: 'Gagal menghapus job: ' + err.message })
  }
})


router.get('/:jobId/status', async (req, res) => {
  const { jobId } = req.params
  const db = getDb()

  const [rows] = await db.execute(
    `SELECT status, error_message FROM jobs WHERE id = ?`,
    [jobId]
  )

  if (rows.length === 0) {
    return res.status(404).json({ error: 'Job tidak ditemukan' })
  }

  const { status, error_message } = rows[0]

  res.json({
    status,
    step: STEP_ORDER.includes(status) ? status : null,
    error: error_message || null,
  })
})

router.get('/:jobId/result', async (req, res) => {
  const { jobId } = req.params
  const db = getDb()

  const [jobRows] = await db.execute(
    `SELECT status FROM jobs WHERE id = ?`,
    [jobId]
  )

  if (jobRows.length === 0) {
    return res.status(404).json({ error: 'Job tidak ditemukan' })
  }

  if (jobRows[0].status !== 'complete') {
    return res.status(400).json({ error: `Job masih dalam proses (${jobRows[0].status})` })
  }

  const [clipRows] = await db.execute(
    `SELECT id, clip_index, start_time, end_time, headline, score, reason, video_path, thumbnail_path, youtube_title, youtube_description, tiktok_caption, recommended_cover_time, cta_text
     FROM clips WHERE job_id = ? ORDER BY clip_index`,
    [jobId]
  )

  const clips = clipRows.map((row) => ({
    id: row.id,
    clipId: row.id,
    start: row.start_time,
    end: row.end_time,
    headline: row.headline,
    score: row.score ? parseFloat(row.score) : null,
    reason: row.reason || null,
    videoUrl: row.video_path && existsSync(row.video_path)
      ? `/api/jobs/${jobId}/download/${row.clip_index}`
      : null,
    thumbnailUrl: row.thumbnail_path && existsSync(row.thumbnail_path)
      ? `/api/jobs/${jobId}/thumbnail/${row.clip_index}`
      : null,
    youtubeTitle: row.youtube_title || null,
    youtubeDescription: row.youtube_description || null,
    tiktokCaption: row.tiktok_caption || null,
    recommendedCoverTime: row.recommended_cover_time || null,
    ctaText: row.cta_text || null,
  }))

  res.json({ clips })
})

router.get('/:jobId/download/:clipIndex', async (req, res) => {
  const { jobId, clipIndex } = req.params
  const db = getDb()

  const [rows] = await db.execute(
    `SELECT video_path FROM clips WHERE job_id = ? AND clip_index = ?`,
    [jobId, parseInt(clipIndex)]
  )

  if (rows.length === 0) {
    return res.status(404).json({ error: 'Klip tidak ditemukan' })
  }

  const videoPath = rows[0].video_path
  if (!videoPath || !existsSync(videoPath)) {
    return res.status(404).json({ error: 'File video tidak ditemukan' })
  }

  res.sendFile(videoPath, { headers: { 'Content-Type': 'video/mp4' } })
})

router.get('/:jobId/thumbnail/:clipIndex', async (req, res) => {
  const { jobId, clipIndex } = req.params
  const db = getDb()

  const [rows] = await db.execute(
    `SELECT thumbnail_path FROM clips WHERE job_id = ? AND clip_index = ?`,
    [jobId, parseInt(clipIndex)]
  )

  if (rows.length === 0) {
    return res.status(404).json({ error: 'Thumbnail tidak ditemukan' })
  }

  const thumbPath = rows[0].thumbnail_path
  if (!thumbPath || !existsSync(thumbPath)) {
    return res.status(404).json({ error: 'File thumbnail tidak ditemukan' })
  }

  res.sendFile(thumbPath)
})

export default router
