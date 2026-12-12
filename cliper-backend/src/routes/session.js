import { Router } from 'express'
import { v4 as uuidv4 } from 'uuid'
import { getDb } from '../db/index.js'
import { requireAuth } from '../middleware/requireAuth.js'
import {
  createSession,
  setSessionCookie,
  clearSessionCookie,
  destroySession,
  destroyUserSessions,
  countUsers,
  findUserByEmail,
  verifyPassword,
  hashPassword,
  validateCredentials,
  serializeUser,
  claimLegacyData,
  purgeExpiredSessions,
} from '../services/auth.js'

const router = Router()

// ---- Login brute-force guard (single-process, in-memory) ----
const attempts = new Map()
const WINDOW_MS = 15 * 60 * 1000
const MAX_ATTEMPTS = 10

function clientIp(req) {
  return String(req.headers['x-forwarded-for'] || req.ip || 'unknown').split(',')[0].trim()
}

function isRateLimited(req) {
  const key = clientIp(req)
  const now = Date.now()
  const entry = attempts.get(key)
  if (!entry || now > entry.resetAt) {
    attempts.set(key, { count: 0, resetAt: now + WINDOW_MS })
    return false
  }
  return entry.count >= MAX_ATTEMPTS
}

function noteFailure(req) {
  const key = clientIp(req)
  const now = Date.now()
  const entry = attempts.get(key) || { count: 0, resetAt: now + WINDOW_MS }
  entry.count += 1
  attempts.set(key, entry)
}

function clearFailures(req) {
  attempts.delete(clientIp(req))
}

setInterval(() => {
  const now = Date.now()
  for (const [key, entry] of attempts.entries()) {
    if (now > entry.resetAt) attempts.delete(key)
  }
}, WINDOW_MS).unref()

router.get('/bootstrap', async (_req, res) => {
  try {
    const total = await countUsers()
    res.json({ needsSetup: total === 0 })
  } catch (err) {
    res.status(500).json({ error: 'Gagal memeriksa status setup: ' + err.message })
  }
})

router.post('/setup', async (req, res) => {
  const { email, password, name } = req.body || {}
  const validationError = validateCredentials({ email, password, name })
  if (validationError) return res.status(400).json({ error: validationError })

  const db = getDb()
  let lockAcquired = false
  try {
    const [lockRows] = await db.execute(`SELECT GET_LOCK('cliper_auth_setup', 5) AS ok`)
    lockAcquired = Number(lockRows[0]?.ok) === 1
    if (!lockAcquired) return res.status(503).json({ error: 'Server sibuk, coba lagi' })

    if ((await countUsers()) > 0) {
      return res.status(409).json({ error: 'Akun admin sudah ada. Silakan login.' })
    }

    const userId = uuidv4()
    await db.execute(
      `INSERT INTO users (id, email, name, password_hash, role, status) VALUES (?, ?, ?, ?, 'admin', 'active')`,
      [userId, String(email).trim().toLowerCase(), String(name || 'Admin').trim(), hashPassword(password)]
    )
    await claimLegacyData(userId)

    const token = await createSession(userId, req)
    setSessionCookie(res, token)
    purgeExpiredSessions().catch(() => {})

    const user = await findUserByEmail(email)
    res.json({ user: serializeUser(user) })
  } catch (err) {
    res.status(500).json({ error: 'Gagal membuat akun admin: ' + err.message })
  } finally {
    if (lockAcquired) {
      try { await db.execute(`SELECT RELEASE_LOCK('cliper_auth_setup')`) } catch {}
    }
  }
})

router.post('/login', async (req, res) => {
  const { email, password } = req.body || {}
  if (!email || !password) return res.status(400).json({ error: 'Email dan password wajib diisi' })
  if (isRateLimited(req)) {
    return res.status(429).json({ error: 'Terlalu banyak percobaan login. Coba lagi dalam 15 menit.' })
  }

  try {
    if ((await countUsers()) === 0) {
      return res.status(409).json({ error: 'Belum ada akun. Lakukan setup admin terlebih dahulu.', needsSetup: true })
    }

    const user = await findUserByEmail(email)
    if (!user || user.status !== 'active' || !verifyPassword(password, user.password_hash)) {
      noteFailure(req)
      return res.status(401).json({ error: 'Email atau password salah' })
    }

    clearFailures(req)
    const token = await createSession(user.id, req)
    setSessionCookie(res, token)
    await getDb().execute(`UPDATE users SET last_login_at = NOW() WHERE id = ?`, [user.id])
    purgeExpiredSessions().catch(() => {})

    res.json({ user: serializeUser({ ...user, last_login_at: new Date() }) })
  } catch (err) {
    res.status(500).json({ error: 'Gagal login: ' + err.message })
  }
})

router.post('/logout', requireAuth, async (req, res) => {
  try {
    await destroySession(req.sessionToken)
    clearSessionCookie(res)
    res.json({ success: true })
  } catch (err) {
    res.status(500).json({ error: 'Gagal logout: ' + err.message })
  }
})

router.get('/me', requireAuth, (req, res) => {
  res.json({ user: req.user })
})

router.post('/password', requireAuth, async (req, res) => {
  const { currentPassword, newPassword } = req.body || {}
  if (!currentPassword || !newPassword) {
    return res.status(400).json({ error: 'Password lama dan baru wajib diisi' })
  }
  if (String(newPassword).length < 8) {
    return res.status(400).json({ error: 'Password baru minimal 8 karakter' })
  }

  try {
    const [rows] = await getDb().execute(`SELECT * FROM users WHERE id = ?`, [req.user.id])
    const row = rows[0]
    if (!row || !verifyPassword(currentPassword, row.password_hash)) {
      return res.status(400).json({ error: 'Password lama salah' })
    }
    await getDb().execute(`UPDATE users SET password_hash = ? WHERE id = ?`, [hashPassword(newPassword), req.user.id])
    await destroyUserSessions(req.user.id, req.sessionToken)
    res.json({ success: true })
  } catch (err) {
    res.status(500).json({ error: 'Gagal mengganti password: ' + err.message })
  }
})

export default router
