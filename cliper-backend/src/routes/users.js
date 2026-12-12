import { Router } from 'express'
import { v4 as uuidv4 } from 'uuid'
import { getDb } from '../db/index.js'
import { requireAdmin } from '../middleware/requireAuth.js'
import {
  hashPassword,
  validateCredentials,
  serializeUser,
  destroyUserSessions,
  findUserByEmail,
} from '../services/auth.js'

const router = Router()
router.use(requireAdmin)

async function countActiveAdmins() {
  const [rows] = await getDb().execute(
    `SELECT COUNT(*) AS total FROM users WHERE role = 'admin' AND status = 'active'`
  )
  return Number(rows[0]?.total || 0)
}

router.get('/', async (_req, res) => {
  try {
    const [rows] = await getDb().execute(
      `SELECT u.id, u.email, u.name, u.role, u.status, u.last_login_at, u.created_at,
              (SELECT COUNT(*) FROM brands b WHERE b.user_id = u.id) AS brand_count,
              (SELECT COUNT(*) FROM jobs j WHERE j.user_id = u.id) AS job_count
       FROM users u ORDER BY u.created_at ASC`
    )
    res.json({ users: rows.map((r) => ({ ...serializeUser(r), brandCount: Number(r.brand_count || 0), jobCount: Number(r.job_count || 0) })) })
  } catch (err) {
    res.status(500).json({ error: 'Gagal mengambil daftar user: ' + err.message })
  }
})

router.post('/', async (req, res) => {
  const { email, password, name, role } = req.body || {}
  const validationError = validateCredentials({ email, password, name })
  if (validationError) return res.status(400).json({ error: validationError })
  const finalRole = role === 'admin' ? 'admin' : 'user'

  try {
    const existing = await findUserByEmail(email)
    if (existing) return res.status(409).json({ error: 'Email sudah terdaftar' })

    const id = uuidv4()
    await getDb().execute(
      `INSERT INTO users (id, email, name, password_hash, role, status) VALUES (?, ?, ?, ?, ?, 'active')`,
      [id, String(email).trim().toLowerCase(), String(name).trim(), hashPassword(password), finalRole]
    )
    const [rows] = await getDb().execute(`SELECT * FROM users WHERE id = ?`, [id])
    res.status(201).json({ user: serializeUser(rows[0]) })
  } catch (err) {
    res.status(500).json({ error: 'Gagal membuat user: ' + err.message })
  }
})

router.patch('/:userId', async (req, res) => {
  const { userId } = req.params
  const { name, email, role, status } = req.body || {}

  try {
    const [rows] = await getDb().execute(`SELECT * FROM users WHERE id = ?`, [userId])
    const target = rows[0]
    if (!target) return res.status(404).json({ error: 'User tidak ditemukan' })

    if (email && String(email).trim().toLowerCase() !== target.email) {
      const existing = await findUserByEmail(email)
      if (existing && existing.id !== userId) return res.status(409).json({ error: 'Email sudah dipakai user lain' })
    }

    const nextRole = role === 'admin' || role === 'user' ? role : target.role
    const nextStatus = status === 'active' || status === 'disabled' ? status : target.status

    if (target.role === 'admin' && (nextRole !== 'admin' || nextStatus !== 'active')) {
      if ((await countActiveAdmins()) <= 1) {
        return res.status(400).json({ error: 'Tidak bisa menonaktifkan admin terakhir' })
      }
    }
    if (userId === req.user.id && nextStatus !== 'active') {
      return res.status(400).json({ error: 'Tidak bisa menonaktifkan akun sendiri' })
    }

    await getDb().execute(
      `UPDATE users SET name = ?, email = ?, role = ?, status = ? WHERE id = ?`,
      [
        name !== undefined ? String(name).trim() : target.name,
        email !== undefined ? String(email).trim().toLowerCase() : target.email,
        nextRole,
        nextStatus,
        userId,
      ]
    )
    if (nextStatus !== 'active') await destroyUserSessions(userId)

    const [updated] = await getDb().execute(`SELECT * FROM users WHERE id = ?`, [userId])
    res.json({ user: serializeUser(updated[0]) })
  } catch (err) {
    res.status(500).json({ error: 'Gagal memperbarui user: ' + err.message })
  }
})

router.post('/:userId/password', async (req, res) => {
  const { userId } = req.params
  const { newPassword } = req.body || {}
  if (String(newPassword || '').length < 8) {
    return res.status(400).json({ error: 'Password baru minimal 8 karakter' })
  }

  try {
    const [rows] = await getDb().execute(`SELECT id FROM users WHERE id = ?`, [userId])
    if (!rows[0]) return res.status(404).json({ error: 'User tidak ditemukan' })

    await getDb().execute(`UPDATE users SET password_hash = ? WHERE id = ?`, [hashPassword(newPassword), userId])
    await destroyUserSessions(userId)
    res.json({ success: true })
  } catch (err) {
    res.status(500).json({ error: 'Gagal mereset password: ' + err.message })
  }
})

router.delete('/:userId', async (req, res) => {
  const { userId } = req.params
  if (userId === req.user.id) return res.status(400).json({ error: 'Tidak bisa menghapus akun sendiri' })

  try {
    const [rows] = await getDb().execute(`SELECT * FROM users WHERE id = ?`, [userId])
    const target = rows[0]
    if (!target) return res.status(404).json({ error: 'User tidak ditemukan' })
    if (target.role === 'admin' && (await countActiveAdmins()) <= 1) {
      return res.status(400).json({ error: 'Tidak bisa menghapus admin terakhir' })
    }

    const [dataRows] = await getDb().execute(
      `SELECT
        (SELECT COUNT(*) FROM brands WHERE user_id = ?) AS brands,
        (SELECT COUNT(*) FROM jobs WHERE user_id = ?) AS jobs,
        (SELECT COUNT(*) FROM content_posts WHERE user_id = ?) AS posts,
        (SELECT COUNT(*) FROM assets WHERE user_id = ?) AS assets`,
      [userId, userId, userId, userId]
    )
    const data = dataRows[0] || {}
    if (Number(data.brands) + Number(data.jobs) + Number(data.posts) + Number(data.assets) > 0) {
      return res.status(409).json({ error: 'User masih memiliki workspace/data. Hapus datanya dulu sebelum menghapus akun.' })
    }

    await getDb().execute(`DELETE FROM users WHERE id = ?`, [userId])
    res.json({ success: true })
  } catch (err) {
    res.status(500).json({ error: 'Gagal menghapus user: ' + err.message })
  }
})

export default router
