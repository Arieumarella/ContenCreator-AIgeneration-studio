import axios from 'axios'
import { downloadFileFromUrl, pollUntil } from './utils.js'

const DEFAULT_GATEWAY_URL = 'https://api.evolink.ai/v1'

function normalizeBaseUrl(baseUrl) {
  const clean = (baseUrl || DEFAULT_GATEWAY_URL).trim().replace(/\/+$/, '')
  return clean || DEFAULT_GATEWAY_URL
}

function extractVideoUrl(data) {
  return (
    data?.video_url ||
    data?.url ||
    data?.data?.video_url ||
    data?.data?.url ||
    data?.data?.[0]?.url ||
    data?.output?.video_url ||
    data?.output?.url ||
    null
  )
}

/**
 * Configurable Unified REST Video Gateway Adapter (EvoLink / Sand.ai / Kie.ai / BytePlus / Custom).
 * Primarily powers MAGI-2 (480B, 30s native audio & omni-reference) and Seedance 2.5.
 */
export const gatewayAdapter = {
  provider: 'gateway',
  renderMode: 'scene_based',

  async generateClip({
    modelId = 'magi-2',
    prompt,
    motionPrompt,
    imageUrl,
    referenceAssets = [],
    aspectRatio = '9:16',
    duration = 5,
    generateAudio = true,
    apiKey,
    baseUrl,
    outputPath,
  }) {
    if (!apiKey) throw new Error('API Key Unified Gateway belum dikonfigurasi')
    const root = normalizeBaseUrl(baseUrl)
    const combinedPrompt = motionPrompt ? `${prompt}. Camera/motion: ${motionPrompt}` : prompt

    const payload = {
      model: modelId,
      prompt: combinedPrompt,
      aspect_ratio: aspectRatio,
      duration,
      generate_audio: Boolean(generateAudio),
    }
    if (imageUrl) payload.image_url = imageUrl
    if (Array.isArray(referenceAssets) && referenceAssets.length > 0) {
      payload.reference_assets = referenceAssets.slice(0, 20)
    }

    const submitRes = await axios.post(`${root}/videos/generations`, payload, {
      headers: {
        Authorization: `Bearer ${apiKey}`,
        'Content-Type': 'application/json',
      },
      timeout: 30000,
    })

    const immediateUrl = extractVideoUrl(submitRes.data)
    if (immediateUrl) {
      await downloadFileFromUrl(immediateUrl, outputPath)
      return { videoPath: outputPath, duration, provider: 'gateway', modelId }
    }

    const taskId = submitRes.data?.id || submitRes.data?.task_id || submitRes.data?.data?.id
    if (!taskId) {
      throw new Error('Gateway tidak mengembalikan task_id atau URL video')
    }

    const resultData = await pollUntil(async () => {
      const res = await axios.get(`${root}/videos/generations/${taskId}`, {
        headers: { Authorization: `Bearer ${apiKey}` },
        timeout: 15000,
      })
      const status = (res.data?.status || res.data?.data?.status || '').toLowerCase()
      if (['completed', 'succeeded', 'success'].includes(status)) {
        return { done: true, result: res.data }
      }
      if (['failed', 'error', 'canceled'].includes(status)) {
        throw new Error(res.data?.error?.message || res.data?.message || 'Gateway gagal membuat video')
      }
      return { done: false }
    }, { label: `Gateway (${modelId})` })

    const videoUrl = extractVideoUrl(resultData)
    if (!videoUrl) {
      throw new Error('Task selesai tetapi URL video tidak ditemukan pada respon gateway')
    }

    await downloadFileFromUrl(videoUrl, outputPath)
    return { videoPath: outputPath, duration, provider: 'gateway', modelId }
  },

  async generateVideo(params = {}) {
    const res = await this.generateClip(params)
    return {
      videoPath: res.videoPath,
      duration: res.duration,
      metadata: {
        provider: 'gateway',
        modelId: res.modelId,
      },
    }
  },

  async testConnection({ apiKey, baseUrl }) {
    if (!apiKey || !apiKey.trim()) {
      return { valid: false, message: 'API Key Gateway wajib diisi' }
    }
    const root = normalizeBaseUrl(baseUrl)
    try {
      const res = await axios.get(`${root}/models`, {
        headers: { Authorization: `Bearer ${apiKey.trim()}` },
        timeout: 10000,
        validateStatus: () => true,
      })
      if (res.status === 200) {
        return { valid: true, message: `Terhubung ke Gateway (${root})` }
      }
      if (res.status === 401 || res.status === 403) {
        return { valid: false, message: 'API Key Gateway ditolak (401/403)' }
      }
      return { valid: false, message: `Gateway merespons HTTP ${res.status} di ${root}/models` }
    } catch (err) {
      return { valid: false, message: `Gagal menghubungi Gateway (${root}): ${err.message}` }
    }
  },
}
