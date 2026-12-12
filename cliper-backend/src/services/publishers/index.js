import { join } from 'path'
import { existsSync } from 'fs'
import { getDb } from '../../db/index.js'
import { encrypt, decrypt } from '../encryption.js'
import { PUBLISH_VARIANTS_DIR } from '../../middleware/upload.js'
import { createLightVideoVariant, cleanupVariantFile } from '../anti_shadowban.js'
import { uploadToYouTube, uploadToTikTok } from '../uploader.js'
import { publishViaMeta, testMetaConnection, validatePublicHttpsUrl } from './meta_publisher.js'
import {
  publishViaAggregator,
  publishViaWebhook,
  testAggregatorConnection,
  testWebhookConnection,
} from './aggregator_webhook_publisher.js'
import {
  buildAssistedPack,
  testTelegramConnection,
} from './assisted_pack_publisher.js'

export const PUBLISHER_INTEGRATION_CATALOG = [
  {
    provider: 'webhook',
    name: 'Automation Webhook (n8n / Make / Zapier)',
    tagline: 'Kirim event JSON + media & caption unik otomatis ke alur n8n/Make untuk publish bebas ke X, Threads, LinkedIn, atau IG/FB.',
    requiresApiKey: true,
    keyLabel: 'Secret Header (X-Cliper-Secret — Opsional)',
    supportsEndpoint: true,
    endpointLabel: 'Webhook Target URL',
    defaultEndpoint: '',
    extraFields: [],
  },
  {
    provider: 'aggregator',
    name: 'Unified Social Aggregator (Ayrshare / Late / Blotato)',
    tagline: '1 API Key terpadu untuk auto-post ke X (Twitter), Threads, LinkedIn, Instagram, & Facebook tanpa urus OAuth terpisah.',
    requiresApiKey: true,
    keyLabel: 'Aggregator Bearer API Key',
    supportsEndpoint: true,
    endpointLabel: 'API Post Endpoint URL',
    defaultEndpoint: 'https://app.ayrshare.com/api/post',
    extraFields: [],
  },
  {
    provider: 'meta',
    name: 'Meta Graph API (Instagram & Facebook Business)',
    tagline: 'Direct auto-post Instagram Reels/Carousel & Facebook Page Video/Post via Meta Graph v21.0 (wajib Public HTTPS URL).',
    requiresApiKey: true,
    keyLabel: 'Meta Long-Lived Page/System Access Token',
    supportsEndpoint: false,
    endpointLabel: null,
    defaultEndpoint: null,
    extraFields: [
      { key: 'igUserId', label: 'Instagram Business User ID', placeholder: '1784140...' },
      { key: 'fbPageId', label: 'Facebook Page ID', placeholder: '1045920...' },
    ],
  },
  {
    provider: 'telegram',
    name: 'Telegram Bot (Assisted Handoff ke HP)',
    tagline: 'Kirim paket video/slide siap upload + caption unik + link affiliate langsung ke chat Telegram HP untuk Shopee Video / Tokopedia.',
    requiresApiKey: true,
    keyLabel: 'Telegram Bot Token',
    supportsEndpoint: false,
    endpointLabel: null,
    defaultEndpoint: null,
    extraFields: [
      { key: 'chatId', label: 'Default Telegram Chat ID', placeholder: 'Contoh: 512904321 atau @username' },
    ],
  },
  {
    provider: 'public_host',
    name: 'Public HTTPS Base URL (Tunnel / Domain Server)',
    tagline: 'URL HTTPS publik aplikasi Anda (misal Cloudflare Tunnel / ngrok) agar Meta API atau Webhook eksternal dapat mengunduh file media.',
    requiresApiKey: false,
    keyLabel: null,
    supportsEndpoint: true,
    endpointLabel: 'Public HTTPS Base URL',
    defaultEndpoint: '',
    extraFields: [],
  },
]

function parseJsonSafe(val, fallback) {
  if (val === null || val === undefined || val === '') return fallback
  if (typeof val === 'object') return val
  try {
    return JSON.parse(val)
  } catch {
    return fallback
  }
}

