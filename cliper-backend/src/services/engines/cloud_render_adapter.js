import axios from 'axios'
import { downloadFileFromUrl, pollUntil } from './utils.js'

const CREATOMATE_DEFAULT_BASE = 'https://api.creatomate.com/v1'
const SHOTSTACK_DEFAULT_STAGE = 'https://api.shotstack.io/edit/stage'

function resolveCreatomateRoot(baseUrl) {
  const clean = (baseUrl || '').trim().replace(/\/+$/, '')
  if (!clean || clean.includes('shotstack.io')) return CREATOMATE_DEFAULT_BASE
  return clean
}

function resolveShotstackRoot(baseUrl, extraConfig = {}) {
  const override = (extraConfig?.stageUrl || '').trim().replace(/\/+$/, '')
  if (override) return override
  const clean = (baseUrl || '').trim().replace(/\/+$/, '')
  if (!clean || clean.includes('creatomate.com')) return SHOTSTACK_DEFAULT_STAGE
  return clean
}

function escapeHtml(str) {
  return String(str || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
}

/**
 * Cloud Motion Graphics & Timeline Render Adapter (Creatomate Templates & Shotstack Edit API).
 */
export const cloudRenderAdapter = {
  provider: 'cloud_render',
  renderMode: 'turnkey_full_video',

  async generateFullVideo({
    modelId = 'creatomate-template',
    script = '',
    scenes = [],
    productName = '',
    brand = null,
    aspectRatio = '9:16',
    apiKey,
    baseUrl,
    extraConfig = {},
    outputPath,
  } = {}) {
    if (!apiKey) {
      throw new Error('API Key Cloud Motion Graphics (Creatomate / Shotstack) belum dikonfigurasi')
    }

    const useShotstack = String(modelId || '').toLowerCase().includes('shotstack')

    if (useShotstack) {
      const stageUrl = resolveShotstackRoot(baseUrl, extraConfig)
      const activeScenes = Array.isArray(scenes) && scenes.length > 0
        ? scenes
        : [{ headline_overlay: productName || brand?.name || 'Cliper AI Video', narration_text: script, duration_sec: 8 }]

      let cursor = 0
      const clips = activeScenes.map((sc) => {
        const dur = Math.max(3, Math.min(30, Number(sc.duration_sec) || 5))
        const title = escapeHtml(sc.headline_overlay || brand?.name || productName || 'Highlight')
        const body = escapeHtml((sc.narration_text || script || '').slice(0, 180))
        const clip = {
          asset: {
            type: 'html',
            html: `<div style="font-family:Arial,sans-serif;color:#fff;padding:48px;background:#0f172a;width:100%;height:100%;display:flex;flex-direction:column;justify-content:center;"><h2 style="color:#38bdf8;font-size:44px;margin:0 0 18px 0;">${title}</h2><p style="font-size:28px;line-height:1.4;color:#e2e8f0;margin:0;">${body}</p></div>`,
          },
          start: cursor,
          length: dur,
          transition: { in: 'fade', out: 'fade' },
        }
        cursor += dur
        return clip
      })

      const submitRes = await axios.post(
        `${stageUrl}/render`,
        {
          timeline: {
            background: '#090d16',
            tracks: [{ clips }],
          },
          output: {
            format: 'mp4',
            resolution: 'hd',
            aspectRatio,
          },
        },
        {
          headers: {
            'x-api-key': apiKey,
            'Content-Type': 'application/json',
          },
          timeout: 30000,
        }
      )

      const renderId = submitRes.data?.response?.id || submitRes.data?.id
      if (!renderId) throw new Error('Shotstack tidak mengembalikan render id')

      const finalData = await pollUntil(async () => {
        const res = await axios.get(`${stageUrl}/render/${renderId}`, {
          headers: { 'x-api-key': apiKey },
          timeout: 15000,
        })
        const payload = res.data?.response || res.data
        if (payload?.status === 'done') return { done: true, result: payload }
        if (payload?.status === 'failed') {
          throw new Error(payload?.error || 'Shotstack gagal merender video')
        }
        return { done: false }
      }, { intervalMs: 4000, maxAttempts: 90, label: 'Shotstack Cloud' })

      if (!finalData?.url) throw new Error('Shotstack selesai namun URL output kosong')
      await downloadFileFromUrl(finalData.url, outputPath)
      return { videoPath: outputPath, duration: cursor, provider: 'cloud_render', modelId: 'shotstack-timeline' }
    }

    // Creatomate Template API
    const templateId = (extraConfig?.templateId || '').trim()
    if (!templateId) {
      throw new Error('Template ID Creatomate belum diisi di Pengaturan Mesin AI Video (tab Integrasi Engines)')
    }

    const root = resolveCreatomateRoot(baseUrl)
    const headline = (scenes?.[0]?.headline_overlay || productName || brand?.name || 'Cliper Video Studio').trim()
    const totalDur = Array.isArray(scenes) && scenes.length > 0
      ? scenes.reduce((acc, s) => acc + (Number(s.duration_sec) || 5), 0)
      : 15

    const createRes = await axios.post(
      `${root}/renders`,
      {
        template_id: templateId,
        modifications: {
          Headline: headline,
          Text: script.slice(0, 600),
          Script: script,
          ProductName: productName || brand?.name || '',
        },
      },
      {
        headers: {
          Authorization: `Bearer ${apiKey}`,
          'Content-Type': 'application/json',
        },
        timeout: 30000,
      }
    )

    const initialRender = Array.isArray(createRes.data) ? createRes.data[0] : createRes.data
    const renderId = initialRender?.id
    if (!renderId) throw new Error('Creatomate tidak mengembalikan render id')

    const finalRender = await pollUntil(async () => {
      const res = await axios.get(`${root}/renders/${renderId}`, {
        headers: { Authorization: `Bearer ${apiKey}` },
        timeout: 15000,
      })
      const st = res.data?.status
      if (st === 'succeeded') return { done: true, result: res.data }
      if (st === 'failed') {
        throw new Error(res.data?.error_message || 'Creatomate gagal merender video')
      }
      return { done: false }
    }, { intervalMs: 4000, maxAttempts: 90, label: 'Creatomate Cloud' })

    if (!finalRender?.url) throw new Error('Creatomate selesai namun URL video kosong')
    await downloadFileFromUrl(finalRender.url, outputPath)
    return { videoPath: outputPath, duration: totalDur, provider: 'cloud_render', modelId: 'creatomate-template' }
  },

  async generateVideo(params = {}) {
    const res = await this.generateFullVideo(params)
    return {
      videoPath: res.videoPath,
      duration: res.duration ?? null,
      metadata: {
        provider: 'cloud_render',
        modelId: res.modelId || params.modelId || 'creatomate-template',
      },
    }
  },

  async testConnection({ apiKey, baseUrl, defaultModel, extraConfig = {} } = {}) {
    if (!apiKey || !apiKey.trim()) {
      return { valid: false, message: 'API Key Cloud Renderer wajib diisi' }
    }

    const useShotstack = String(defaultModel || '').toLowerCase().includes('shotstack') ||
      Boolean((extraConfig?.stageUrl || '').trim()) ||
      String(baseUrl || '').includes('shotstack.io')

    try {
      if (useShotstack) {
        const stageUrl = resolveShotstackRoot(baseUrl, extraConfig)
        const res = await axios.get(`${stageUrl}/render`, {
          headers: { 'x-api-key': apiKey.trim() },
          timeout: 10000,
          validateStatus: () => true,
        })
        if (res.status === 200) return { valid: true, message: `Terhubung ke Shotstack (${stageUrl})` }
        if (res.status === 401 || res.status === 403) return { valid: false, message: 'API Key Shotstack ditolak (401/403)' }
        return { valid: false, message: `Shotstack merespons HTTP ${res.status}` }
      }

      const root = resolveCreatomateRoot(baseUrl)
      const res = await axios.get(`${root}/templates?limit=1`, {
        headers: { Authorization: `Bearer ${apiKey.trim()}` },
        timeout: 10000,
        validateStatus: () => true,
      })
      if (res.status === 200) return { valid: true, message: `Terhubung ke Creatomate (${root})` }
      if (res.status === 401 || res.status === 403) return { valid: false, message: 'API Key Creatomate ditolak (401/403)' }
      return { valid: false, message: `Creatomate merespons HTTP ${res.status}` }
    } catch (err) {
      return { valid: false, message: `Gagal menghubungi Cloud Renderer: ${err.message}` }
    }
  },
}
