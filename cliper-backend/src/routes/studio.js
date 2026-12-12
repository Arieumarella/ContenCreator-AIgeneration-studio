import { Router } from 'express'
import { v4 as uuidv4 } from 'uuid'
import { existsSync } from 'fs'
import { getDb } from '../db/index.js'
import { formatAssetRow } from './assets.js'
import {
  loadStudioContext,
  loadAssetsByIds,
  generateStudioStoryboard,
  executeStudioRender,
  validateStudioEngineConfigs,
  updateStudioJobStatus,
} from '../services/studio_pipeline.js'
import { validateVoiceProfileReady } from '../services/voice_cloning.js'

const router = Router()

router.param('jobId', async (req, res, next, jobId) => {
  try {
    const [rows] = await getDb().execute(`SELECT id FROM jobs WHERE id = ? AND user_id = ?`, [jobId, req.user.id])
    if (rows.length === 0) return res.status(404).json({ error: 'Proyek Studio tidak ditemukan' })
    next()
  } catch (err) {
    res.status(500).json({ error: 'Gagal memeriksa proyek: ' + err.message })
  }
})

const VALID_ASPECTS = ['9:16', '16:9', '1:1']
const VALID_DURATIONS = ['15-30s', '30-60s', '1-3m', '5-15m']
const VALID_SUBTITLE_STYLES = ['tiktok-yellow', 'neon-green', 'cyberpunk', 'classic-white', 'hot-pink', 'hormozi-box']
const VALID_TTS_ENGINES = ['edge', 'openai', 'google', 'voice_clone']
const VALID_TTS_GENDERS = ['male', 'female']
const VALID_RENDER_MODES = ['scene_based', 'turnkey_full_video']

const copywritingCache = new Map()

function parseJsonSafe(val, fallback) {
  if (val === null || val === undefined || val === '') return fallback
  if (typeof val === 'object') return val
  try {
    return JSON.parse(val)
  } catch {
    return fallback
  }
}

function formatStudioScene(row) {
  return {
    id: row.id,
    jobId: row.job_id,
    sceneIndex: row.scene_index,
    headlineOverlay: row.headline_overlay || '',
    narrationText: row.narration_text || '',
    mediaType: row.media_type,
    visualSource: row.visual_source,
    visualPrompt: row.visual_prompt || '',
    motionPrompt: row.motion_prompt || 'zoom_in',
    productAssetId: row.product_asset_id || null,
    workspaceAssetId: row.workspace_asset_id || null,
    assetPageIndex: row.asset_page_index !== null && row.asset_page_index !== undefined ? Number(row.asset_page_index) : null,
    trimStartSec: row.trim_start_sec !== null && row.trim_start_sec !== undefined ? parseFloat(row.trim_start_sec) : 0,
    engineProvider: row.engine_provider || 'local_ffmpeg',
    engineModel: row.engine_model || '',
    durationSec: row.duration_sec !== null ? parseFloat(row.duration_sec) : 5,
    status: row.status,
  }
}

function extractKeys(req) {
  return {
    openaiKey: req.headers['x-openai-api-key'] || '',
    deepseekKey: req.headers['x-deepseek-api-key'] || '',
    groqKey: req.headers['x-groq-api-key'] || '',
    googleTtsKey: req.headers['x-google-tts-api-key'] || '',
  }
}

function validateTtsKeys(ttsEngine, keys) {
  if (ttsEngine === 'openai' && !keys.openaiKey) {
    return 'API Key OpenAI wajib diisi untuk menggunakan OpenAI Voice Over'
  }
  if (ttsEngine === 'google' && !keys.googleTtsKey) {
    return 'API Key Google TTS wajib diisi untuk menggunakan Google Voice Over'
  }
  return null
}