function maskKey(plain) {
  if (!plain || typeof plain !== 'string') return null
  if (plain.length <= 6) return '••••••'
  return `••••${plain.slice(-4)}`
}

export function findIntegrationMeta(provider) {
  return PUBLISHER_INTEGRATION_CATALOG.find((p) => p.provider === provider) || null
}

export async function getPublisherIntegrationsWithStatus(userId) {
  const db = getDb()
  const [rows] = await db.execute(`SELECT * FROM publisher_integrations WHERE user_id = ?`, [userId])
  const map = new Map(rows.map((r) => [r.provider, r]))

  return PUBLISHER_INTEGRATION_CATALOG.map((meta) => {
    const saved = map.get(meta.provider)
    let hasKey = !meta.requiresApiKey
    let keyPreview = null
    if (saved?.encrypted_api_key) {
      hasKey = true
      try {
        keyPreview = maskKey(decrypt(saved.encrypted_api_key))
      } catch {
        keyPreview = '••••••'
      }
    }

    const endpointUrl = saved?.endpoint_url || meta.defaultEndpoint || ''
    const isConfigured = meta.requiresApiKey
      ? (hasKey && (!meta.supportsEndpoint || Boolean(endpointUrl)))
      : Boolean(endpointUrl)

    return {
      ...meta,
      hasKey,
      keyPreview,
      endpointUrl,
      extraConfig: parseJsonSafe(saved?.extra_config_json, {}),
      isEnabled: saved ? Boolean(saved.is_enabled) : true,
      configured: Boolean(isConfigured),
      updatedAt: saved?.updated_at || null,
    }
  })
}

export async function getDecryptedIntegration(provider, userId) {
  const meta = findIntegrationMeta(provider)
  if (!meta) return null
  const db = getDb()
  const [rows] = await db.execute(`SELECT * FROM publisher_integrations WHERE provider = ? AND user_id = ?`, [provider, userId])
  const row = rows[0] || null
  let apiKey = null
  if (row?.encrypted_api_key) {
    try {
      apiKey = decrypt(row.encrypted_api_key)
    } catch {
      apiKey = null
    }
  }
  return {
    provider,
    meta,
    apiKey,
    endpointUrl: row?.endpoint_url || meta.defaultEndpoint || '',
    extraConfig: parseJsonSafe(row?.extra_config_json, {}),
    isEnabled: row ? Boolean(row.is_enabled) : true,
  }
}

export async function getAllDecryptedIntegrationsMap(userId) {
  const db = getDb()
  const [rows] = await db.execute(`SELECT * FROM publisher_integrations WHERE user_id = ?`, [userId])
  const map = new Map()
  for (const row of rows) {
    let apiKey = null
    if (row.encrypted_api_key) {
      try { apiKey = decrypt(row.encrypted_api_key) } catch {}
    }
    map.set(row.provider, {
      provider: row.provider,
      apiKey,
      endpointUrl: row.endpoint_url || '',
      extraConfig: parseJsonSafe(row.extra_config_json, {}),
      isEnabled: Boolean(row.is_enabled),
    })
  }
  return map
}

