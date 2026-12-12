import { Router } from 'express'
import { v4 as uuidv4 } from 'uuid'
import { existsSync } from 'fs'
import { resolve } from 'path'
import { getDb } from '../db/index.js'
import { PUBLISH_VARIANTS_DIR } from '../middleware/upload.js'
import {
  computeStaggeredTimestamps,
  generateAccountVariations,
  cleanupVariantFile,
} from '../services/anti_shadowban.js'
import {
  getPublisherIntegrationsWithStatus,
  getAllDecryptedIntegrationsMap,
  getDecryptedIntegration,
  savePublisherIntegration,
  clearPublisherIntegrationKey,
  testPublisherIntegration,
  resolvePublisherChannel,
  findIntegrationMeta,
} from '../services/publishers/index.js'
import {
  buildAssistedPack,
  sendAssistedPackToTelegram,
} from '../services/publishers/assisted_pack_publisher.js'
import { runScheduleNow } from '../services/scheduler.js'

const router = Router()

const VALID_CHANNELS = ['direct_api', 'meta_api', 'aggregator', 'webhook', 'assisted_pack']
const VALID_STATUSES = ['scheduled', 'processing', 'published', 'assisted_ready', 'failed', 'cancelled']

router.param('scheduleId', async (req, res, next, scheduleId) => {
  try {
    const [rows] = await getDb().execute(`SELECT id FROM publish_schedules WHERE id = ? AND user_id = ?`, [scheduleId, req.user.id])
    if (rows.length === 0) return res.status(404).json({ error: 'Jadwal tidak ditemukan' })
    next()
  } catch (err) {
    res.status(500).json({ error: 'Gagal memeriksa jadwal: ' + err.message })
  }
})

function parseJsonSafe(val, fallback) {
  if (val === null || val === undefined || val === '') return fallback
  if (typeof val === 'object') return val
  try {
    return JSON.parse(val)
  } catch {
    return fallback
  }
}

function formatScheduleRow(row) {
  return {
    id: row.id,
    brandId: row.brand_id || null,
    brandName: row.brand_name || null,
    contentType: row.content_type,
    clipId: row.clip_id !== null && row.clip_id !== undefined ? Number(row.clip_id) : null,
    postId: row.post_id || null,
    brandAccountId: row.brand_account_id || null,
    accountName: row.account_name || '',
    accountHandle: row.account_handle || '',
    platform: row.platform,
    publisherChannel: row.publisher_channel,
    title: row.title || '',
    caption: row.caption || '',
    productLink: row.product_link || '',
    privacyStatus: row.privacy_status || 'public',
    useHashVariation: Boolean(row.use_hash_variation),
    hasVariantFile: Boolean(row.variant_media_path && existsSync(row.variant_media_path)),
    scheduledAt: row.scheduled_at,
    status: row.status,
    retryCount: Number(row.retry_count || 0),
    maxRetries: Number(row.max_retries || 3),
    errorLog: row.error_log || null,
    publishedUrl: row.published_url || null,
    externalPostId: row.external_post_id || null,
    contentLabel: row.clip_headline || row.post_title || row.title || '',
    metadata: parseJsonSafe(row.metadata_json, {}),
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  }
}

async function fetchJoinedSchedule(scheduleId, userId) {
  const db = getDb()
  const [rows] = await db.execute(
    `SELECT s.*,
            b.name AS brand_name,
            ba.account_name AS account_name,
            ba.account_handle AS account_handle,
            c.headline AS clip_headline,
            cp.title AS post_title
     FROM publish_schedules s
     LEFT JOIN brands b ON b.id = s.brand_id
     LEFT JOIN brand_accounts ba ON ba.id = s.brand_account_id
     LEFT JOIN clips c ON c.id = s.clip_id
     LEFT JOIN content_posts cp ON cp.id = s.post_id
     WHERE s.id = ? AND s.user_id = ?`,
    [scheduleId, userId]
  )
  return rows[0] || null
}