router.post('/storyboard', async (req, res) => {
  const keys = extractKeys(req)
  const prompt = (req.body.prompt || '').trim()
  const brandId = req.body.brandId || null
  const productId = req.body.productId || null
  const styleId = req.body.styleId || null
  const manualScenes = Array.isArray(req.body.manualScenes) && req.body.manualScenes.length > 0
    ? req.body.manualScenes
    : null
  const autoRender = Boolean(req.body.autoRender)
  const rawAssetIds = Array.isArray(req.body.attachedAssetIds) ? req.body.attachedAssetIds : []
  const manualWsIds = (manualScenes || []).map((s) => s.workspaceAssetId || s.workspace_asset_id).filter(Boolean)
  const attachedAssetIds = Array.from(
    new Set([...rawAssetIds, ...manualWsIds].map((x) => String(x || '').trim()).filter(Boolean))
  )

  if (!prompt) {
    return res.status(400).json({ error: 'Topik / Brief video wajib diisi' })
  }
  if (!manualScenes && !keys.deepseekKey) {
    return res.status(400).json({ error: 'API Key DeepSeek wajib diisi untuk membuat storyboard otomatis' })
  }

  const db = getDb()
  const jobId = uuidv4()

  try {
    // Load optional references to resolve defaults
    let style = null
    if (styleId) {
      const [sRows] = await db.execute(`SELECT * FROM video_styles WHERE id = ? AND (is_system = 1 OR user_id = ?)`, [styleId, req.user.id])
      if (sRows.length > 0) {
        style = {
          ...sRows[0],
          engineConfig: parseJsonSafe(sRows[0].engine_config_json, {}),
        }
      }
    }

    let brand = null
    if (brandId) {
      const [bRows] = await db.execute(`SELECT * FROM brands WHERE id = ? AND user_id = ?`, [brandId, req.user.id])
      if (bRows.length > 0) brand = bRows[0]
    }

    let product = null
    if (productId) {
      const [pRows] = await db.execute(
        `SELECT p.* FROM brand_products p JOIN brands b ON b.id = p.brand_id WHERE p.id = ? AND b.user_id = ?`,
        [productId, req.user.id]
      )
      if (pRows.length > 0) {
        const raw = pRows[0]
        const assets = parseJsonSafe(raw.assets_json, [])
        product = { ...raw, assets: Array.isArray(assets) ? assets : [] }
      }
    }

    const aspectRatio = VALID_ASPECTS.includes(req.body.aspectRatio)
      ? req.body.aspectRatio
      : (style?.aspect_ratio || '9:16')
    const durationPreset = VALID_DURATIONS.includes(req.body.durationPreset)
      ? req.body.durationPreset
      : (VALID_DURATIONS.includes(style?.duration_preset) ? style.duration_preset : '30-60s')
    const engineProvider = (req.body.engineProvider || style?.default_engine || 'local_ffmpeg').trim()
    const engineModel = (req.body.engineModel ?? style?.default_model ?? '') || null
    const renderMode = VALID_RENDER_MODES.includes(req.body.renderMode)
      ? req.body.renderMode
      : (style?.render_mode || 'scene_based')
    const subtitleStyle = VALID_SUBTITLE_STYLES.includes(req.body.subtitleStyle)
      ? req.body.subtitleStyle
      : (style?.engineConfig?.subtitleStyle || brand?.default_subtitle_style || 'tiktok-yellow')
    const ttsEngine = VALID_TTS_ENGINES.includes(req.body.ttsEngine) ? req.body.ttsEngine : 'edge'
    const ttsGender = VALID_TTS_GENDERS.includes(req.body.ttsGender) ? req.body.ttsGender : 'male'
    const voiceProfileId = req.body.voiceProfileId || null
    const useSubtitle = req.body.useSubtitle === undefined ? true : Boolean(req.body.useSubtitle)
    const useNativeAudio = req.body.useNativeAudio !== undefined
      ? Boolean(req.body.useNativeAudio)
      : Boolean(style?.engineConfig?.useNativeAudio)

    const ttsErr = validateTtsKeys(ttsEngine, keys)
    if (ttsErr) {
      return res.status(400).json({ error: ttsErr })
    }
    if (ttsEngine === 'voice_clone') {
      const vCheck = await validateVoiceProfileReady(voiceProfileId, req.user.id)
      if (!vCheck.ok) {
        return res.status(400).json({ error: vCheck.error })
      }
    }

    const attachedAssets = await loadAssetsByIds(attachedAssetIds, req.user.id)

    await db.execute(
      `INSERT INTO jobs
        (id, user_id, type, source_url, aspect_ratio, use_subtitle, subtitle_style, user_prompt, tts_engine, tts_gender, voice_profile_id,
         brand_id, product_id, style_id, engine_provider, engine_model, render_mode, duration_preset, use_native_audio, attached_asset_ids_json, status)
       VALUES (?, ?, 'studio', ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'generating_script')`,
      [
        jobId,
        req.user.id,
        prompt,
        aspectRatio,
        useSubtitle ? 1 : 0,
        subtitleStyle,
        prompt,
        ttsEngine,
        ttsGender,
        voiceProfileId,
        brandId,
        productId,
        styleId,
        engineProvider,
        engineModel,
        renderMode,
        durationPreset,
        useNativeAudio ? 1 : 0,
        attachedAssetIds.length > 0 ? JSON.stringify(attachedAssetIds) : null,
      ]
    )

    let storyboard
    try {
      storyboard = await generateStudioStoryboard({
        prompt,
        brand,
        product,
        style,
        attachedAssets,
        durationPreset,
        engineProvider,
        engineModel,
        renderMode,
        deepseekKey: keys.deepseekKey,
        manualScenes,
      })
    } catch (sbErr) {
      await updateStudioJobStatus(jobId, 'failed', sbErr.message)
      return res.status(500).json({ error: sbErr.message, jobId })
    }

    for (let i = 0; i < storyboard.scenes.length; i++) {
      const sc = storyboard.scenes[i]
      await db.execute(
        `INSERT INTO studio_scenes
          (id, job_id, scene_index, headline_overlay, narration_text, media_type, visual_source,
           visual_prompt, motion_prompt, product_asset_id, workspace_asset_id, asset_page_index, trim_start_sec, engine_provider, engine_model, duration_sec, status)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'draft')`,
        [
          uuidv4(),
          jobId,
          i,
          sc.headline_overlay,
          sc.narration_text,
          sc.media_type,
          sc.visual_source,
          sc.visual_prompt,
          sc.motion_prompt,
          sc.product_asset_id,
          sc.workspace_asset_id || null,
          sc.asset_page_index ?? null,
          sc.trim_start_sec ?? 0,
          sc.engine_provider,
          sc.engine_model,
          sc.duration_sec,
        ]
      )
    }

    await db.execute(
      `UPDATE jobs SET studio_title = ?, status = 'draft_storyboard', updated_at = NOW() WHERE id = ?`,
      [storyboard.title, jobId]
    )

    const copywriting = {
      youtube_title: storyboard.youtube_title,
      youtube_description: storyboard.youtube_description,
      tiktok_caption: storyboard.tiktok_caption,
      cta_text: storyboard.cta_text,
    }
    copywritingCache.set(jobId, copywriting)

    const [sceneRows] = await db.execute(
      `SELECT * FROM studio_scenes WHERE job_id = ? ORDER BY scene_index ASC`,
      [jobId]
    )

    if (autoRender) {
      const [jobRows] = await db.execute(`SELECT * FROM jobs WHERE id = ?`, [jobId])
      try {
        await validateStudioEngineConfigs(jobRows[0], sceneRows)
      } catch (cfgErr) {
        await updateStudioJobStatus(jobId, 'draft_storyboard')
        return res.status(400).json({ error: cfgErr.message, jobId, status: 'draft_storyboard' })
      }

      executeStudioRender(jobId, keys, copywriting).catch((err) => {
        console.error(`[Studio] Auto-render gagal untuk ${jobId}:`, err.message)
      })

      return res.status(201).json({
        jobId,
        status: 'generating_images',
        title: storyboard.title,
        scenes: sceneRows.map(formatStudioScene),
      })
    }

    res.status(201).json({
      jobId,
      status: 'draft_storyboard',
      title: storyboard.title,
      scenes: sceneRows.map(formatStudioScene),
    })
  } catch (err) {
    console.error('[Studio] Error membuat storyboard:', err)
    res.status(500).json({ error: 'Gagal membuat storyboard: ' + err.message })
  }
})