export async function savePublisherIntegration(provider, { apiKey, endpointUrl, extraConfig, isEnabled } = {}, userId) {
  const meta = findIntegrationMeta(provider)
  if (!meta) throw new Error(`Provider integrasi publisher "${provider}" tidak ditemukan`)

  const db = getDb()
  const [rows] = await db.execute(`SELECT * FROM publisher_integrations WHERE provider = ? AND user_id = ?`, [provider, userId])
  const existing = rows[0] || null

  let encryptedKey = existing?.encrypted_api_key || null
  if (typeof apiKey === 'string' && apiKey.trim()) {
    encryptedKey = encrypt(apiKey.trim())
  }

  const nextEndpoint = endpointUrl !== undefined
    ? (String(endpointUrl || '').trim() || meta.defaultEndpoint || null)
    : (existing?.endpoint_url || meta.defaultEndpoint || null)

  const nextExtra = extraConfig !== undefined
    ? JSON.stringify(extraConfig && typeof extraConfig === 'object' ? extraConfig : {})
    : (existing?.extra_config_json ? (typeof existing.extra_config_json === 'string' ? existing.extra_config_json : JSON.stringify(existing.extra_config_json)) : JSON.stringify({}))

  const nextEnabled = isEnabled !== undefined ? (isEnabled ? 1 : 0) : (existing ? existing.is_enabled : 1)

  await db.execute(
    `INSERT INTO publisher_integrations
      (user_id, provider, display_name, encrypted_api_key, endpoint_url, extra_config_json, is_enabled)
     VALUES (?, ?, ?, ?, ?, ?, ?)
     ON DUPLICATE KEY UPDATE
       display_name = VALUES(display_name),
       encrypted_api_key = VALUES(encrypted_api_key),
       endpoint_url = VALUES(endpoint_url),
       extra_config_json = VALUES(extra_config_json),
       is_enabled = VALUES(is_enabled),
       updated_at = NOW()`,
    [userId, provider, meta.name, encryptedKey, nextEndpoint, nextExtra, nextEnabled]
  )

  const list = await getPublisherIntegrationsWithStatus(userId)
  return list.find((p) => p.provider === provider)
}

export async function clearPublisherIntegrationKey(provider, userId) {
  const meta = findIntegrationMeta(provider)
  if (!meta) throw new Error(`Provider "${provider}" tidak ditemukan`)
  const db = getDb()
  await db.execute(
    `UPDATE publisher_integrations SET encrypted_api_key = NULL, updated_at = NOW() WHERE provider = ? AND user_id = ?`,
    [provider, userId]
  )
  const list = await getPublisherIntegrationsWithStatus(userId)
  return list.find((p) => p.provider === provider)
}

export async function testPublisherIntegration(provider, override = {}, userId) {
  const stored = await getDecryptedIntegration(provider, userId)
  if (!stored) return { valid: false, message: `Provider "${provider}" tidak ditemukan` }

  const apiKey = (typeof override.apiKey === 'string' && override.apiKey.trim()) ? override.apiKey.trim() : stored.apiKey
  const endpointUrl = override.endpointUrl !== undefined ? override.endpointUrl : stored.endpointUrl
  const extraConfig = override.extraConfig || stored.extraConfig || {}

  if (provider === 'webhook') {
    return testWebhookConnection({ endpointUrl, apiKey })
  }
  if (provider === 'aggregator') {
    return testAggregatorConnection({ apiKey, endpointUrl })
  }
  if (provider === 'meta') {
    return testMetaConnection({ apiKey, extraConfig })
  }
  if (provider === 'telegram') {
    return testTelegramConnection({ botToken: apiKey, chatId: extraConfig.chatId })
  }
  if (provider === 'public_host') {
    const ok = validatePublicHttpsUrl(endpointUrl)
    return ok
      ? { valid: true, message: `Public HTTPS URL valid: ${ok}` }
      : { valid: false, message: 'Masukkan URL HTTPS publik yang valid (contoh: https://cliper.domainanda.com), bukan localhost' }
  }
  return { valid: false, message: 'Test koneksi belum tersedia' }
}

/**
 * Determine the best available publisher_channel for a target platform/account.
 */
export function resolvePublisherChannel(platform, account = null, integrationsMap = new Map()) {
  const p = String(platform || '').toLowerCase()

  // Marketplace Indonesian platforms safely default to Assisted Publish Pack
  if (['shopee', 'tokopedia', 'tiktok_shop'].includes(p)) {
    return 'assisted_pack'
  }

  const agg = integrationsMap.get('aggregator')
  const wh = integrationsMap.get('webhook')
  const meta = integrationsMap.get('meta')
  const aggReady = Boolean(agg?.isEnabled && agg?.apiKey)
  const whReady = Boolean(wh?.isEnabled && wh?.endpointUrl)
  const metaReady = Boolean((meta?.isEnabled && meta?.apiKey) || account?.encrypted_access_token)

  if (p === 'youtube' || p === 'tiktok') {
    if (account?.status === 'connected' && account?.encrypted_refresh_token) return 'direct_api'
    if (aggReady) return 'aggregator'
    if (whReady) return 'webhook'
    return 'assisted_pack'
  }

  if (p === 'instagram' || p === 'facebook') {
    if (metaReady) return 'meta_api'
    if (aggReady) return 'aggregator'
    if (whReady) return 'webhook'
    return 'assisted_pack'
  }

  if (aggReady) return 'aggregator'
  if (whReady) return 'webhook'
  return 'assisted_pack'
}