async function resolveContentContext({ brandId, contentType, clipId, postId, productLink, userId }) {
  const db = getDb()
  let resolvedBrandId = brandId || null
  let brand = null
  let baseTitle = ''
  let baseCaption = ''
  let baseDescription = ''
  let ctaText = ''
  let resolvedProductLink = (productLink || '').trim()

  if (contentType === 'clip' && clipId) {
    const [cRows] = await db.execute(
      `SELECT c.*, j.brand_id, j.product_id, j.studio_title
       FROM clips c JOIN jobs j ON c.job_id = j.id WHERE c.id = ? AND j.user_id = ?`,
      [clipId, userId]
    )
    if (cRows.length === 0) throw new Error('Klip tidak ditemukan')
    const clip = cRows[0]
    if (!resolvedBrandId) resolvedBrandId = clip.brand_id || null
    baseTitle = clip.youtube_title || clip.headline || clip.studio_title || 'Video Konten'
    baseCaption = clip.tiktok_caption || clip.youtube_description || clip.headline || ''
    baseDescription = clip.youtube_description || ''
    ctaText = clip.cta_text || ''

    if (!resolvedProductLink && clip.product_id) {
      const [pRows] = await db.execute(
        `SELECT p.affiliate_url, p.product_url FROM brand_products p JOIN brands b ON b.id = p.brand_id WHERE p.id = ? AND b.user_id = ?`,
        [clip.product_id, userId]
      )
      if (pRows.length > 0) {
        resolvedProductLink = pRows[0].affiliate_url || pRows[0].product_url || ''
      }
    }
  } else if (contentType === 'post' && postId) {
    const [pRows] = await db.execute(`SELECT * FROM content_posts WHERE id = ? AND user_id = ?`, [postId, userId])
    if (pRows.length === 0) throw new Error('Post/Carousel tidak ditemukan')
    const post = pRows[0]
    if (!resolvedBrandId) resolvedBrandId = post.brand_id || null
    const captions = parseJsonSafe(post.captions_json, {})
    baseTitle = post.title || 'Postingan Studio'
    baseCaption = captions.instagram_facebook || captions.youtube_linkedin || captions.x_threads || post.prompt || post.title
    baseDescription = captions.youtube_linkedin || baseCaption

    if (!resolvedProductLink && post.product_id) {
      const [prodRows] = await db.execute(
        `SELECT p.affiliate_url, p.product_url FROM brand_products p JOIN brands b ON b.id = p.brand_id WHERE p.id = ? AND b.user_id = ?`,
        [post.product_id, userId]
      )
      if (prodRows.length > 0) {
        resolvedProductLink = prodRows[0].affiliate_url || prodRows[0].product_url || ''
      }
    }
  }

  if (resolvedBrandId) {
    const [bRows] = await db.execute(`SELECT * FROM brands WHERE id = ? AND user_id = ?`, [resolvedBrandId, userId])
    if (bRows.length > 0) brand = bRows[0]
  }

  return {
    brandId: resolvedBrandId,
    brand,
    baseTitle,
    baseCaption,
    baseDescription,
    ctaText,
    productLink: resolvedProductLink,
  }
}

// ============================================================
// OMNICHANNEL PUBLISHER INTEGRATIONS (STATIC ROUTES FIRST)
// ============================================================

router.get('/integrations', async (req, res) => {
  try {
    const integrations = await getPublisherIntegrationsWithStatus(req.user.id)
    res.json({ integrations })
  } catch (err) {
    res.status(500).json({ error: 'Gagal memuat konfigurasi kanal publish: ' + err.message })
  }
})

router.put('/integrations/:provider', async (req, res) => {
  try {
    const { provider } = req.params
    if (!findIntegrationMeta(provider)) {
      return res.status(404).json({ error: `Kanal publisher "${provider}" tidak ditemukan` })
    }
    const integration = await savePublisherIntegration(provider, req.body || {}, req.user.id)
    res.json({ success: true, integration })
  } catch (err) {
    res.status(500).json({ error: 'Gagal menyimpan konfigurasi kanal: ' + err.message })
  }
})

