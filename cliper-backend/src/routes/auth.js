import { Router } from 'express'
import axios from 'axios'
import { v4 as uuidv4 } from 'uuid'
import { createHmac, timingSafeEqual } from 'crypto'
import { getDb } from '../db/index.js'
import { encrypt } from '../services/encryption.js'
import { requireAdmin } from '../middleware/requireAuth.js'

const router = Router()

const STATE_SECRET = process.env.SESSION_SECRET || process.env.ENCRYPTION_KEY || 'cliper-oauth-state-dev-secret'

function stateSignature(payloadB64) {
  return createHmac('sha256', STATE_SECRET).update(payloadB64).digest('base64url')
}

function encodeOAuthState(payload) {
  const payloadB64 = Buffer.from(JSON.stringify(payload), 'utf-8').toString('base64url')
  return `${payloadB64}.${stateSignature(payloadB64)}`
}

function decodeOAuthState(stateStr) {
  const fallback = { session: 'default', userId: null, brandId: null, accountId: null, accountName: null, accountHandle: null, valid: false }
  if (!stateStr || typeof stateStr !== 'string') return fallback
  const [payloadB64, sig] = stateStr.split('.')
  if (!payloadB64 || !sig) return fallback
  const expected = stateSignature(payloadB64)
  const a = Buffer.from(sig)
  const b = Buffer.from(expected)
  if (a.length !== b.length || !timingSafeEqual(a, b)) return fallback
  try {
    const parsed = JSON.parse(Buffer.from(payloadB64, 'base64url').toString('utf-8'))
    if (!parsed || typeof parsed !== 'object') return fallback
    return {
      session: parsed.session || 'default',
      userId: parsed.userId || null,
      brandId: parsed.brandId || null,
      accountId: parsed.accountId || null,
      accountName: parsed.accountName || null,
      accountHandle: parsed.accountHandle || null,
      valid: true,
    }
  } catch {
    return fallback
  }
}

function frontendCallbackUrl(params) {
  const base = process.env.FRONTEND_URL || 'http://localhost:5173'
  return `${base}/auth/callback?${new URLSearchParams(params).toString()}`
}

// ========================
// CREDENTIAL HELPERS
// ========================

async function getGoogleCreds() {
  const envId = process.env.GOOGLE_CLIENT_ID
  const envSecret = process.env.GOOGLE_CLIENT_SECRET
  if (envId && envSecret) {
    return {
      clientId: envId,
      clientSecret: envSecret,
      redirectUri: process.env.GOOGLE_REDIRECT_URI || `http://localhost:${process.env.PORT || 3001}/api/auth/google/callback`,
    }
  }
  try {
    const db = getDb()
    const [rows] = await db.execute(`SELECT client_id, client_secret FROM app_credentials WHERE platform = 'google'`)
    if (rows.length > 0) {
      return {
        clientId: rows[0].client_id,
        clientSecret: rows[0].client_secret,
        redirectUri: `http://localhost:${process.env.PORT || 3001}/api/auth/google/callback`,
      }
    }
  } catch {}
  return null
}

async function getTikTokCreds() {
  const envKey = process.env.TIKTOK_CLIENT_KEY
  const envSecret = process.env.TIKTOK_CLIENT_SECRET
  if (envKey && envSecret) {
    return {
      clientKey: envKey,
      clientSecret: envSecret,
      redirectUri: process.env.TIKTOK_REDIRECT_URI || `http://localhost:${process.env.PORT || 3001}/api/auth/tiktok/callback`,
    }
  }
  try {
    const db = getDb()
    const [rows] = await db.execute(`SELECT client_id, client_secret FROM app_credentials WHERE platform = 'tiktok'`)
    if (rows.length > 0) {
      return {
        clientKey: rows[0].client_id,
        clientSecret: rows[0].client_secret,
        redirectUri: `http://localhost:${process.env.PORT || 3001}/api/auth/tiktok/callback`,
      }
    }
  } catch {}
  return null
}

