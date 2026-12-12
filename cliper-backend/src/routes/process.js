import { Router } from 'express'
import { v4 as uuidv4 } from 'uuid'
import { getDb } from '../db/index.js'
import { uploadVideo } from '../middleware/upload.js'
import { processJob } from '../services/pipeline.js'
import { processEssayJob } from '../services/essay_pipeline.js'
import { validateVoiceProfileReady } from '../services/voice_cloning.js'
import { findOwnedBrand, findOwnedProduct } from '../services/access.js'

const router = Router()

router.post('/youtube', async (req, res) => {
  const { url } = req.body
  const aspectRatio = ['9:16', '16:9', '1:1'].includes(req.body.aspectRatio) ? req.body.aspectRatio : '9:16'
  const clipCount = parseInt(req.body.clipCount) || 5
  const useSubtitle = req.body.useSubtitle === undefined ? true : (req.body.useSubtitle === 'true' || req.body.useSubtitle === true)
  const useSceneCut = req.body.useSceneCut === undefined ? true : (req.body.useSceneCut === 'true' || req.body.useSceneCut === true)
  const deepseekModel = ['deepseek-v4-flash', 'deepseek-v4-pro'].includes(req.body.deepseekModel) ? req.body.deepseekModel : 'deepseek-v4-flash'
  const targetDuration = ['30-60s', '60-90s', '90-120s', '120-180s'].includes(req.body.targetDuration) ? req.body.targetDuration : '30-60s'
  const videoQuality = ['480p', '720p', '1080p'].includes(req.body.videoQuality) ? req.body.videoQuality : '720p'
  const subtitleStyle = ['tiktok-yellow', 'neon-green', 'cyberpunk', 'classic-white', 'hot-pink', 'hormozi-box'].includes(req.body.subtitleStyle) ? req.body.subtitleStyle : 'tiktok-yellow'
  const thumbnailStyle = ['glass-dark', 'split-tag', 'cyberpunk-neon', 'gradient-indigo', 'clean-overlay'].includes(req.body.thumbnailStyle) ? req.body.thumbnailStyle : 'glass-dark'
  const reframeMode = ['blur', 'face', 'blur+face'].includes(req.body.reframeMode) ? req.body.reframeMode : 'blur+face'
  const userPrompt = req.body.userPrompt || null
  const transcriptionEngine = ['openai', 'groq'].includes(req.body.transcriptionEngine) ? req.body.transcriptionEngine : 'openai'
  const useCoverIntro = req.body.useCoverIntro === 'true' || req.body.useCoverIntro === true
  const coverIntroDuration = Math.min(5, Math.max(3, parseInt(req.body.coverIntroDuration) || 3))
  const ttsEngine = ['edge', 'openai', 'google', 'voice_clone'].includes(req.body.ttsEngine) ? req.body.ttsEngine : 'edge'
  const ttsGender = ['male', 'female'].includes(req.body.ttsGender) ? req.body.ttsGender : 'male'
  const voiceProfileId = req.body.voiceProfileId || null
  const brandId = req.body.brandId || null
  const productId = req.body.productId || null

  const groqKey = req.headers['x-groq-api-key']
  const openaiKey = req.headers['x-openai-api-key']
  const transcriptionKey = transcriptionEngine === 'groq' ? (groqKey || openaiKey) : openaiKey
  const deepseekKey = req.headers['x-deepseek-api-key']
  const googleTtsKey = req.headers['x-google-tts-api-key']

  if (!url || typeof url !== 'string') {
    return res.status(400).json({ error: 'URL YouTube wajib diisi' })
  }

  if (!/youtube\.com|youtu\.be/i.test(url)) {
    return res.status(400).json({ error: 'URL tidak valid' })
  }

  if (!transcriptionKey || !deepseekKey) {
    const engineName = transcriptionEngine === 'groq' ? 'Groq' : 'OpenAI'
    return res.status(400).json({ error: `Kedua API Key (${engineName} & DeepSeek) wajib disertakan` })
  }

  if (useCoverIntro) {
    if (ttsEngine === 'openai' && !openaiKey) {
      return res.status(400).json({ error: 'API Key OpenAI wajib diisi untuk menggunakan OpenAI Voice Over' })
    }
    if (ttsEngine === 'google' && !googleTtsKey) {
      return res.status(400).json({ error: 'API Key Google TTS wajib diisi untuk menggunakan Google Voice Over' })
    }
    if (ttsEngine === 'voice_clone') {
      const vCheck = await validateVoiceProfileReady(voiceProfileId, req.user.id)
      if (!vCheck.ok) return res.status(400).json({ error: vCheck.error })
    }
  }

  if (brandId && !(await findOwnedBrand(req.user.id, brandId))) {
    return res.status(404).json({ error: 'Workspace / Brand tidak ditemukan' })
  }
  if (productId && !(await findOwnedProduct(req.user.id, productId))) {
    return res.status(404).json({ error: 'Produk tidak ditemukan' })
  }

  const jobId = uuidv4()
  const db = getDb()

  await db.execute(
    `INSERT INTO jobs (id, user_id, type, source_url, aspect_ratio, clip_count, use_subtitle, use_scene_cut, deepseek_model, target_duration, video_quality, subtitle_style, thumbnail_style, reframe_mode, user_prompt, transcription_engine, use_cover_intro, cover_intro_duration, tts_engine, tts_gender, voice_profile_id, brand_id, product_id, status) VALUES (?, ?, 'youtube', ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'pending')`,
    [jobId, req.user.id, url, aspectRatio, clipCount, useSubtitle ? 1 : 0, useSceneCut ? 1 : 0, deepseekModel, targetDuration, videoQuality, subtitleStyle, thumbnailStyle, reframeMode, userPrompt, transcriptionEngine, useCoverIntro ? 1 : 0, coverIntroDuration, ttsEngine, ttsGender, voiceProfileId, brandId, productId]
  )

  processJob(jobId, 'youtube', url, transcriptionKey, deepseekKey, googleTtsKey)

  res.json({ jobId })
})