export function buildMediaRefsForSchedule({ schedule, clip = null, post = null, effectiveVideoPath = null, publicBaseUrl = '' }) {
  const cleanBase = publicBaseUrl && /^https?:\/\//i.test(publicBaseUrl)
    ? publicBaseUrl.trim().replace(/\/+$/, '')
    : ''

  const mediaUrls = []
  const localFiles = []

  if (schedule.content_type === 'clip' && clip) {
    if (effectiveVideoPath && existsSync(effectiveVideoPath)) {
      localFiles.push(effectiveVideoPath)
    }
    const relUrl = schedule.variant_media_path && existsSync(schedule.variant_media_path)
      ? `/api/schedules/${schedule.id}/variant-media`
      : `/api/jobs/${clip.job_id}/download/${clip.clip_index}`
    mediaUrls.push(cleanBase ? `${cleanBase}${relUrl}` : relUrl)
  } else if (schedule.content_type === 'post' && post) {
    const rawSlides = parseJsonSafe(post.slides_json, [])
    const slides = Array.isArray(rawSlides) ? rawSlides : []
    for (let i = 0; i < slides.length; i++) {
      if (slides[i]?.renderedPath && existsSync(slides[i].renderedPath)) {
        localFiles.push(slides[i].renderedPath)
      }
      const relUrl = `/api/posts/${post.id}/slides/${i}`
      mediaUrls.push(cleanBase ? `${cleanBase}${relUrl}` : relUrl)
    }
  }

  return { mediaUrls, localFiles }
}

/**
 * Execute delivery of a single publish_schedules row through its configured channel.
 */