router.delete('/integrations/:provider/key', async (req, res) => {
  try {
    const { provider } = req.params
    if (!findIntegrationMeta(provider)) {
      return res.status(404).json({ error: `Kanal publisher "${provider}" tidak ditemukan` })
    }
    const integration = await clearPublisherIntegrationKey(provider, req.user.id)
    res.json({ success: true, integration })
  } catch (err) {
    res.status(500).json({ error: 'Gagal menghapus kredensial kanal: ' + err.message })
  }
})

router.post('/integrations/:provider/test', async (req, res) => {
  try {
    const { provider } = req.params
    if (!findIntegrationMeta(provider)) {
      return res.status(404).json({ valid: false, message: `Kanal "${provider}" tidak ditemukan` })
    }
    const result = await testPublisherIntegration(provider, req.body || {}, req.user.id)
    res.json(result)
  } catch (err) {
    res.status(500).json({ valid: false, message: err.message })
  }
})

// ============================================================
// ANTI-SHADOWBAN PREVIEW & CAMPAIGN CREATION
// ============================================================

router.post('/preview-campaign', async (req, res) => {
  try {
    const {
      brandId = null,
      contentType = 'clip',
      clipId = null,
      postId = null,
      accountIds = [],
      startAt = null,
      staggerMinutes = 120,
      useJitter = true,
      useHashVariation = true,
      productLink = '',
      privacyStatus = 'public',
      baseTitle: titleOverride = '',
      baseCaption: captionOverride = '',
    } = req.body || {}

    const db = getDb()
    const deepseekKey = req.headers['x-deepseek-api-key'] || ''
    const ctx = await resolveContentContext({ brandId, contentType, clipId, postId, productLink, userId: req.user.id })

    let accounts = []
    if (Array.isArray(accountIds) && accountIds.length > 0) {
      const ph = accountIds.map(() => '?').join(',')
      const [rows] = await db.execute(
        `SELECT ba.* FROM brand_accounts ba JOIN brands b ON b.id = ba.brand_id WHERE ba.id IN (${ph}) AND b.user_id = ?`,
        [...accountIds, req.user.id]
      )
      const byId = new Map(rows.map((r) => [r.id, r]))
      accounts = accountIds.map((id) => byId.get(id)).filter(Boolean)
    } else if (ctx.brandId) {
      const [rows] = await db.execute(
        `SELECT * FROM brand_accounts WHERE brand_id = ? ORDER BY created_at ASC`,
        [ctx.brandId]
      )
      accounts = rows
    }

    if (accounts.length === 0) {
      return res.status(400).json({ error: 'Pilih minimal 1 akun target terlebih dahulu' })
    }

    const variations = await generateAccountVariations({
      baseTitle: (titleOverride || ctx.baseTitle || '').trim(),
      baseCaption: (captionOverride || ctx.baseCaption || '').trim(),
      baseDescription: ctx.baseDescription,
      ctaText: ctx.ctaText,
      productLink: ctx.productLink,
      brand: ctx.brand,
      accounts,
      deepseekKey,
    })

    const timestamps = computeStaggeredTimestamps({
      startAt: startAt ? new Date(startAt) : new Date(),
      count: accounts.length,
      staggerMinutes: Number(staggerMinutes) || 0,
      jitterMinutes: useJitter ? 15 : 0,
    })

    const integrationsMap = await getAllDecryptedIntegrationsMap(req.user.id)

    const items = accounts.map((acc, idx) => {
      const varItem = variations[idx]
      const channel = resolvePublisherChannel(acc.platform, acc, integrationsMap)
      return {
        brandId: acc.brand_id || ctx.brandId,
        brandAccountId: acc.id,
        accountName: acc.account_name,
        accountHandle: acc.account_handle || '',
        accountType: acc.account_type,
        platform: acc.platform,
        publisherChannel: channel,
        title: varItem.title,
        caption: varItem.caption,
        productLink: ctx.productLink,
        privacyStatus: ['public', 'unlisted', 'private'].includes(privacyStatus) ? privacyStatus : 'public',
        useHashVariation: contentType === 'clip' ? Boolean(useHashVariation) : false,
        scheduledAt: timestamps[idx].toISOString(),
      }
    })

    res.json({ items, productLink: ctx.productLink, usedAi: Boolean(deepseekKey) })
  } catch (err) {
    res.status(500).json({ error: 'Gagal membuat preview anti-shadowban: ' + err.message })
  }
})

