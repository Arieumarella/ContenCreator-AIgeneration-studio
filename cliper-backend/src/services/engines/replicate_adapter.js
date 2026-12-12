import axios from 'axios'
import { downloadFileFromUrl, pollUntil } from './utils.js'

const REPLICATE_API_BASE = 'https://api.replicate.com/v1'

/**
 * Adapter for Replicate Predictions API supporting Seedance 2.5, MAGI-2, Wan 2.2, MiniMax, and custom model slugs.
 */
export const replicateAdapter = {
  provider: 'replicate',
  renderMode: 'scene_based',

  async generateClip({
    modelId = 'bytedance/seedance-2.5',
    prompt,
    motionPrompt,
    imageUrl,
    aspectRatio = '9:16',
    duration = 5,
    apiKey,
    outputPath,
  }) {
    if (!apiKey) throw new Error('API Token Replicate belum dikonfigurasi')
    const combinedPrompt = motionPrompt ? `${prompt}. Motion: ${motionPrompt}` : prompt
    const input = {
      prompt: combinedPrompt,
      aspect_ratio: aspectRatio,
      duration,
    }
    if (imageUrl) {
      input.image = imageUrl
    }

    const createRes = await axios.post(
      `${REPLICATE_API_BASE}/models/${modelId}/predictions`,
      { input },
      {
        headers: {
          Authorization: `Bearer ${apiKey}`,
          'Content-Type': 'application/json',
        },
        timeout: 30000,
      }
    )

    const pollUrl = createRes.data?.urls?.get
    if (!pollUrl) {
      throw new Error('Replicate tidak mengembalikan URL polling prediksi')
    }

    const finalPred = await pollUntil(async () => {
      const res = await axios.get(pollUrl, {
        headers: { Authorization: `Bearer ${apiKey}` },
        timeout: 15000,
      })
      if (res.data?.status === 'succeeded') {
        return { done: true, result: res.data }
      }
      if (res.data?.status === 'failed' || res.data?.status === 'canceled') {
        throw new Error(res.data?.error || `Prediksi Replicate ${res.data?.status}`)
      }
      return { done: false }
    }, { label: `Replicate (${modelId})` })

    const output = finalPred.output
    const videoUrl = Array.isArray(output) ? output[0] : (typeof output === 'string' ? output : output?.video || output?.url)
    if (!videoUrl) {
      throw new Error('Hasil Replicate tidak berisi URL video')
    }

    await downloadFileFromUrl(videoUrl, outputPath)
    return { videoPath: outputPath, duration, provider: 'replicate', modelId }
  },

  async generateVideo(params = {}) {
    const res = await this.generateClip(params)
    return {
      videoPath: res.videoPath,
      duration: res.duration,
      metadata: {
        provider: 'replicate',
        modelId: res.modelId,
      },
    }
  },

  async testConnection({ apiKey }) {
    if (!apiKey || !apiKey.trim()) {
      return { valid: false, message: 'API Token Replicate wajib diisi' }
    }
    try {
      const res = await axios.get(`${REPLICATE_API_BASE}/account`, {
        headers: { Authorization: `Bearer ${apiKey.trim()}` },
        timeout: 10000,
        validateStatus: () => true,
      })
      if (res.status === 200) {
        const username = res.data?.username ? ` (${res.data.username})` : ''
        return { valid: true, message: `Koneksi Replicate berhasil${username}` }
      }
      if (res.status === 401 || res.status === 403) {
        return { valid: false, message: 'API Token Replicate tidak valid' }
      }
      return { valid: false, message: `Replicate merespons status HTTP ${res.status}` }
    } catch (err) {
      return { valid: false, message: `Gagal menghubungi Replicate: ${err.message}` }
    }
  },
}