async function upsertBrandOAuthAccount({ userId, brandId, accountId, platform, accountName, accountHandle, accessToken, refreshToken, expiresIn }) {
  const db = getDb()
  const [brandRows] = await db.execute(`SELECT id FROM brands WHERE id = ? AND user_id = ?`, [brandId, userId])
  if (brandRows.length === 0) return null

  const encRefresh = encrypt(refreshToken)
  const encAccess = accessToken ? encrypt(accessToken) : null
  const expiresAt = expiresIn ? new Date(Date.now() + Number(expiresIn) * 1000) : null

  if (accountId) {
    const [existing] = await db.execute(
      `SELECT id FROM brand_accounts WHERE id = ? AND brand_id = ?`,
      [accountId, brandId]
    )
    if (existing.length > 0) {
      await db.execute(
        `UPDATE brand_accounts
         SET encrypted_access_token = ?, encrypted_refresh_token = ?, token_expires_at = ?,
             status = 'connected', updated_at = NOW()
         WHERE id = ?`,
        [encAccess, encRefresh, expiresAt, accountId]
      )
      return accountId
    }
  }

  const newId = uuidv4()
  const defaultName = platform === 'youtube' ? 'YouTube Channel' : 'TikTok Account'
  await db.execute(
    `INSERT INTO brand_accounts
      (id, brand_id, platform, account_name, account_handle, account_type, encrypted_access_token, encrypted_refresh_token, token_expires_at, status)
     VALUES (?, ?, ?, ?, ?, 'social', ?, ?, ?, 'connected')`,
    [newId, brandId, platform, accountName || defaultName, accountHandle || null, encAccess, encRefresh, expiresAt]
  )
  return newId
}

// ========================
// CREDENTIAL MANAGEMENT
// ========================

router.get('/credentials-status', async (_req, res) => {
  try {
    const db = getDb()
    const [rows] = await db.execute(`SELECT platform FROM app_credentials`)
    const configured = {}
    for (const row of rows) {
      configured[row.platform] = true
    }
    res.json({
      googleConfigured: !!configured.google || !!(process.env.GOOGLE_CLIENT_ID && process.env.GOOGLE_CLIENT_SECRET),
      tiktokConfigured: !!configured.tiktok || !!(process.env.TIKTOK_CLIENT_KEY && process.env.TIKTOK_CLIENT_SECRET),
    })
  } catch (err) {
    res.status(500).json({ error: err.message })
  }
})

router.post('/credentials', requireAdmin, async (req, res) => {
  try {
    const { platform, clientId, clientSecret } = req.body
    if (!platform || !clientId || !clientSecret) {
      return res.status(400).json({ error: 'platform, clientId, dan clientSecret wajib diisi' })
    }
    if (!['google', 'tiktok'].includes(platform)) {
      return res.status(400).json({ error: 'Platform harus google atau tiktok' })
    }

    const db = getDb()
    await db.execute(
      `INSERT INTO app_credentials (platform, client_id, client_secret)
       VALUES (?, ?, ?)
       ON DUPLICATE KEY UPDATE client_id = VALUES(client_id), client_secret = VALUES(client_secret), updated_at = NOW()`,
      [platform, clientId, clientSecret]
    )

    res.json({ success: true, message: `Kredensial ${platform} berhasil disimpan` })
  } catch (err) {
    res.status(500).json({ error: err.message })
  }
})

// ========================
// GOOGLE / YOUTUBE OAUTH
// ========================

router.get('/google', async (req, res) => {
  const creds = await getGoogleCreds()
  if (!creds) {
    return res.json({
      error: 'KREDENSIAL_BELUM_DIKONFIGURASI',
      message: 'Google Client ID dan Client Secret belum dikonfigurasi. Silakan isi di halaman Integrasi Akun.',
    })
  }

  const state = encodeOAuthState({
    session: req.query.session || 'default',
    userId: req.user.id,
    brandId: req.query.brandId || null,
    accountId: req.query.accountId || null,
    accountName: req.query.accountName || null,
    accountHandle: req.query.accountHandle || null,
  })

  const url =
    'https://accounts.google.com/o/oauth2/v2/auth?' +
    new URLSearchParams({
      client_id: creds.clientId,
      redirect_uri: creds.redirectUri,
      response_type: 'code',
      scope: 'https://www.googleapis.com/auth/youtube.upload',
      access_type: 'offline',
      prompt: 'consent',
      state,
    }).toString()

  res.json({ redirectUrl: url })
})