router.post('/upload', (req, res) => {
  uploadVideo.single('video')(req, res, async (err) => {
    if (err) {
      const message = err.code === 'LIMIT_FILE_SIZE'
        ? 'Ukuran file melebihi batas maksimal 500 MB'
        : err.message
      return res.status(400).json({ error: message })
    }

    const transcriptionEngine = ['openai', 'groq'].includes(req.body.transcriptionEngine) ? req.body.transcriptionEngine : 'openai'
    const groqKey = req.headers['x-groq-api-key']
    const openaiKey = req.headers['x-openai-api-key']
    const transcriptionKey = transcriptionEngine === 'groq' ? (groqKey || openaiKey) : openaiKey
    const deepseekKey = req.headers['x-deepseek-api-key']
    const googleTtsKey = req.headers['x-google-tts-api-key']

    if (!transcriptionKey || !deepseekKey) {
      const engineName = transcriptionEngine === 'groq' ? 'Groq' : 'OpenAI'
      return res.status(400).json({ error: `Kedua API Key (${engineName} & DeepSeek) wajib disertakan` })
    }

    if (!req.file) {
      return res.status(400).json({ error: 'File video wajib diunggah' })
    }

    const aspectRatio = ['9:16', '16:9', '1:1'].includes(req.body.aspectRatio) ? req.body.aspectRatio : '9:16'
    const clipCount = parseInt(req.body.clipCount) || 5
    const useSubtitle = req.body.useSubtitle === undefined ? true : (req.body.useSubtitle === 'true' || req.body.useSubtitle === true)
    const useSceneCut = req.body.useSceneCut === undefined ? true : (req.body.useSceneCut === 'true' || req.body.useSceneCut === true)
    const deepseekModel = ['deepseek-v4-flash', 'deepseek-v4-pro'].includes(req.body.deepseekModel) ? req.body.deepseekModel : 'deepseek-v4-flash'
    const targetDuration = ['30-60s', '60-90s', '90-120s', '120-180s'].includes(req.body.targetDuration) ? req.body.targetDuration : '30-60s'
    const videoQuality = ['480p', '720p', '1080p'].includes(req.body.videoQuality) ? req.body.videoQuality : '720p'
    const subtitleStyle = ['tiktok-yellow', 'neon-green', 'cyberpunk', 'classic-white', 'hot-pink', 'hormozi-box'].includes(req.body.subtitleStyle) ? req.body.subtitleStyle : 'tiktok-yellow'
    const thumbnailStyle = ['glass-dark', 'split-tag', 'cyberpunk-neon', 'gradient-indigo', 'clean-overlay'].includes(req.body.thumbnailStyle) ? req.body.thumbnailStyle : 'glass-dark'
    const reframeMode = ['blur', 'face', 'blur+face'].includes(req.body.reframeMode) ? req.body.reframeMode : 'blur+face'
    const userPrompt = req.body.userPrompt || null
    const useCoverIntro = req.body.useCoverIntro === 'true' || req.body.useCoverIntro === true
    const coverIntroDuration = Math.min(5, Math.max(3, parseInt(req.body.coverIntroDuration) || 3))
    const ttsEngine = ['edge', 'openai', 'google', 'voice_clone'].includes(req.body.ttsEngine) ? req.body.ttsEngine : 'edge'
    const ttsGender = ['male', 'female'].includes(req.body.ttsGender) ? req.body.ttsGender : 'male'
    const voiceProfileId = req.body.voiceProfileId || null
    const brandId = req.body.brandId || null
    const productId = req.body.productId || null

    if (useCoverIntro) {
      if (ttsEngine === 'openai' && !openaiKey) {
        return res.status(400).json({ error: 'API Key OpenAI wajib diisi untuk menggunakan OpenAI Voice Over' })
      }
      if (ttsEngine === 'google' && !googleTtsKey) {
        return res.status(400).json({ error: 'API Key Google TTS wajib diisi untuk menggunakan Google Voice Over' })
      }
      if (ttsEngine === 'voice_clone') {
        const vCheck = await validateVoiceProfileReady(voiceProfileId, req.user.id)
        if (!vCheck.ok) return res.status(400).json({ error: vCheck.error })
      }
    }

    if (brandId && !(await findOwnedBrand(req.user.id, brandId))) {
      return res.status(404).json({ error: 'Workspace / Brand tidak ditemukan' })
    }
    if (productId && !(await findOwnedProduct(req.user.id, productId))) {
      return res.status(404).json({ error: 'Produk tidak ditemukan' })
    }

    const jobId = uuidv4()
    const db = getDb()

    await db.execute(
      `INSERT INTO jobs (id, user_id, type, source_url, original_filename, aspect_ratio, clip_count, use_subtitle, use_scene_cut, deepseek_model, target_duration, video_quality, subtitle_style, thumbnail_style, reframe_mode, user_prompt, transcription_engine, use_cover_intro, cover_intro_duration, tts_engine, tts_gender, voice_profile_id, brand_id, product_id, status) VALUES (?, ?, 'upload', ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'pending')`,
      [jobId, req.user.id, req.file.filename, req.file.originalname, aspectRatio, clipCount, useSubtitle ? 1 : 0, useSceneCut ? 1 : 0, deepseekModel, targetDuration, videoQuality, subtitleStyle, thumbnailStyle, reframeMode, userPrompt, transcriptionEngine, useCoverIntro ? 1 : 0, coverIntroDuration, ttsEngine, ttsGender, voiceProfileId, brandId, productId]
    )

    const videoPath = req.file.path

    processJob(jobId, 'upload', videoPath, transcriptionKey, deepseekKey, googleTtsKey)

    res.json({ jobId })
  })
})