router.get('/:jobId', async (req, res) => {
  try {
    const ctx = await loadStudioContext(req.params.jobId)
    if (!ctx) {
      return res.status(404).json({ error: 'Proyek Studio tidak ditemukan' })
    }

    const { job, brand, product, style, scenes, attachedAssets = [] } = ctx

    const db = getDb()
    let workspaceAssetRows = []
    if (job.brand_id) {
      const [wsRows] = await db.execute(
        `SELECT a.*, b.name AS brand_name
         FROM assets a
         LEFT JOIN brands b ON b.id = a.brand_id
         WHERE a.brand_id = ? AND a.type IN ('image','video','pdf')
         ORDER BY a.created_at DESC`,
        [job.brand_id]
      )
      workspaceAssetRows = wsRows
    }
    const mergedAssetsMap = new Map()
    for (const a of [...attachedAssets, ...workspaceAssetRows]) {
      if (a && !mergedAssetsMap.has(a.id)) mergedAssetsMap.set(a.id, a)
    }
    const workspaceAssets = Array.from(mergedAssetsMap.values())
      .filter((a) => ['image', 'video', 'pdf'].includes(a.type))
      .map((a) => formatAssetRow(a))

    const safeBrand = brand
      ? {
          id: brand.id,
          name: brand.name,
          brandType: brand.brand_type,
          niche: brand.niche || '',
          toneOfVoice: brand.tone_of_voice || '',
          logoUrl: brand.logo_path && existsSync(brand.logo_path) ? `/api/brands/${brand.id}/logo` : null,
          defaultCta: brand.default_cta || '',
        }
      : null

    const safeProduct = product
      ? {
          id: product.id,
          name: product.name,
          price: product.price !== null ? parseFloat(product.price) : null,
          promoPrice: product.promo_price !== null ? parseFloat(product.promo_price) : null,
          marketplace: product.marketplace,
          assets: (product.assets || []).map((a) => ({
            id: a.id,
            originalName: a.originalName,
            type: a.type,
            url: `/api/brands/${product.brand_id}/products/${product.id}/assets/${a.id}`,
          })),
        }
      : null

    const safeStyle = style
      ? {
          id: style.id,
          name: style.name,
          category: style.category,
          aspectRatio: style.aspect_ratio,
          renderMode: style.render_mode,
          defaultEngine: style.default_engine,
          defaultModel: style.default_model || '',
          supportedEngines: style.supportedEngines,
          engineConfig: style.engineConfig,
        }
      : null

    res.json({
      job: {
        id: job.id,
        type: job.type,
        status: job.status,
        errorMessage: job.error_message || null,
        prompt: job.source_url,
        studioTitle: job.studio_title || job.source_url,
        aspectRatio: job.aspect_ratio,
        durationPreset: job.duration_preset,
        subtitleStyle: job.subtitle_style,
        ttsEngine: job.tts_engine,
        ttsGender: job.tts_gender,
        voiceProfileId: job.voice_profile_id || null,
        useSubtitle: Boolean(job.use_subtitle),
        useNativeAudio: Boolean(job.use_native_audio),
        engineProvider: job.engine_provider || 'local_ffmpeg',
        engineModel: job.engine_model || '',
        renderMode: job.render_mode || 'scene_based',
        brandId: job.brand_id,
        productId: job.product_id,
        styleId: job.style_id,
        attachedAssetIds: attachedAssets.map((a) => a.id),
      },
      brand: safeBrand,
      product: safeProduct,
      style: safeStyle,
      attachedAssets: attachedAssets.map((a) => formatAssetRow(a)),
      workspaceAssets,
      scenes: scenes.map(formatStudioScene),
    })
  } catch (err) {
    res.status(500).json({ error: 'Gagal memuat data Studio: ' + err.message })
  }
})