router.get('/google/callback', async (req, res) => {
  try {
    const { code, state } = req.query
    const decoded = decodeOAuthState(state)
    if (!decoded.valid || !decoded.userId) {
      return res.redirect(frontendCallbackUrl({ platform: 'google', success: 'false', error: 'State OAuth tidak valid atau kedaluwarsa' }))
    }
    if (!code) {
      return res.redirect(frontendCallbackUrl({ platform: 'google', success: 'false', error: 'Kode otorisasi tidak ditemukan', brandId: decoded.brandId || '' }))
    }

    const creds = await getGoogleCreds()
    if (!creds) {
      return res.redirect(frontendCallbackUrl({ platform: 'google', success: 'false', error: 'Kredensial Google tidak ditemukan', brandId: decoded.brandId || '' }))
    }

    const tokenRes = await axios.post('https://oauth2.googleapis.com/token', null, {
      params: {
        code,
        client_id: creds.clientId,
        client_secret: creds.clientSecret,
        redirect_uri: creds.redirectUri,
        grant_type: 'authorization_code',
      },
      timeout: 15000,
    })

    const { refresh_token, access_token, expires_in } = tokenRes.data
    if (!refresh_token) {
      return res.redirect(frontendCallbackUrl({ platform: 'google', success: 'false', error: 'Tidak mendapatkan refresh_token', brandId: decoded.brandId || '' }))
    }

    const db = getDb()
    const encrypted = encrypt(refresh_token)

    // Backward-compatible legacy storage
    await db.execute(
      `INSERT INTO user_tokens (user_session_id, google_refresh_token)
       VALUES (?, ?)
       ON DUPLICATE KEY UPDATE google_refresh_token = VALUES(google_refresh_token), updated_at = NOW()`,
      [decoded.userId, encrypted]
    )

    // Multi-account brand storage
    if (decoded.brandId) {
      await upsertBrandOAuthAccount({
        userId: decoded.userId,
        brandId: decoded.brandId,
        accountId: decoded.accountId,
        platform: 'youtube',
        accountName: decoded.accountName,
        accountHandle: decoded.accountHandle,
        accessToken: access_token,
        refreshToken: refresh_token,
        expiresIn: expires_in,
      })
    }

    res.redirect(frontendCallbackUrl({ platform: 'google', success: 'true', brandId: decoded.brandId || '' }))
  } catch (err) {
    console.error('[Auth Google] Error:', err.response?.data || err.message)
    res.redirect(frontendCallbackUrl({ platform: 'google', success: 'false', error: err.message }))
  }
})

// ========================
// TIKTOK OAUTH
// ========================

router.get('/tiktok', async (req, res) => {
  const creds = await getTikTokCreds()
  if (!creds) {
    return res.json({
      error: 'KREDENSIAL_BELUM_DIKONFIGURASI',
      message: 'TikTok Client Key dan Client Secret belum dikonfigurasi. Silakan isi di halaman Integrasi Akun.',
    })
  }

  const state = encodeOAuthState({
    session: req.query.session || 'default',
    userId: req.user.id,
    brandId: req.query.brandId || null,
    accountId: req.query.accountId || null,
    accountName: req.query.accountName || null,
    accountHandle: req.query.accountHandle || null,
  })

  const url =
    'https://www.tiktok.com/v2/auth/authorize/?' +
    new URLSearchParams({
      client_key: creds.clientKey,
      redirect_uri: creds.redirectUri,
      response_type: 'code',
      scope: 'video.upload,video.publish',
      state,
    }).toString()

  res.json({ redirectUrl: url })
})