router.post('/essay', async (req, res) => {
  const { prompt } = req.body
  const aspectRatio = ['9:16', '16:9', '1:1'].includes(req.body.aspectRatio) ? req.body.aspectRatio : '9:16'
  const subtitleStyle = ['tiktok-yellow', 'neon-green', 'cyberpunk', 'classic-white', 'hot-pink', 'hormozi-box'].includes(req.body.subtitleStyle) ? req.body.subtitleStyle : 'tiktok-yellow'
  const ttsEngine = ['edge', 'openai', 'google', 'voice_clone'].includes(req.body.ttsEngine) ? req.body.ttsEngine : 'edge'
  const ttsGender = ['male', 'female'].includes(req.body.ttsGender) ? req.body.ttsGender : 'male'
  const voiceProfileId = req.body.voiceProfileId || null
  const brandId = req.body.brandId || null
  const productId = req.body.productId || null

  const openaiKey = req.headers['x-openai-api-key']
  const deepseekKey = req.headers['x-deepseek-api-key']
  const googleTtsKey = req.headers['x-google-tts-api-key']

  if (!prompt || typeof prompt !== 'string' || !prompt.trim()) {
    return res.status(400).json({ error: 'Topik/Prompt esai wajib diisi' })
  }

  if (!openaiKey || !deepseekKey) {
    return res.status(400).json({ error: 'Kedua API Key (OpenAI & DeepSeek) wajib disertakan' })
  }

  if (ttsEngine === 'google' && !googleTtsKey) {
    return res.status(400).json({ error: 'API Key Google TTS wajib diisi untuk menggunakan Google Voice Over' })
  }
  if (ttsEngine === 'voice_clone') {
    const vCheck = await validateVoiceProfileReady(voiceProfileId, req.user.id)
    if (!vCheck.ok) return res.status(400).json({ error: vCheck.error })
  }

  if (brandId && !(await findOwnedBrand(req.user.id, brandId))) {
    return res.status(404).json({ error: 'Workspace / Brand tidak ditemukan' })
  }
  if (productId && !(await findOwnedProduct(req.user.id, productId))) {
    return res.status(404).json({ error: 'Produk tidak ditemukan' })
  }

  const jobId = uuidv4()
  const db = getDb()

  try {
    await db.execute(
      `INSERT INTO jobs (id, user_id, type, source_url, aspect_ratio, use_subtitle, subtitle_style, user_prompt, tts_engine, tts_gender, voice_profile_id, brand_id, product_id, status)
       VALUES (?, ?, 'essay', ?, ?, 1, ?, ?, ?, ?, ?, ?, ?, 'pending')`,
      [jobId, req.user.id, prompt, aspectRatio, subtitleStyle, prompt, ttsEngine, ttsGender, voiceProfileId, brandId, productId]
    )

    processEssayJob(jobId, prompt, { aspectRatio, subtitleStyle, ttsEngine, ttsGender, voiceProfileId }, { openaiKey, deepseekKey, googleTtsKey })

    res.json({ jobId })
  } catch (err) {
    res.status(500).json({ error: 'Gagal membuat pekerjaan esai video: ' + err.message })
  }
})

export default router