router.put('/:jobId/scenes', async (req, res) => {
  try {
    const { jobId } = req.params
    const db = getDb()
    const [jobRows] = await db.execute(`SELECT * FROM jobs WHERE id = ?`, [jobId])
    if (jobRows.length === 0) {
      return res.status(404).json({ error: 'Proyek Studio tidak ditemukan' })
    }

    const job = jobRows[0]
    if (!['draft_storyboard', 'failed'].includes(job.status)) {
      return res.status(400).json({ error: `Storyboard hanya bisa diedit saat status draft_storyboard/failed (saat ini: ${job.status})` })
    }

    const incomingScenes = req.body.scenes
    if (!Array.isArray(incomingScenes) || incomingScenes.length === 0) {
      return res.status(400).json({ error: 'Minimal harus ada 1 scene di storyboard' })
    }

    const studioTitle = req.body.studioTitle !== undefined ? String(req.body.studioTitle).trim() : job.studio_title
    const engineProvider = req.body.engineProvider !== undefined ? String(req.body.engineProvider).trim() : job.engine_provider
    const engineModel = req.body.engineModel !== undefined ? (String(req.body.engineModel || '').trim() || null) : job.engine_model
    const renderMode = req.body.renderMode !== undefined && VALID_RENDER_MODES.includes(req.body.renderMode)
      ? req.body.renderMode
      : job.render_mode
    const useNativeAudio = req.body.useNativeAudio !== undefined ? (req.body.useNativeAudio ? 1 : 0) : job.use_native_audio
    const subtitleStyle = req.body.subtitleStyle !== undefined && VALID_SUBTITLE_STYLES.includes(req.body.subtitleStyle)
      ? req.body.subtitleStyle
      : job.subtitle_style
    const aspectRatio = req.body.aspectRatio !== undefined && VALID_ASPECTS.includes(req.body.aspectRatio)
      ? req.body.aspectRatio
      : job.aspect_ratio
    const ttsEngine = req.body.ttsEngine !== undefined && VALID_TTS_ENGINES.includes(req.body.ttsEngine)
      ? req.body.ttsEngine
      : job.tts_engine
    const ttsGender = req.body.ttsGender !== undefined && VALID_TTS_GENDERS.includes(req.body.ttsGender)
      ? req.body.ttsGender
      : job.tts_gender
    const voiceProfileId = req.body.voiceProfileId !== undefined
      ? (req.body.voiceProfileId || null)
      : job.voice_profile_id

    await db.execute(
      `UPDATE jobs
       SET studio_title = ?, engine_provider = ?, engine_model = ?, render_mode = ?,
           use_native_audio = ?, subtitle_style = ?, aspect_ratio = ?, tts_engine = ?, tts_gender = ?, voice_profile_id = ?,
           status = 'draft_storyboard', error_message = NULL, updated_at = NOW()
       WHERE id = ?`,
      [studioTitle, engineProvider, engineModel, renderMode, useNativeAudio, subtitleStyle, aspectRatio, ttsEngine, ttsGender, voiceProfileId, jobId]
    )

    await db.execute(`DELETE FROM studio_scenes WHERE job_id = ?`, [jobId])

    const referencedWsIds = incomingScenes.map((sc) => sc.workspaceAssetId || sc.workspace_asset_id).filter(Boolean)
    const referencedWsAssets = await loadAssetsByIds(referencedWsIds, req.user.id)
    const wsAssetTypeMap = new Map(referencedWsAssets.map((a) => [a.id, a.type]))

    for (let i = 0; i < incomingScenes.length; i++) {
      const sc = incomingScenes[i]
      const narration = (sc.narrationText ?? sc.narration_text ?? '').trim()
      if (!narration) {
        return res.status(400).json({ error: `Narasi pada Scene #${i + 1} tidak boleh kosong` })
      }
      const visualSource = ['ai_image', 'ai_video', 'product_asset', 'workspace_asset', 'stock_media', 'custom'].includes(sc.visualSource)
        ? sc.visualSource
        : 'ai_image'
      const workspaceAssetId = sc.workspaceAssetId || sc.workspace_asset_id || null
      const wsType = workspaceAssetId ? wsAssetTypeMap.get(workspaceAssetId) : null
      const mediaType = (
        sc.mediaType === 'video' ||
        visualSource === 'ai_video' ||
        (visualSource === 'workspace_asset' && wsType === 'video')
      ) ? 'video' : 'image'
      const rawPageIdx = sc.assetPageIndex ?? sc.asset_page_index
      const assetPageIndex = (rawPageIdx !== undefined && rawPageIdx !== null && rawPageIdx !== '')
        ? Math.max(0, parseInt(rawPageIdx, 10) || 0)
        : (wsType === 'pdf' ? 0 : null)
      const trimStartSec = Math.max(0, Number(sc.trimStartSec ?? sc.trim_start_sec) || 0)

      await db.execute(
        `INSERT INTO studio_scenes
          (id, job_id, scene_index, headline_overlay, narration_text, media_type, visual_source,
           visual_prompt, motion_prompt, product_asset_id, workspace_asset_id, asset_page_index, trim_start_sec, engine_provider, engine_model, duration_sec, status)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'draft')`,
        [
          uuidv4(),
          jobId,
          i,
          (sc.headlineOverlay ?? sc.headline_overlay ?? '').trim() || null,
          narration,
          mediaType,
          visualSource,
          (sc.visualPrompt ?? sc.visual_prompt ?? narration).trim(),
          (sc.motionPrompt ?? sc.motion_prompt ?? 'zoom_in').trim(),
          sc.productAssetId || null,
          workspaceAssetId,
          assetPageIndex,
          trimStartSec,
          sc.engineProvider || engineProvider || 'local_ffmpeg',
          (sc.engineModel ?? engineModel ?? '') || null,
          Math.max(2, Math.min(120, Number(sc.durationSec ?? sc.duration_sec) || 5)),
        ]
      )
    }

    const [updatedScenes] = await db.execute(
      `SELECT * FROM studio_scenes WHERE job_id = ? ORDER BY scene_index ASC`,
      [jobId]
    )

    res.json({ success: true, scenes: updatedScenes.map(formatStudioScene) })
  } catch (err) {
    res.status(500).json({ error: 'Gagal menyimpan perubahan storyboard: ' + err.message })
  }
})

