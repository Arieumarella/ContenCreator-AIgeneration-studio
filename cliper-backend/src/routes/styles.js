import { Router } from 'express'
import { v4 as uuidv4 } from 'uuid'
import { existsSync, unlinkSync } from 'fs'
import { resolve } from 'path'
import { getDb } from '../db/index.js'
import { STYLE_PREVIEWS_DIR, uploadStylePreview } from '../middleware/upload.js'
import { generateStylePreview } from '../services/style_seeder.js'
import { findEngineMeta } from '../services/engines/registry.js'

const router = Router()

const VALID_CATEGORIES = ['affiliate', 'shorts', 'youtube_long', 'explainer', 'listicle', 'ugc', 'carousel']
const VALID_ASPECTS = ['9:16', '16:9', '1:1']
const VALID_RENDER_MODES = ['scene_based', 'turnkey_full_video']

function maybeUploadPreview(req, res, next) {
  if (req.is('multipart/form-data')) {
    uploadStylePreview.single('previewVideo')(req, res, (err) => {
      if (err) {
        const msg = err.code === 'LIMIT_FILE_SIZE' ? 'Ukuran video preview maksimal 30 MB' : err.message
        return res.status(400).json({ error: msg })
      }
      next()
    })
  } else {
    next()
  }
}

function safeUnlink(filePath) {
  if (!filePath) return
  try {
    const resolved = resolve(filePath)
    if (resolved.startsWith(STYLE_PREVIEWS_DIR) && existsSync(resolved)) {
      unlinkSync(resolved)
    }
  } catch {}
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

function slugifyId(name) {
  const base = String(name || 'custom-style')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 42) || 'custom-style'
  return `${base}-${uuidv4().slice(0, 6)}`
}

function formatStyle(row) {
  const hasVideo = Boolean(row.preview_video_path && existsSync(row.preview_video_path))
  const hasThumb = Boolean(row.preview_thumbnail_path && existsSync(row.preview_thumbnail_path))

  return {
    id: row.id,
    name: row.name,
    category: row.category,
    description: row.description || '',
    aspectRatio: row.aspect_ratio,
    durationPreset: row.duration_preset,
    renderMode: row.render_mode,
    defaultEngine: row.default_engine,
    defaultModel: row.default_model || '',
    supportedEngines: parseJsonSafe(row.supported_engines_json, ['local_ffmpeg']),
    scriptPromptTemplate: row.script_prompt_template || '',
    visualPromptStyle: row.visual_prompt_style || '',
    engineConfig: parseJsonSafe(row.engine_config_json, {}),
    previewVideoUrl: hasVideo ? `/api/styles/${row.id}/preview` : null,
    previewThumbnailUrl: hasThumb ? `/api/styles/${row.id}/thumbnail` : null,
    isSystem: Boolean(row.is_system),
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  }
}

router.get('/', async (req, res) => {
  try {
    const { category, aspectRatio, engine } = req.query
    const db = getDb()
    const conditions = ['(is_system = 1 OR user_id = ?)']
    const params = [req.user.id]

    if (category && VALID_CATEGORIES.includes(category)) {
      conditions.push('category = ?')
      params.push(category)
    }
    if (aspectRatio && VALID_ASPECTS.includes(aspectRatio)) {
      conditions.push('aspect_ratio = ?')
      params.push(aspectRatio)
    }

    let sql = `SELECT * FROM video_styles`
    if (conditions.length > 0) {
      sql += ` WHERE ${conditions.join(' AND ')}`
    }
    sql += ` ORDER BY is_system DESC, created_at ASC`

    const [rows] = await db.execute(sql, params)
    let styles = rows.map(formatStyle)

    if (engine) {
      styles = styles.filter(
        (s) => s.defaultEngine === engine || (Array.isArray(s.supportedEngines) && s.supportedEngines.includes(engine))
      )
    }

    res.json({ styles })
  } catch (err) {
    res.status(500).json({ error: 'Gagal mengambil daftar style: ' + err.message })
  }
})

