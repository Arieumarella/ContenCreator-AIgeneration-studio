import { getSessionToken, getSessionUser, serializeUser } from '../services/auth.js'

/**
 * Attaches req.user when a valid session cookie is present.
 * Never rejects on its own - public routes stay reachable.
 */
export async function authenticate(req, _res, next) {
  try {
    const token = getSessionToken(req)
    req.sessionToken = token
    const row = token ? await getSessionUser(token) : null
    req.userRow = row || null
    req.user = serializeUser(row)
  } catch (err) {
    console.error('[Auth] Gagal memvalidasi sesi:', err.message)
    req.userRow = null
    req.user = null
  }
  next()
}

export function requireAuth(req, res, next) {
  if (!req.user) {
    return res.status(401).json({ error: 'Silakan login terlebih dahulu' })
  }
  next()
}

export function requireAdmin(req, res, next) {
  if (!req.user) {
    return res.status(401).json({ error: 'Silakan login terlebih dahulu' })
  }
  if (req.user.role !== 'admin') {
    return res.status(403).json({ error: 'Akses hanya untuk admin' })
  }
  next()
}