router.post('/:jobId/render', async (req, res) => {
  try {
    const { jobId } = req.params
    const keys = extractKeys(req)
    const ctx = await loadStudioContext(jobId)
    if (!ctx) {
      return res.status(404).json({ error: 'Proyek Studio tidak ditemukan' })
    }

    const { job, scenes } = ctx
    if (!scenes || scenes.length === 0) {
      return res.status(400).json({ error: 'Storyboard tidak memiliki scene untuk dirender' })
    }
    if (['generating_images', 'rendering'].includes(job.status)) {
      return res.status(400).json({ error: 'Video Studio ini sedang dalam proses render' })
    }

    const ttsErr = validateTtsKeys(job.tts_engine, keys)
    if (ttsErr) {
      return res.status(400).json({ error: ttsErr })
    }

    try {
      await validateStudioEngineConfigs(job, scenes)
    } catch (cfgErr) {
      return res.status(400).json({ error: cfgErr.message })
    }

    const copywriting = copywritingCache.get(jobId) || {}
    executeStudioRender(jobId, keys, copywriting).catch((err) => {
      console.error(`[Studio] Render gagal untuk ${jobId}:`, err.message)
    })

    res.json({ success: true, jobId, status: 'generating_images' })
  } catch (err) {
    res.status(500).json({ error: 'Gagal memulai render Studio: ' + err.message })
  }
})

export default router