router.get('/:styleId', async (req, res) => {
  try {
    const db = getDb()
    const [rows] = await db.execute(`SELECT * FROM video_styles WHERE id = ? AND (is_system = 1 OR user_id = ?)`, [req.params.styleId, req.user.id])
    if (rows.length === 0) {
      return res.status(404).json({ error: 'Style tidak ditemukan' })
    }
    res.json({ style: formatStyle(rows[0]) })
  } catch (err) {
    res.status(500).json({ error: 'Gagal mengambil detail style: ' + err.message })
  }
})

router.post('/', maybeUploadPreview, async (req, res) => {
  try {
    const name = (req.body.name || '').trim()
    if (!name) {
      if (req.file) safeUnlink(req.file.path)
      return res.status(400).json({ error: 'Nama style wajib diisi' })
    }

    const category = VALID_CATEGORIES.includes(req.body.category) ? req.body.category : 'shorts'
    const description = (req.body.description || '').trim() || null
    const rawAspect = req.body.aspectRatio || req.body.aspect_ratio
    const aspectRatio = VALID_ASPECTS.includes(rawAspect) ? rawAspect : '9:16'
    const durationPreset = (req.body.durationPreset || req.body.duration_preset || '30-60s').trim()
    const rawMode = req.body.renderMode || req.body.render_mode
    const renderMode = VALID_RENDER_MODES.includes(rawMode) ? rawMode : 'scene_based'
    const rawEngine = (req.body.defaultEngine || req.body.default_engine || 'local_ffmpeg').trim()
    const defaultEngine = findEngineMeta(rawEngine) ? rawEngine : 'local_ffmpeg'
    const defaultModel = (req.body.defaultModel || req.body.default_model || '').trim() || null

    const rawSupported = parseJsonSafe(req.body.supportedEngines ?? req.body.supported_engines_json, [defaultEngine, 'local_ffmpeg'])
    const supportedEngines = Array.from(new Set(Array.isArray(rawSupported) && rawSupported.length > 0 ? rawSupported : [defaultEngine]))

    const scriptPromptTemplate = (req.body.scriptPromptTemplate || req.body.script_prompt_template || '').trim() || null
    const visualPromptStyle = (req.body.visualPromptStyle || req.body.visual_prompt_style || '').trim() || null
    const engineConfig = parseJsonSafe(req.body.engineConfig ?? req.body.engine_config_json, {})

    const id = slugifyId(name)
    const uploadedPreviewPath = req.file ? req.file.path : null

    const db = getDb()
    await db.execute(
      `INSERT INTO video_styles
        (id, user_id, name, category, description, aspect_ratio, duration_preset, render_mode, default_engine, default_model, supported_engines_json, script_prompt_template, visual_prompt_style, engine_config_json, preview_video_path, is_system)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0)`,
      [
        id,
        req.user.id,
        name,
        category,
        description,
        aspectRatio,
        durationPreset,
        renderMode,
        defaultEngine,
        defaultModel,
        JSON.stringify(supportedEngines),
        scriptPromptTemplate,
        visualPromptStyle,
        JSON.stringify(engineConfig),
        uploadedPreviewPath,
      ]
    )

    const [createdRows] = await db.execute(`SELECT * FROM video_styles WHERE id = ?`, [id])
    const createdRow = createdRows[0]

    // Auto-generate animated preview video + thumbnail if user did not upload a custom preview file
    if (!uploadedPreviewPath) {
      try {
        await generateStylePreview(createdRow)
      } catch (genErr) {
        console.warn(`[Styles] Auto-preview untuk ${id} gagal:`, genErr.message)
      }
    }

    const [finalRows] = await db.execute(`SELECT * FROM video_styles WHERE id = ?`, [id])
    res.status(201).json({ style: formatStyle(finalRows[0]) })
  } catch (err) {
    if (req.file) safeUnlink(req.file.path)
    res.status(500).json({ error: 'Gagal membuat style: ' + err.message })
  }
})