router.get('/', async (req, res) => {
  try {
    const db = getDb()
    const { brandId, status, platform } = req.query

    let sql = `
      SELECT s.*,
             b.name AS brand_name,
             ba.account_name AS account_name,
             ba.account_handle AS account_handle,
             c.headline AS clip_headline,
             cp.title AS post_title
      FROM publish_schedules s
      LEFT JOIN brands b ON b.id = s.brand_id
      LEFT JOIN brand_accounts ba ON ba.id = s.brand_account_id
      LEFT JOIN clips c ON c.id = s.clip_id
      LEFT JOIN content_posts cp ON cp.id = s.post_id
    `
    const conditions = ['s.user_id = ?']
    const params = [req.user.id]

    if (brandId && brandId !== 'all') {
      conditions.push(`s.brand_id = ?`)
      params.push(brandId)
    }
    if (status && VALID_STATUSES.includes(status)) {
      conditions.push(`s.status = ?`)
      params.push(status)
    }
    if (platform && platform !== 'all') {
      conditions.push(`s.platform = ?`)
      params.push(platform)
    }

    if (conditions.length > 0) {
      sql += ` WHERE ` + conditions.join(' AND ')
    }
    sql += ` ORDER BY s.scheduled_at ASC, s.created_at DESC`

    const [rows] = await db.execute(sql, params)
    const schedules = rows.map(formatScheduleRow)

    const stats = {
      total: schedules.length,
      scheduled: schedules.filter((x) => x.status === 'scheduled').length,
      processing: schedules.filter((x) => x.status === 'processing').length,
      published: schedules.filter((x) => x.status === 'published').length,
      assistedReady: schedules.filter((x) => x.status === 'assisted_ready').length,
      failed: schedules.filter((x) => x.status === 'failed').length,
    }

    res.json({ schedules, stats })
  } catch (err) {
    res.status(500).json({ error: 'Gagal mengambil antrean publish: ' + err.message })
  }
})

