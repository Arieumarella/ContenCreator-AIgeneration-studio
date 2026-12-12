import { Router } from 'express'
import { writeFileSync, existsSync, readFileSync, mkdirSync } from 'fs'
import { dirname } from 'path'
import { cookiesPath } from '../services/youtube.js'

const router = Router()

router.get('/', (req, res) => {
  const path = cookiesPath(req.user.id)
  if (!existsSync(path)) {
    return res.json({ exists: false })
  }
  const size = readFileSync(path).length
  res.json({ exists: true, size })
})

router.post('/', async (req, res, next) => {
  try {
    const { content } = req.body
    if (!content || typeof content !== 'string') {
      return res.status(400).json({ error: 'Konten cookies tidak boleh kosong' })
    }

    const path = cookiesPath(req.user.id)
    mkdirSync(dirname(path), { recursive: true })
    writeFileSync(path, content.trim(), 'utf-8')
    console.log('[Cookies] Disimpan', path)

    res.json({ success: true, message: 'cookies.txt berhasil disimpan' })
  } catch (err) {
    next(err)
  }
})

export default router
