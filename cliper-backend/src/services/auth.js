import crypto from 'crypto'
import { getDb } from '../db/index.js'

export const SESSION_COOKIE = 'cliper_session'
export const SESSION_TTL_DAYS = Math.max(1, parseInt(process.env.SESSION_TTL_DAYS) || 30)

const SCRYPT_KEYLEN = 64

export function hashPassword(password) {
  const salt = crypto.randomBytes(16).toString('hex')
  const derived = crypto.scryptSync(String(password), salt, SCRYPT_KEYLEN).toString('hex')
  return `scrypt$${salt}$${derived}`
}

export function verifyPassword(password, stored) {
  try {
    const [scheme, salt, expectedHex] = String(stored || '').split('$')
    if (scheme !== 'scrypt' || !salt || !expectedHex) return false
    const actual = crypto.scryptSync(String(password), salt, SCRYPT_KEYLEN)
    const expected = Buffer.from(expectedHex, 'hex')
    return actual.length === expected.length && crypto.timingSafeEqual(actual, expected)
  } catch {
    return false
  }
}

export function hashToken(token) {
  return crypto.createHash('sha256').update(String(token)).digest('hex')
}

export function parseCookies(header = '') {
  const out = {}
  for (const part of String(header).split(';')) {
    const idx = part.indexOf('=')
    if (idx < 0) continue
    const key = part.slice(0, idx).trim()
    if (!key) continue
    try {
      out[key] = decodeURIComponent(part.slice(idx + 1).trim())
    } catch {
      out[key] = part.slice(idx + 1).trim()
    }
  }
  return out
}

export function getSessionToken(req) {
  return parseCookies(req.headers.cookie || '')[SESSION_COOKIE] || ''
}

function cookieFlags() {
  const secure = process.env.COOKIE_SECURE === 'true'
  return `Path=/; HttpOnly; SameSite=Lax${secure ? '; Secure' : ''}`
}

export function setSessionCookie(res, token) {
  res.setHeader(
    'Set-Cookie',
    `${SESSION_COOKIE}=${encodeURIComponent(token)}; ${cookieFlags()}; Max-Age=${SESSION_TTL_DAYS * 86400}`
  )
}

export function clearSessionCookie(res) {
  res.setHeader('Set-Cookie', `${SESSION_COOKIE}=; ${cookieFlags()}; Max-Age=0`)
}

export function serializeUser(row) {
  if (!row) return null
  return {
    id: row.id,
    email: row.email,
    name: row.name,
    role: row.role,
    status: row.status,
    lastLoginAt: row.last_login_at || null,
    createdAt: row.created_at || null,
  }
}

export async function countUsers() {
  const db = getDb()
  const [rows] = await db.execute(`SELECT COUNT(*) AS total FROM users`)
  return Number(rows[0]?.total || 0)
}

export async function findUserByEmail(email) {
  const db = getDb()
  const [rows] = await db.execute(`SELECT * FROM users WHERE email = ? LIMIT 1`, [String(email || '').trim().toLowerCase()])
  return rows[0] || null
}

export async function createSession(userId, req = {}) {
  const db = getDb()
  const token = crypto.randomBytes(32).toString('base64url')
  const expiresAt = new Date(Date.now() + SESSION_TTL_DAYS * 86400000)
  const userAgent = String(req.headers?.['user-agent'] || '').slice(0, 255) || null
  const ip = String(req.headers?.['x-forwarded-for'] || req.ip || '').split(',')[0].trim().slice(0, 64) || null

  await db.execute(
    `INSERT INTO sessions (token_hash, user_id, expires_at, user_agent, ip) VALUES (?, ?, ?, ?, ?)`,
    [hashToken(token), userId, expiresAt, userAgent, ip]
  )
  return token
}

export async function getSessionUser(token) {
  if (!token) return null
  const db = getDb()
  const [rows] = await db.execute(
    `SELECT u.* FROM sessions s
     JOIN users u ON u.id = s.user_id
     WHERE s.token_hash = ? AND s.expires_at > NOW() AND u.status = 'active'
     LIMIT 1`,
    [hashToken(token)]
  )
  return rows[0] || null
}

export async function destroySession(token) {
  if (!token) return
  const db = getDb()
  await db.execute(`DELETE FROM sessions WHERE token_hash = ?`, [hashToken(token)])
}

export async function destroyUserSessions(userId, exceptToken = '') {
  const db = getDb()
  if (exceptToken) {
    await db.execute(`DELETE FROM sessions WHERE user_id = ? AND token_hash <> ?`, [userId, hashToken(exceptToken)])
  } else {
    await db.execute(`DELETE FROM sessions WHERE user_id = ?`, [userId])
  }
}

export async function purgeExpiredSessions() {
  const db = getDb()
  await db.execute(`DELETE FROM sessions WHERE expires_at < NOW()`)
}

export async function claimLegacyData(userId) {
  const db = getDb()
  const ownedTables = ['brands', 'jobs', 'content_posts', 'assets', 'publish_schedules', 'voice_profiles', 'user_tokens']
  for (const table of ownedTables) {
    await db.execute(`UPDATE ${table} SET user_id = ? WHERE user_id IS NULL`, [userId])
  }
  const configTables = ['video_engine_configs', 'publisher_integrations', 'voice_provider_configs']
  for (const table of configTables) {
    await db.execute(`UPDATE ${table} SET user_id = ? WHERE user_id = '__legacy__'`, [userId])
  }
}

export function validateCredentials({ email, password, name }) {
  const cleanEmail = String(email || '').trim().toLowerCase()
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) return 'Email tidak valid'
  if (String(password || '').length < 8) return 'Password minimal 8 karakter'
  if (name !== undefined && !String(name || '').trim()) return 'Nama wajib diisi'
  return null
}