router.post('/campaign', async (req, res) => {
  try {
    const {
      brandId = null,
      contentType = 'clip',
      clipId = null,
      postId = null,
      items: rawItems = null,
      accountIds = [],
      startAt = null,
      staggerMinutes = 120,
      useJitter = true,
      useHashVariation = true,
      productLink = '',
      privacyStatus = 'public',
    } = req.body || {}

    const safeContentType = contentType === 'post' ? 'post' : 'clip'
    if (safeContentType === 'clip' && !clipId) {
      return res.status(400).json({ error: 'clipId wajib diisi untuk campaign video' })
    }
    if (safeContentType === 'post' && !postId) {
      return res.status(400).json({ error: 'postId wajib diisi untuk campaign Carousel / Post' })
    }

    const db = getDb()
    const ctx = await resolveContentContext({ brandId, contentType: safeContentType, clipId, postId, productLink, userId: req.user.id })
    let itemsToCreate = Array.isArray(rawItems) ? rawItems : []

    if (itemsToCreate.length === 0) {
      if (!Array.isArray(accountIds) || accountIds.length === 0) {
        return res.status(400).json({ error: 'Minimal 1 akun target atau item jadwal wajib dipilih' })
      }
      const ph = accountIds.map(() => '?').join(',')
      const [accounts] = await db.execute(
        `SELECT ba.* FROM brand_accounts ba JOIN brands b ON b.id = ba.brand_id WHERE ba.id IN (${ph}) AND b.user_id = ?`,
        [...accountIds, req.user.id]
      )
      if (accounts.length === 0) {
        return res.status(400).json({ error: 'Akun target tidak ditemukan' })
      }

      const variations = await generateAccountVariations({
        baseTitle: ctx.baseTitle,
        baseCaption: ctx.baseCaption,
        baseDescription: ctx.baseDescription,
        ctaText: ctx.ctaText,
        productLink: ctx.productLink,
        brand: ctx.brand,
        accounts,
        deepseekKey: req.headers['x-deepseek-api-key'] || '',
      })
      const timestamps = computeStaggeredTimestamps({
        startAt: startAt ? new Date(startAt) : new Date(),
        count: accounts.length,
        staggerMinutes: Number(staggerMinutes) || 0,
        jitterMinutes: useJitter ? 15 : 0,
      })
      const integrationsMap = await getAllDecryptedIntegrationsMap(req.user.id)

      itemsToCreate = accounts.map((acc, idx) => ({
        brandId: acc.brand_id || ctx.brandId,
        brandAccountId: acc.id,
        platform: acc.platform,
        publisherChannel: resolvePublisherChannel(acc.platform, acc, integrationsMap),
        title: variations[idx].title,
        caption: variations[idx].caption,
        productLink: ctx.productLink,
        privacyStatus,
        useHashVariation: safeContentType === 'clip' ? Boolean(useHashVariation) : false,
        scheduledAt: timestamps[idx],
      }))
    }

    const createdIds = []
    for (const item of itemsToCreate) {
      const id = uuidv4()
      const parsedDate = item.scheduledAt instanceof Date ? item.scheduledAt : new Date(item.scheduledAt || Date.now())
      const scheduledAtDate = Number.isNaN(parsedDate.getTime()) ? new Date() : parsedDate
      const channel = VALID_CHANNELS.includes(item.publisherChannel) ? item.publisherChannel : 'assisted_pack'

      await db.execute(
        `INSERT INTO publish_schedules
          (id, user_id, brand_id, content_type, clip_id, post_id, brand_account_id, platform, publisher_channel,
           title, caption, product_link, privacy_status, use_hash_variation, scheduled_at, status)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'scheduled')`,
        [
          id,
          req.user.id,
          item.brandId || ctx.brandId || null,
          safeContentType,
          safeContentType === 'clip' ? Number(clipId) : null,
          safeContentType === 'post' ? String(postId) : null,
          item.brandAccountId || null,
          String(item.platform || 'other').toLowerCase(),
          channel,
          (item.title || ctx.baseTitle || '').slice(0, 250) || null,
          item.caption || ctx.baseCaption || '',
          item.productLink !== undefined ? (item.productLink || null) : (ctx.productLink || null),
          ['public', 'unlisted', 'private'].includes(item.privacyStatus) ? item.privacyStatus : 'public',
          safeContentType === 'clip' && item.useHashVariation ? 1 : 0,
          scheduledAtDate,
        ]
      )
      createdIds.push(id)
    }

    const schedules = []
    for (const id of createdIds) {
      const row = await fetchJoinedSchedule(id, req.user.id)
      if (row) schedules.push(formatScheduleRow(row))
    }

    res.status(201).json({ success: true, schedules })
  } catch (err) {
    res.status(500).json({ error: 'Gagal menyimpan antrean campaign: ' + err.message })
  }
})

// ============================================================
// SINGLE SCHEDULE ACTIONS & ASSISTED PACK (DYNAMIC /:scheduleId)
// ============================================================

