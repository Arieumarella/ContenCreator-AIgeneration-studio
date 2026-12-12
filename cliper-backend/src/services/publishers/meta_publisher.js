import axios from 'axios'
import { decrypt } from '../encryption.js'

const GRAPH_BASE = 'https://graph.facebook.com/v21.0'

export function validatePublicHttpsUrl(baseUrl) {
  const clean = String(baseUrl || '').trim().replace(/\/+$/, '')
  if (!clean || !clean.startsWith('https://')) return null
  if (/^https:\/\/(localhost|127\.0\.0\.1|0\.0\.0\.0)(:\d+)?$/i.test(clean)) return null
  return clean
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

async function pollIgContainer(containerId, accessToken) {
  for (let attempt = 1; attempt <= 30; attempt++) {
    const res = await axios.get(`${GRAPH_BASE}/${containerId}`, {
      params: { fields: 'status_code,status', access_token: accessToken },
      timeout: 15000,
    })
    const code = res.data?.status_code
    if (code === 'FINISHED') return
    if (code === 'ERROR') {
      throw new Error(`Meta IG Container gagal diproses: ${res.data?.status || 'ERROR'}`)
    }
    await new Promise((r) => setTimeout(r, 4000))
  }
  throw new Error('Timeout menunggu container media Instagram siap')
}

function resolveMetaCredentials(account, metaConfig) {
  const accMeta = parseJsonSafe(account?.metadata_json, {})
  let token = null
  if (account?.encrypted_access_token) {
    try {
      token = decrypt(account.encrypted_access_token)
    } catch {}
  }
  if (!token) token = accMeta.accessToken || metaConfig?.apiKey || null

  const igUserId = accMeta.igUserId || metaConfig?.extraConfig?.igUserId || ''
  const fbPageId = accMeta.fbPageId || metaConfig?.extraConfig?.fbPageId || ''

  return { token, igUserId: String(igUserId).trim(), fbPageId: String(fbPageId).trim() }
}

/**
 * Publish Video (Reels) or Image/Carousel Post to Instagram or Facebook Page via Meta Graph API v21.0.
 */
export async function publishViaMeta({
  schedule,
  account = null,
  mediaUrls = [],
  publicBaseUrl = '',
  metaConfig = null,
} = {}) {
  const safeBase = validatePublicHttpsUrl(publicBaseUrl)
  if (!safeBase) {
    throw new Error(
      'Meta Graph API (Instagram & Facebook) mewajibkan Public HTTPS Base URL yang dapat diakses internet (bukan localhost). Isi URL Cloudflare Tunnel / Domain di Pengaturan Kanal, atau gunakan Unified Aggregator / Webhook.'
    )
  }

  const { token, igUserId, fbPageId } = resolveMetaCredentials(account, metaConfig)
  if (!token) {
    throw new Error('Access Token Meta Graph API belum dikonfigurasi')
  }
  if (!Array.isArray(mediaUrls) || mediaUrls.length === 0) {
    throw new Error('URL media publik kosong untuk dipublikasikan ke Meta')
  }

  const platform = String(schedule.platform || 'instagram').toLowerCase()
  const caption = schedule.product_link
    ? `${schedule.caption || ''}\n\n${schedule.product_link}`.trim()
    : (schedule.caption || '')

  if (platform === 'instagram') {
    if (!igUserId) {
      throw new Error('IG Business User ID belum diisi pada konfigurasi Meta Graph API')
    }

    if (schedule.content_type === 'clip') {
      const containerRes = await axios.post(`${GRAPH_BASE}/${igUserId}/media`, {
        media_type: 'REELS',
        video_url: mediaUrls[0],
        caption,
        access_token: token,
      })
      const creationId = containerRes.data?.id
      if (!creationId) throw new Error('Meta IG tidak mengembalikan creation_id untuk Reels')
      await pollIgContainer(creationId, token)

      const pubRes = await axios.post(`${GRAPH_BASE}/${igUserId}/media_publish`, {
        creation_id: creationId,
        access_token: token,
      })
      return {
        publishedUrl: `https://www.instagram.com/`,
        externalPostId: pubRes.data?.id || creationId,
      }
    }

    // Instagram Image or Carousel
    if (mediaUrls.length === 1) {
      const containerRes = await axios.post(`${GRAPH_BASE}/${igUserId}/media`, {
        image_url: mediaUrls[0],
        caption,
        access_token: token,
      })
      const creationId = containerRes.data?.id
      const pubRes = await axios.post(`${GRAPH_BASE}/${igUserId}/media_publish`, {
        creation_id: creationId,
        access_token: token,
      })
      return {
        publishedUrl: `https://www.instagram.com/`,
        externalPostId: pubRes.data?.id || creationId,
      }
    }

    const childIds = []
    for (const url of mediaUrls.slice(0, 10)) {
      const childRes = await axios.post(`${GRAPH_BASE}/${igUserId}/media`, {
        image_url: url,
        is_carousel_item: true,
        access_token: token,
      })
      if (childRes.data?.id) childIds.push(childRes.data.id)
    }
    const carouselRes = await axios.post(`${GRAPH_BASE}/${igUserId}/media`, {
      media_type: 'CAROUSEL',
      children: childIds,
      caption,
      access_token: token,
    })
    const pubRes = await axios.post(`${GRAPH_BASE}/${igUserId}/media_publish`, {
      creation_id: carouselRes.data?.id,
      access_token: token,
    })
    return {
      publishedUrl: `https://www.instagram.com/`,
      externalPostId: pubRes.data?.id || carouselRes.data?.id,
    }
  }

  // Facebook Page
  if (!fbPageId) {
    throw new Error('Facebook Page ID belum diisi pada konfigurasi Meta Graph API')
  }

  if (schedule.content_type === 'clip') {
    const res = await axios.post(`${GRAPH_BASE}/${fbPageId}/videos`, {
      file_url: mediaUrls[0],
      description: caption,
      title: schedule.title || undefined,
      access_token: token,
    })
    const postId = res.data?.id
    return {
      publishedUrl: postId ? `https://www.facebook.com/${postId}` : 'https://www.facebook.com/',
      externalPostId: postId || null,
    }
  }

  const res = await axios.post(`${GRAPH_BASE}/${fbPageId}/photos`, {
    url: mediaUrls[0],
    caption,
    access_token: token,
  })
  const postId = res.data?.post_id || res.data?.id
  return {
    publishedUrl: postId ? `https://www.facebook.com/${postId}` : 'https://www.facebook.com/',
    externalPostId: postId || null,
  }
}

export async function testMetaConnection({ apiKey, extraConfig = {} } = {}) {
  if (!apiKey || !String(apiKey).trim()) {
    return { valid: false, message: 'Access Token Meta Graph API wajib diisi' }
  }
  const targetId = String(extraConfig?.igUserId || extraConfig?.fbPageId || 'me').trim()
  try {
    const res = await axios.get(`${GRAPH_BASE}/${targetId}`, {
      params: { fields: 'id,name', access_token: String(apiKey).trim() },
      timeout: 10000,
      validateStatus: () => true,
    })
    if (res.status === 200) {
      return { valid: true, message: `Meta API terhubung (${res.data?.name || res.data?.id || targetId})` }
    }
    return {
      valid: false,
      message: res.data?.error?.message || `Meta Graph API merespons HTTP ${res.status}`,
    }
  } catch (err) {
    return { valid: false, message: `Gagal menghubungi Meta Graph API: ${err.message}` }
  }
}