router.put('/:styleId', maybeUploadPreview, async (req, res) => {
  try {
    const { styleId } = req.params
    const db = getDb()
    const [existingRows] = await db.execute(`SELECT * FROM video_styles WHERE id = ? AND is_system = 0 AND user_id = ?`, [styleId, req.user.id])
    if (existingRows.length === 0) {
      if (req.file) safeUnlink(req.file.path)
      return res.status(404).json({ error: 'Style tidak ditemukan' })
    }

    const current = existingRows[0]
    const name = req.body.name !== undefined ? req.body.name.trim() : current.name
    if (!name) {
      if (req.file) safeUnlink(req.file.path)
      return res.status(400).json({ error: 'Nama style tidak boleh kosong' })
    }

    const category = req.body.category !== undefined && VALID_CATEGORIES.includes(req.body.category)
      ? req.body.category
      : current.category
    const description = req.body.description !== undefined ? (req.body.description.trim() || null) : current.description
    const rawAspect = req.body.aspectRatio ?? req.body.aspect_ratio
    const aspectRatio = rawAspect !== undefined && VALID_ASPECTS.includes(rawAspect) ? rawAspect : current.aspect_ratio
    const rawDuration = req.body.durationPreset ?? req.body.duration_preset
    const durationPreset = rawDuration !== undefined ? (rawDuration.trim() || current.duration_preset) : current.duration_preset
    const rawMode = req.body.renderMode ?? req.body.render_mode
    const renderMode = rawMode !== undefined && VALID_RENDER_MODES.includes(rawMode) ? rawMode : current.render_mode
    const rawEngine = req.body.defaultEngine ?? req.body.default_engine
    const defaultEngine = rawEngine !== undefined && findEngineMeta(rawEngine) ? rawEngine : current.default_engine
    const rawModel = req.body.defaultModel ?? req.body.default_model
    const defaultModel = rawModel !== undefined ? (rawModel.trim() || null) : current.default_model

    const rawSupported = req.body.supportedEngines ?? req.body.supported_engines_json
    const supportedEngines = rawSupported !== undefined
      ? parseJsonSafe(rawSupported, [defaultEngine])
      : parseJsonSafe(current.supported_engines_json, [defaultEngine])

    const rawScriptTpl = req.body.scriptPromptTemplate ?? req.body.script_prompt_template
    const scriptPromptTemplate = rawScriptTpl !== undefined ? (rawScriptTpl.trim() || null) : current.script_prompt_template
    const rawVisualStyle = req.body.visualPromptStyle ?? req.body.visual_prompt_style
    const visualPromptStyle = rawVisualStyle !== undefined ? (rawVisualStyle.trim() || null) : current.visual_prompt_style
    const rawEngineCfg = req.body.engineConfig ?? req.body.engine_config_json
    const engineConfig = rawEngineCfg !== undefined
      ? parseJsonSafe(rawEngineCfg, {})
      : parseJsonSafe(current.engine_config_json, {})

    let previewVideoPath = current.preview_video_path
    if (req.file) {
      if (current.preview_video_path) safeUnlink(current.preview_video_path)
      previewVideoPath = req.file.path
    }

    await db.execute(
      `UPDATE video_styles
       SET name = ?, category = ?, description = ?, aspect_ratio = ?, duration_preset = ?, render_mode = ?,
           default_engine = ?, default_model = ?, supported_engines_json = ?, script_prompt_template = ?,
           visual_prompt_style = ?, engine_config_json = ?, preview_video_path = ?, updated_at = NOW()
       WHERE id = ? AND user_id = ?`,
      [
        name,
        category,
        description,
        aspectRatio,
        durationPreset,
        renderMode,
        defaultEngine,
        defaultModel,
        JSON.stringify(Array.isArray(supportedEngines) ? supportedEngines : [defaultEngine]),
        scriptPromptTemplate,
        visualPromptStyle,
        JSON.stringify(engineConfig),
        previewVideoPath,
        styleId,
        req.user.id,
      ]
    )

    const [updatedRows] = await db.execute(`SELECT * FROM video_styles WHERE id = ?`, [styleId])
    res.json({ style: formatStyle(updatedRows[0]) })
  } catch (err) {
    if (req.file) safeUnlink(req.file.path)
    res.status(500).json({ error: 'Gagal memperbarui style: ' + err.message })
  }
})