router.get('/:scheduleId/assisted-pack', async (req, res) => {
  try {
    const db = getDb()
    const [rows] = await db.execute(`SELECT * FROM publish_schedules WHERE id = ?`, [req.params.scheduleId])
    if (rows.length === 0) {
      return res.status(404).json({ error: 'Jadwal tidak ditemukan' })
    }
    const schedule = rows[0]

    let clip = null
    if (schedule.clip_id) {
      const [cRows] = await db.execute(`SELECT * FROM clips WHERE id = ?`, [schedule.clip_id])
      clip = cRows[0] || null
    }
    let post = null
    if (schedule.post_id) {
      const [pRows] = await db.execute(`SELECT * FROM content_posts WHERE id = ?`, [schedule.post_id])
      post = pRows[0] || null
    }
    let brand = null
    if (schedule.brand_id) {
      const [bRows] = await db.execute(`SELECT * FROM brands WHERE id = ?`, [schedule.brand_id])
      brand = bRows[0] || null
    }
    let account = null
    if (schedule.brand_account_id) {
      const [aRows] = await db.execute(`SELECT * FROM brand_accounts WHERE id = ?`, [schedule.brand_account_id])
      account = aRows[0] || null
    }

    const pubHost = await getDecryptedIntegration('public_host', req.user.id)
    const pack = buildAssistedPack({
      schedule,
      clip,
      post,
      brand,
      account,
      publicBaseUrl: pubHost?.endpointUrl || '',
    })

    res.json({ pack })
  } catch (err) {
    res.status(500).json({ error: 'Gagal memuat Paket Assisted Publish: ' + err.message })
  }
})

router.get('/:scheduleId/variant-media', async (req, res) => {
  try {
    const db = getDb()
    const [rows] = await db.execute(`SELECT variant_media_path FROM publish_schedules WHERE id = ?`, [req.params.scheduleId])
    if (rows.length === 0 || !rows[0].variant_media_path) {
      return res.status(404).json({ error: 'File variasi media tidak ditemukan' })
    }
    const target = resolve(rows[0].variant_media_path)
    if (!target.startsWith(PUBLISH_VARIANTS_DIR) || !existsSync(target)) {
      return res.status(404).json({ error: 'Berkas fisik variasi tidak ditemukan' })
    }
    res.sendFile(target)
  } catch (err) {
    res.status(500).json({ error: err.message })
  }
})

router.put('/:scheduleId', async (req, res) => {
  try {
    const { scheduleId } = req.params
    const db = getDb()
    const [rows] = await db.execute(`SELECT * FROM publish_schedules WHERE id = ?`, [scheduleId])
    if (rows.length === 0) {
      return res.status(404).json({ error: 'Jadwal tidak ditemukan' })
    }
    const curr = rows[0]
    const nextTitle = req.body.title !== undefined ? String(req.body.title || '').trim() : curr.title
    const nextCaption = req.body.caption !== undefined ? String(req.body.caption || '') : curr.caption
    const nextLink = req.body.productLink !== undefined ? (String(req.body.productLink || '').trim() || null) : curr.product_link
    const nextChannel = req.body.publisherChannel && VALID_CHANNELS.includes(req.body.publisherChannel)
      ? req.body.publisherChannel
      : curr.publisher_channel
    const nextHashVar = req.body.useHashVariation !== undefined ? (req.body.useHashVariation ? 1 : 0) : curr.use_hash_variation
    const nextStatus = req.body.status && VALID_STATUSES.includes(req.body.status) ? req.body.status : curr.status

    let nextScheduledAt = curr.scheduled_at
    if (req.body.scheduledAt) {
      const parsed = new Date(req.body.scheduledAt)
      if (!Number.isNaN(parsed.getTime())) nextScheduledAt = parsed
    }

    await db.execute(
      `UPDATE publish_schedules
       SET title = ?, caption = ?, product_link = ?, publisher_channel = ?, use_hash_variation = ?, scheduled_at = ?, status = ?, updated_at = NOW()
       WHERE id = ?`,
      [nextTitle, nextCaption, nextLink, nextChannel, nextHashVar, nextScheduledAt, nextStatus, scheduleId]
    )

    const updated = await fetchJoinedSchedule(scheduleId, req.user.id)
    res.json({ schedule: formatScheduleRow(updated) })
  } catch (err) {
    res.status(500).json({ error: 'Gagal memperbarui jadwal: ' + err.message })
  }
})

