import axios from 'axios'

/**
 * Unified Social Aggregator Publisher (Ayrshare / Late / Blotato / Custom REST).
 */
export async function publishViaAggregator({
  schedule,
  account = null,
  mediaUrls = [],
  config = {},
} = {}) {
  const apiKey = (config?.apiKey || '').trim()
  if (!apiKey) {
    throw new Error('API Key Unified Social Aggregator belum dikonfigurasi')
  }
  const endpointUrl = (config?.endpointUrl || 'https://app.ayrshare.com/api/post').trim()

  const payload = {
    post: schedule.caption || '',
    platforms: [schedule.platform],
    mediaUrls,
    ...(schedule.title ? { title: schedule.title } : {}),
    ...(account?.account_handle ? { profileKey: account.account_handle } : {}),
  }

  const res = await axios.post(endpointUrl, payload, {
    headers: {
      Authorization: `Bearer ${apiKey}`,
      'Content-Type': 'application/json',
    },
    timeout: 45000,
  })

  const postId = res.data?.id || res.data?.postIds?.[0]?.id || null
  const postUrl = res.data?.postUrl || res.data?.postIds?.[0]?.postUrl || null
  return {
    publishedUrl: postUrl,
    externalPostId: postId ? String(postId) : null,
  }
}

/**
 * Outbound Automation Webhook Publisher (n8n / Make.com / Zapier / Custom Endpoint).
 */
export async function publishViaWebhook({
  schedule,
  brand = null,
  account = null,
  mediaUrls = [],
  localFiles = [],
  config = {},
} = {}) {
  const webhookUrl = (config?.endpointUrl || '').trim()
  if (!webhookUrl) {
    throw new Error('URL Webhook Otomasi (n8n / Make / Custom) belum diisi')
  }

  const payload = {
    event: 'cliper.publish',
    scheduleId: schedule.id,
    platform: schedule.platform,
    contentType: schedule.content_type,
    title: schedule.title || '',
    caption: schedule.caption || '',
    productLink: schedule.product_link || '',
    privacyStatus: schedule.privacy_status || 'public',
    mediaUrls,
    localFiles,
    brand: brand ? { id: brand.id, name: brand.name, brandType: brand.brand_type } : null,
    account: account ? {
      id: account.id,
      platform: account.platform,
      accountName: account.account_name,
      accountHandle: account.account_handle || '',
    } : null,
    scheduledAt: schedule.scheduled_at,
    dispatchedAt: new Date().toISOString(),
  }

  const headers = { 'Content-Type': 'application/json' }
  if (config?.apiKey && String(config.apiKey).trim()) {
    headers['X-Cliper-Secret'] = String(config.apiKey).trim()
  }

  const res = await axios.post(webhookUrl, payload, { headers, timeout: 30000 })
  return {
    publishedUrl: res.data?.publishedUrl || res.data?.url || null,
    externalPostId: res.data?.externalPostId || res.data?.id || `wh-${schedule.id.slice(0, 8)}`,
  }
}

export async function testWebhookConnection({ endpointUrl, apiKey } = {}) {
  const url = String(endpointUrl || '').trim()
  if (!url) {
    return { valid: false, message: 'URL Webhook tujuan wajib diisi' }
  }
  try {
    const headers = { 'Content-Type': 'application/json' }
    if (apiKey && String(apiKey).trim()) {
      headers['X-Cliper-Secret'] = String(apiKey).trim()
    }
    const res = await axios.post(
      url,
      { event: 'cliper.ping', timestamp: new Date().toISOString() },
      { headers, timeout: 10000, validateStatus: () => true }
    )
    if (res.status >= 200 && res.status < 300) {
      return { valid: true, message: `Webhook aktif & merespons HTTP ${res.status}` }
    }
    return { valid: false, message: `Webhook merespons HTTP ${res.status}` }
  } catch (err) {
    return { valid: false, message: `Gagal menghubungi Webhook: ${err.message}` }
  }
}

export async function testAggregatorConnection({ apiKey, endpointUrl } = {}) {
  if (!apiKey || !String(apiKey).trim()) {
    return { valid: false, message: 'API Key Unified Aggregator wajib diisi' }
  }
  const base = String(endpointUrl || 'https://app.ayrshare.com/api/user').trim()
  try {
    const probeUrl = base.includes('/post') ? base.replace(/\/post.*$/, '/user') : base
    const res = await axios.get(probeUrl, {
      headers: { Authorization: `Bearer ${String(apiKey).trim()}` },
      timeout: 10000,
      validateStatus: () => true,
    })
    if (res.status >= 200 && res.status < 300) {
      return { valid: true, message: `Aggregator API terhubung (${probeUrl})` }
    }
    if (res.status === 401 || res.status === 403) {
      return { valid: false, message: 'API Key Unified Aggregator tidak valid (401/403)' }
    }
    return { valid: false, message: `Aggregator merespons HTTP ${res.status}` }
  } catch (err) {
    return { valid: false, message: `Gagal menghubungi Aggregator API: ${err.message}` }
  }
}