router.get('/tiktok/callback', async (req, res) => {
  try {
    const { code, state } = req.query
    const decoded = decodeOAuthState(state)
    if (!decoded.valid || !decoded.userId) {
      return res.redirect(frontendCallbackUrl({ platform: 'tiktok', success: 'false', error: 'State OAuth tidak valid atau kedaluwarsa' }))
    }
    if (!code) {
      return res.redirect(frontendCallbackUrl({ platform: 'tiktok', success: 'false', error: 'Kode otorisasi tidak ditemukan', brandId: decoded.brandId || '' }))
    }

    const creds = await getTikTokCreds()
    if (!creds) {
      return res.redirect(frontendCallbackUrl({ platform: 'tiktok', success: 'false', error: 'Kredensial TikTok tidak ditemukan', brandId: decoded.brandId || '' }))
    }

    const tokenRes = await axios.post(
      'https://open.tiktokapis.com/v2/oauth/token/',
      null,
      {
        params: {
          client_key: creds.clientKey,
          client_secret: creds.clientSecret,
          code,
          redirect_uri: creds.redirectUri,
          grant_type: 'authorization_code',
        },
        headers: {
          'Content-Type': 'application/x-www-form-urlencoded',
          'Cache-Control': 'no-cache',
        },
        timeout: 15000,
      }
    )

    const { refresh_token, access_token, expires_in } = tokenRes.data
    if (!refresh_token) {
      return res.redirect(frontendCallbackUrl({ platform: 'tiktok', success: 'false', error: 'Tidak mendapatkan refresh_token', brandId: decoded.brandId || '' }))
    }

    const db = getDb()
    const encrypted = encrypt(refresh_token)

    // Backward-compatible legacy storage
    await db.execute(
      `INSERT INTO user_tokens (user_session_id, tiktok_refresh_token)
       VALUES (?, ?)
       ON DUPLICATE KEY UPDATE tiktok_refresh_token = VALUES(tiktok_refresh_token), updated_at = NOW()`,
      [decoded.userId, encrypted]
    )

    // Multi-account brand storage
    if (decoded.brandId) {
      await upsertBrandOAuthAccount({
        userId: decoded.userId,
        brandId: decoded.brandId,
        accountId: decoded.accountId,
        platform: 'tiktok',
        accountName: decoded.accountName,
        accountHandle: decoded.accountHandle,
        accessToken: access_token,
        refreshToken: refresh_token,
        expiresIn: expires_in,
      })
    }

    res.redirect(frontendCallbackUrl({ platform: 'tiktok', success: 'true', brandId: decoded.brandId || '' }))
  } catch (err) {
    console.error('[Auth TikTok] Error:', err.response?.data || err.message)
    res.redirect(frontendCallbackUrl({ platform: 'tiktok', success: 'false', error: err.message }))
  }
})

// ========================
// CHECK AUTH STATUS
// ========================

router.get('/status', async (req, res) => {
  try {
    const brandId = req.query.brandId || null
    const db = getDb()

    const [legacyRows] = await db.execute(
      `SELECT google_refresh_token IS NOT NULL as google_linked,
              tiktok_refresh_token IS NOT NULL as tiktok_linked
       FROM user_tokens WHERE user_session_id = ?`,
      [req.user.id]
    )

    let accountRows = []
    if (brandId) {
      const [rows] = await db.execute(
        `SELECT ba.id, ba.brand_id, ba.platform, ba.account_name, ba.account_handle, ba.account_type, ba.status,
                (ba.encrypted_refresh_token IS NOT NULL) AS has_token, ba.created_at
         FROM brand_accounts ba
         JOIN brands b ON b.id = ba.brand_id
         WHERE ba.brand_id = ? AND b.user_id = ? AND ba.status = 'connected'
         ORDER BY ba.created_at DESC`,
        [brandId, req.user.id]
      )
      accountRows = rows
    } else {
      const [rows] = await db.execute(
        `SELECT ba.id, ba.brand_id, b.name AS brand_name, ba.platform, ba.account_name,
                ba.account_handle, ba.account_type, ba.status,
                (ba.encrypted_refresh_token IS NOT NULL) AS has_token, ba.created_at
         FROM brand_accounts ba
         JOIN brands b ON b.id = ba.brand_id
         WHERE b.user_id = ? AND ba.status = 'connected'
         ORDER BY ba.created_at DESC`,
        [req.user.id]
      )
      accountRows = rows
    }

    const hasBrandYoutube = accountRows.some((a) => a.platform === 'youtube' && a.has_token)
    const hasBrandTiktok = accountRows.some((a) => a.platform === 'tiktok' && a.has_token)
    const legacyGoogle = legacyRows.length > 0 && !!legacyRows[0].google_linked
    const legacyTiktok = legacyRows.length > 0 && !!legacyRows[0].tiktok_linked

    res.json({
      googleLinked: brandId ? hasBrandYoutube : (hasBrandYoutube || legacyGoogle),
      tiktokLinked: brandId ? hasBrandTiktok : (hasBrandTiktok || legacyTiktok),
      legacyGoogleLinked: legacyGoogle,
      legacyTiktokLinked: legacyTiktok,
      accounts: accountRows.map((a) => ({
        id: a.id,
        brandId: a.brand_id,
        brandName: a.brand_name || null,
        platform: a.platform,
        accountName: a.account_name,
        accountHandle: a.account_handle || '',
        status: a.status,
        hasToken: Boolean(a.has_token),
        createdAt: a.created_at,
      })),
    })
  } catch (err) {
    console.error('[Auth Status] Error:', err.message)
    res.status(500).json({ error: err.message })
  }
})

export default router