router.delete('/:styleId', async (req, res) => {
  try {
    const { styleId } = req.params
    const db = getDb()
    const [rows] = await db.execute(`SELECT * FROM video_styles WHERE id = ? AND is_system = 0 AND user_id = ?`, [styleId, req.user.id])
    if (rows.length === 0) {
      return res.status(404).json({ error: 'Style tidak ditemukan' })
    }
    if (rows[0].is_system) {
      return res.status(400).json({ error: 'Style bawaan sistem tidak dapat dihapus' })
    }

    safeUnlink(rows[0].preview_video_path)
    safeUnlink(rows[0].preview_thumbnail_path)

    await db.execute(`DELETE FROM video_styles WHERE id = ?`, [styleId])
    res.json({ success: true, message: 'Style kustom berhasil dihapus' })
  } catch (err) {
    res.status(500).json({ error: 'Gagal menghapus style: ' + err.message })
  }
})

router.post('/:styleId/regenerate-preview', async (req, res) => {
  try {
    const { styleId } = req.params
    const db = getDb()
    const [rows] = await db.execute(`SELECT * FROM video_styles WHERE id = ? AND is_system = 0 AND user_id = ?`, [styleId, req.user.id])
    if (rows.length === 0) {
      return res.status(404).json({ error: 'Style tidak ditemukan' })
    }

    await generateStylePreview(rows[0])
    const [updated] = await db.execute(`SELECT * FROM video_styles WHERE id = ?`, [styleId])
    res.json({ style: formatStyle(updated[0]) })
  } catch (err) {
    res.status(500).json({ error: 'Gagal membuat ulang preview video: ' + err.message })
  }
})

router.get('/:styleId/preview', async (req, res) => {
  try {
    const db = getDb()
    const [rows] = await db.execute(`SELECT preview_video_path FROM video_styles WHERE id = ? AND (is_system = 1 OR user_id = ?)`, [req.params.styleId, req.user.id])
    if (rows.length === 0 || !rows[0].preview_video_path) {
      return res.status(404).json({ error: 'Preview video tidak ditemukan' })
    }
    const resolved = resolve(rows[0].preview_video_path)
    if (!resolved.startsWith(STYLE_PREVIEWS_DIR) || !existsSync(resolved)) {
      return res.status(404).json({ error: 'File video preview belum tersedia' })
    }
    res.sendFile(resolved, { headers: { 'Content-Type': 'video/mp4' } })
  } catch (err) {
    res.status(500).json({ error: err.message })
  }
})

router.get('/:styleId/thumbnail', async (req, res) => {
  try {
    const db = getDb()
    const [rows] = await db.execute(`SELECT preview_thumbnail_path FROM video_styles WHERE id = ? AND (is_system = 1 OR user_id = ?)`, [req.params.styleId, req.user.id])
    if (rows.length === 0 || !rows[0].preview_thumbnail_path) {
      return res.status(404).json({ error: 'Thumbnail preview tidak ditemukan' })
    }
    const resolved = resolve(rows[0].preview_thumbnail_path)
    if (!resolved.startsWith(STYLE_PREVIEWS_DIR) || !existsSync(resolved)) {
      return res.status(404).json({ error: 'File thumbnail preview belum tersedia' })
    }
    res.sendFile(resolved)
  } catch (err) {
    res.status(500).json({ error: err.message })
  }
})

export default router