router.post('/:scheduleId/run-now', async (req, res) => {
  try {
    const outcome = await runScheduleNow(req.params.scheduleId)
    const row = await fetchJoinedSchedule(req.params.scheduleId, req.user.id)
    const schedule = row ? formatScheduleRow(row) : null

    if (!outcome.ok) {
      return res.status(400).json({ success: false, error: outcome.error, schedule })
    }
    res.json({ success: true, schedule, result: outcome.result })
  } catch (err) {
    res.status(400).json({ success: false, error: err.message })
  }
})

router.post('/:scheduleId/send-telegram', async (req, res) => {
  try {
    const db = getDb()
    const [rows] = await db.execute(`SELECT * FROM publish_schedules WHERE id = ?`, [req.params.scheduleId])
    if (rows.length === 0) {
      return res.status(404).json({ error: 'Jadwal tidak ditemukan' })
    }
    const schedule = rows[0]

    const tgConfig = await getDecryptedIntegration('telegram', req.user.id)
    const botToken = tgConfig?.apiKey
    const chatId = (req.body?.chatId || tgConfig?.extraConfig?.chatId || '').trim()
    if (!botToken || !chatId) {
      return res.status(400).json({
        error: 'Telegram Bot Token atau Chat ID belum dikonfigurasi. Atur di menu Kalender Publish -> Pengaturan Kanal.',
      })
    }

    let clip = null
    let localVideoPath = null
    if (schedule.content_type === 'clip' && schedule.clip_id) {
      const [cRows] = await db.execute(`SELECT * FROM clips WHERE id = ?`, [schedule.clip_id])
      clip = cRows[0] || null
      localVideoPath = (schedule.variant_media_path && existsSync(schedule.variant_media_path))
        ? schedule.variant_media_path
        : clip?.video_path || null
    }

    let post = null
    const localImagePaths = []
    if (schedule.content_type === 'post' && schedule.post_id) {
      const [pRows] = await db.execute(`SELECT * FROM content_posts WHERE id = ?`, [schedule.post_id])
      post = pRows[0] || null
      const slides = parseJsonSafe(post?.slides_json, [])
      for (const s of Array.isArray(slides) ? slides : []) {
        if (s?.renderedPath && existsSync(s.renderedPath)) localImagePaths.push(s.renderedPath)
      }
    }

    let brand = null
    if (schedule.brand_id) {
      const [bRows] = await db.execute(`SELECT * FROM brands WHERE id = ?`, [schedule.brand_id])
      brand = bRows[0] || null
    }
    let account = null
    if (schedule.brand_account_id) {
      const [aRows] = await db.execute(`SELECT * FROM brand_accounts WHERE id = ?`, [schedule.brand_account_id])
      account = aRows[0] || null
    }

    const pubHost = await getDecryptedIntegration('public_host', req.user.id)
    const pack = buildAssistedPack({
      schedule,
      clip,
      post,
      brand,
      account,
      publicBaseUrl: pubHost?.endpointUrl || '',
    })

    const tgResult = await sendAssistedPackToTelegram({
      pack,
      localVideoPath,
      localImagePaths,
      botToken,
      chatId,
    })

    res.json({ success: true, ...tgResult })
  } catch (err) {
    res.status(500).json({ error: 'Gagal mengirim ke Telegram: ' + err.message })
  }
})

router.delete('/:scheduleId', async (req, res) => {
  try {
    const db = getDb()
    const [rows] = await db.execute(`SELECT variant_media_path FROM publish_schedules WHERE id = ?`, [req.params.scheduleId])
    if (rows.length === 0) {
      return res.status(404).json({ error: 'Jadwal tidak ditemukan' })
    }
    if (rows[0].variant_media_path) {
      cleanupVariantFile(rows[0].variant_media_path)
    }
    await db.execute(`DELETE FROM publish_schedules WHERE id = ?`, [req.params.scheduleId])
    res.json({ success: true, message: 'Jadwal publish berhasil dihapus' })
  } catch (err) {
    res.status(500).json({ error: 'Gagal menghapus jadwal: ' + err.message })
  }
})

export default router
