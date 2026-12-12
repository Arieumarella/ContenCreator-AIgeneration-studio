import axios from 'axios'
import { downloadFileFromUrl, pollUntil } from './utils.js'

const FAL_QUEUE_BASE = 'https://queue.fal.run'

/**
 * Adapter for Fal.ai Queue API supporting ByteDance Seedance 2.5, Kling, Veo 3, Hailuo, Wan, and MAGI-2 endpoints.
 */
export const falAdapter = {
  provider: 'fal',
  renderMode: 'scene_based',

  async generateClip({
    modelId = 'bytedance/seedance-2.5/text-to-video',
    prompt,
    motionPrompt,
    imageUrl,
    referenceAssets = [],
    aspectRatio = '9:16',
    duration = 5,
    generateAudio = true,
    apiKey,
    outputPath,
  }) {
    if (!apiKey) throw new Error('API Key Fal.ai belum dikonfigurasi')
    const combinedPrompt = motionPrompt ? `${prompt}. Camera & motion: ${motionPrompt}` : prompt

    const inputPayload = {
      prompt: combinedPrompt,
      aspect_ratio: aspectRatio,
      duration: String(duration),
      generate_audio: Boolean(generateAudio),
    }
    if (imageUrl) {
      inputPayload.image_url = imageUrl
    }
    if (Array.isArray(referenceAssets) && referenceAssets.length > 0) {
      inputPayload.reference_images = referenceAssets.slice(0, 10)
    }

    const submitRes = await axios.post(`${FAL_QUEUE_BASE}/${modelId}`, inputPayload, {
      headers: {
        Authorization: `Key ${apiKey}`,
        'Content-Type': 'application/json',
      },
      timeout: 30000,
    })

    const statusUrl = submitRes.data?.status_url
    const responseUrl = submitRes.data?.response_url
    if (!statusUrl || !responseUrl) {
      const directUrl = submitRes.data?.video?.url || submitRes.data?.data?.video?.url
      if (directUrl) {
        await downloadFileFromUrl(directUrl, outputPath)
        return { videoPath: outputPath, duration, provider: 'fal', modelId }
      }
      throw new Error('Respon antrean Fal.ai tidak mengembalikan status_url')
    }

    await pollUntil(async () => {
      const st = await axios.get(statusUrl, {
        headers: { Authorization: `Key ${apiKey}` },
        timeout: 15000,
      })
      if (st.data?.status === 'COMPLETED') return { done: true }
      if (st.data?.status === 'FAILED') {
        throw new Error(st.data?.error || 'Fal.ai gagal merender klip video')
      }
      return { done: false }
    }, { label: `Fal.ai (${modelId})` })

    const resultRes = await axios.get(responseUrl, {
      headers: { Authorization: `Key ${apiKey}` },
      timeout: 30000,
    })

    const videoUrl = resultRes.data?.video?.url || resultRes.data?.data?.video?.url
    if (!videoUrl) {
      throw new Error('Hasil Fal.ai tidak berisi URL video')
    }

    await downloadFileFromUrl(videoUrl, outputPath)
    return { videoPath: outputPath, duration, provider: 'fal', modelId }
  },

  async generateVideo(params = {}) {
    const res = await this.generateClip(params)
    return {
      videoPath: res.videoPath,
      duration: res.duration,
      metadata: {
        provider: 'fal',
        modelId: res.modelId,
      },
    }
  },

  async testConnection({ apiKey }) {
    if (!apiKey || !apiKey.trim()) {
      return { valid: false, message: 'API Key Fal.ai wajib diisi' }
    }
    try {
      const res = await axios.get('https://api.fal.ai/v1/models?limit=1', {
        headers: { Authorization: `Key ${apiKey.trim()}` },
        timeout: 10000,
        validateStatus: () => true,
      })
      if (res.status === 200) {
        return { valid: true, message: 'Koneksi Fal.ai berhasil' }
      }
      if (res.status === 401 || res.status === 403) {
        return { valid: false, message: 'API Key Fal.ai tidak valid atau tidak memiliki izin' }
      }
      return { valid: false, message: `Fal.ai merespons status HTTP ${res.status}` }
    } catch (err) {
      return { valid: false, message: `Gagal menghubungi Fal.ai: ${err.message}` }
    }
  },
}