export async function dispatchPublishJob(scheduleRow) {
  const db = getDb()
  const [schedRows] = await db.execute(`SELECT * FROM publish_schedules WHERE id = ?`, [scheduleRow.id])
  const schedule = schedRows[0] || scheduleRow

  let brand = null
  if (schedule.brand_id) {
    const [bRows] = await db.execute(`SELECT * FROM brands WHERE id = ?`, [schedule.brand_id])
    if (bRows.length > 0) brand = bRows[0]
  }

  let account = null
  if (schedule.brand_account_id) {
    const [aRows] = await db.execute(`SELECT * FROM brand_accounts WHERE id = ?`, [schedule.brand_account_id])
    if (aRows.length > 0) account = aRows[0]
  }

  let clip = null
  if (schedule.content_type === 'clip' && schedule.clip_id) {
    const [cRows] = await db.execute(`SELECT * FROM clips WHERE id = ?`, [schedule.clip_id])
    if (cRows.length === 0) throw new Error(`Klip #${schedule.clip_id} tidak ditemukan`)
    clip = cRows[0]
  }

  let post = null
  if (schedule.content_type === 'post' && schedule.post_id) {
    const [pRows] = await db.execute(`SELECT * FROM content_posts WHERE id = ?`, [schedule.post_id])
    if (pRows.length === 0) throw new Error(`Post/Carousel ${schedule.post_id} tidak ditemukan`)
    post = pRows[0]
  }

  const integrationsMap = await getAllDecryptedIntegrationsMap(schedule.user_id)
  const publicBaseUrl = integrationsMap.get('public_host')?.endpointUrl || ''
  const channel = schedule.publisher_channel

  // Optional Anti-Shadowban FFmpeg hash variation on video clips
  let effectiveVideoPath = clip?.video_path || null
  let hashInfo = null
  if (schedule.use_hash_variation && schedule.content_type === 'clip' && clip?.video_path) {
    if (schedule.variant_media_path && existsSync(schedule.variant_media_path)) {
      effectiveVideoPath = schedule.variant_media_path
    } else {
      const varOutPath = join(PUBLISH_VARIANTS_DIR, `var-${schedule.id}.mp4`)
      hashInfo = await createLightVideoVariant(clip.video_path, varOutPath)
      effectiveVideoPath = hashInfo.variantPath
      schedule.variant_media_path = effectiveVideoPath
      await db.execute(
        `UPDATE publish_schedules SET variant_media_path = ? WHERE id = ?`,
        [effectiveVideoPath, schedule.id]
      )
    }
  }

  const { mediaUrls, localFiles } = buildMediaRefsForSchedule({
    schedule,
    clip,
    post,
    effectiveVideoPath,
    publicBaseUrl,
  })

  if (channel === 'assisted_pack') {
    const pack = buildAssistedPack({ schedule, clip, post, brand, account, publicBaseUrl })
    return {
      status: 'assisted_ready',
      publishedUrl: null,
      externalPostId: null,
      metadata: {
        channel,
        ...(hashInfo ? { originalSha256: hashInfo.originalSha256, variantSha256: hashInfo.variantSha256 } : {}),
        downloadUrls: pack.downloadUrls,
      },
    }
  }

  try {
    let result = { publishedUrl: null, externalPostId: null }

    if (channel === 'direct_api') {
      if (schedule.content_type !== 'clip' || !clip) {
        throw new Error('Direct OAuth API YouTube/TikTok hanya mendukung unggahan Video Klip')
      }
      if (schedule.platform === 'youtube') {
        const ytRes = await uploadToYouTube(
          clip.id,
          'default',
          schedule.privacy_status || 'public',
          null,
          schedule.brand_account_id || null,
          {
            overrideVideoPath: effectiveVideoPath,
            customTitle: schedule.title || undefined,
            customDescription: schedule.caption || undefined,
          }
        )
        result = { publishedUrl: ytRes.url, externalPostId: ytRes.videoId }
      } else if (schedule.platform === 'tiktok') {
        const ttRes = await uploadToTikTok(
          clip.id,
          'default',
          schedule.privacy_status || 'public',
          null,
          schedule.brand_account_id || null,
          {
            overrideVideoPath: effectiveVideoPath,
            customTitle: schedule.caption || schedule.title || undefined,
          }
        )
        result = { publishedUrl: null, externalPostId: ttRes.videoId }
      } else {
        throw new Error(`Platform "${schedule.platform}" tidak didukung di jalur direct_api`)
      }
    } else if (channel === 'meta_api') {
      result = await publishViaMeta({
        schedule,
        account,
        mediaUrls,
        publicBaseUrl,
        metaConfig: integrationsMap.get('meta'),
      })
    } else if (channel === 'aggregator') {
      result = await publishViaAggregator({
        schedule,
        account,
        mediaUrls,
        config: integrationsMap.get('aggregator'),
      })
    } else if (channel === 'webhook') {
      result = await publishViaWebhook({
        schedule,
        brand,
        account,
        mediaUrls,
        localFiles,
        config: integrationsMap.get('webhook'),
      })
    } else {
      throw new Error(`Channel publisher "${channel}" tidak dikenal`)
    }

    // Clean up temporary variant MP4 once delivered directly
    if (schedule.variant_media_path) {
      cleanupVariantFile(schedule.variant_media_path)
      await db.execute(`UPDATE publish_schedules SET variant_media_path = NULL WHERE id = ?`, [schedule.id])
    }

    return {
      status: 'published',
      publishedUrl: result.publishedUrl || null,
      externalPostId: result.externalPostId || null,
      metadata: {
        channel,
        ...(hashInfo ? { originalSha256: hashInfo.originalSha256, variantSha256: hashInfo.variantSha256 } : {}),
      },
    }
  } catch (err) {
    throw err
  }
}
