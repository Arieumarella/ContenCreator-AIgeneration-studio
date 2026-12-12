import axios from 'axios'
import { downloadFileFromUrl, pollUntil } from './utils.js'

const HEYGEN_BASE = 'https://api.heygen.com/v2'
const CREATIFY_BASE = 'https://api.creatify.ai/api'

function aspectToHeygenDimensions(aspectRatio) {
  if (aspectRatio === '16:9') return { width: 1280, height: 720 }
  if (aspectRatio === '1:1') return { width: 720, height: 720 }
  return { width: 720, height: 1280 }
}

/**
 * HeyGen Turnkey Full-Video AI Avatar Adapter.
 */
export const heygenAdapter = {
  provider: 'heygen',
  renderMode: 'turnkey_full_video',

  async generateFullVideo({
    script,
    aspectRatio = '9:16',
    avatarId = 'Daisy-inskirt-20220818',
    voiceId = '1bd001e7e50f421d891986aad5158bc8',
    extraConfig = {},
    apiKey,
    outputPath,
  }) {
    if (!apiKey) throw new Error('API Key HeyGen belum dikonfigurasi')
    const dimension = aspectToHeygenDimensions(aspectRatio)
    const effectiveAvatar = (extraConfig?.avatarId || '').trim() || avatarId
    const effectiveVoice = (extraConfig?.voiceId || '').trim() || voiceId

    const createRes = await axios.post(
      `${HEYGEN_BASE}/video/generate`,
      {
        video_inputs: [
          {
            character: { type: 'avatar', avatar_id: effectiveAvatar, avatar_style: 'normal' },
            voice: { type: 'text', input_text: script, voice_id: effectiveVoice },
          },
        ],
        dimension,
      },
      {
        headers: {
          'X-Api-Key': apiKey,
          'Content-Type': 'application/json',
        },
        timeout: 30000,
      }
    )

    const videoId = createRes.data?.data?.video_id
    if (!videoId) throw new Error('HeyGen tidak mengembalikan video_id')

    const statusData = await pollUntil(async () => {
      const res = await axios.get(`https://api.heygen.com/v1/video_status.get?video_id=${videoId}`, {
        headers: { 'X-Api-Key': apiKey },
        timeout: 15000,
      })
      const st = res.data?.data?.status
      if (st === 'completed') return { done: true, result: res.data.data }
      if (st === 'failed') throw new Error(res.data?.data?.error || 'HeyGen gagal merender video')
      return { done: false }
    }, { intervalMs: 5000, maxAttempts: 120, label: 'HeyGen' })

    if (!statusData?.video_url) {
      throw new Error('Video selesai namun video_url HeyGen kosong')
    }

    await downloadFileFromUrl(statusData.video_url, outputPath)
    return { videoPath: outputPath, duration: statusData.duration || null, provider: 'heygen' }
  },

  async generateVideo(params = {}) {
    const res = await this.generateFullVideo(params)
    return {
      videoPath: res.videoPath,
      duration: res.duration ?? null,
      metadata: {
        provider: 'heygen',
        modelId: params.modelId || 'heygen-avatar-v2',
      },
    }
  },

  async testConnection({ apiKey }) {
    if (!apiKey || !apiKey.trim()) {
      return { valid: false, message: 'API Key HeyGen wajib diisi' }
    }
    try {
      const res = await axios.get(`${HEYGEN_BASE}/avatars`, {
        headers: { 'X-Api-Key': apiKey.trim() },
        timeout: 10000,
        validateStatus: () => true,
      })
      if (res.status === 200) {
        return { valid: true, message: 'Koneksi HeyGen API berhasil' }
      }
      if (res.status === 401 || res.status === 403) {
        return { valid: false, message: 'API Key HeyGen tidak valid' }
      }
      return { valid: false, message: `HeyGen merespons HTTP ${res.status}` }
    } catch (err) {
      return { valid: false, message: `Gagal menghubungi HeyGen: ${err.message}` }
    }
  },
}

/**
 * Creatify Turnkey AI UGC Product Video Ads Adapter.
 */
export const creatifyAdapter = {
  provider: 'creatify',
  renderMode: 'turnkey_full_video',

  async generateFullVideo({
    productUrl,
    productName,
    script,
    aspectRatio = '9:16',
    apiKey,
    extraConfig = {},
    outputPath,
  }) {
    if (!apiKey) throw new Error('API Key Creatify belum dikonfigurasi')
    const apiId = extraConfig?.apiId || ''
    const headers = {
      'X-API-KEY': apiKey,
      ...(apiId ? { 'X-API-ID': apiId } : {}),
      'Content-Type': 'application/json',
    }

    const createRes = await axios.post(
      `${CREATIFY_BASE}/link_to_videos/`,
      {
        ...(productUrl ? { url: productUrl } : {}),
        name: productName || 'Cliper Product Ad',
        override_script: script,
        aspect_ratio: aspectRatio === '16:9' ? '16x9' : aspectRatio === '1:1' ? '1x1' : '9x16',
      },
      { headers, timeout: 30000 }
    )

    const jobId = createRes.data?.id
    if (!jobId) throw new Error('Creatify tidak mengembalikan job id')

    const finalData = await pollUntil(async () => {
      const res = await axios.get(`${CREATIFY_BASE}/link_to_videos/${jobId}/`, {
        headers,
        timeout: 15000,
      })
      const st = res.data?.status
      if (st === 'done') return { done: true, result: res.data }
      if (st === 'error' || st === 'failed') {
        throw new Error(res.data?.failed_reason || 'Creatify gagal merender iklan')
      }
      return { done: false }
    }, { intervalMs: 5000, maxAttempts: 120, label: 'Creatify' })

    const videoUrl = finalData?.video_output
    if (!videoUrl) throw new Error('Video output Creatify tidak tersedia')

    await downloadFileFromUrl(videoUrl, outputPath)
    return { videoPath: outputPath, duration: finalData.duration || null, provider: 'creatify' }
  },

  async generateVideo(params = {}) {
    const res = await this.generateFullVideo(params)
    return {
      videoPath: res.videoPath,
      duration: res.duration ?? null,
      metadata: {
        provider: 'creatify',
        modelId: params.modelId || 'creatify-link-to-video',
      },
    }
  },

  async testConnection({ apiKey, extraConfig = {} }) {
    if (!apiKey || !apiKey.trim()) {
      return { valid: false, message: 'API Key Creatify wajib diisi' }
    }
    const apiId = extraConfig?.apiId || ''
    try {
      const res = await axios.get(`${CREATIFY_BASE}/avatars/`, {
        headers: {
          'X-API-KEY': apiKey.trim(),
          ...(apiId ? { 'X-API-ID': apiId } : {}),
        },
        timeout: 10000,
        validateStatus: () => true,
      })
      if (res.status === 200) {
        return { valid: true, message: 'Koneksi Creatify API berhasil' }
      }
      if (res.status === 401 || res.status === 403) {
        return { valid: false, message: 'API Key / API ID Creatify tidak valid' }
      }
      return { valid: false, message: `Creatify merespons HTTP ${res.status}` }
    } catch (err) {
      return { valid: false, message: `Gagal menghubungi Creatify: ${err.message}` }
    }
  },
}
