import 'dotenv/config'
import express from 'express'
import cors from 'cors'
import { execSync } from 'child_process'
import { existsSync } from 'fs'
import { join, dirname, resolve } from 'path'
import { fileURLToPath } from 'url'
import { initDb } from './db/index.js'
import { authenticate } from './middleware/requireAuth.js'
import { startCleanupJob } from './services/cleanup.js'
import { startPublishScheduler } from './services/scheduler.js'
import { seedSystemStyles } from './services/style_seeder.js'
import processRouter from './routes/process.js'
import jobsRouter from './routes/jobs.js'
import testKeyRouter from './routes/testKey.js'
import cookiesRouter from './routes/cookies.js'
import authRouter from './routes/auth.js'
import publishRouter from './routes/publish.js'
import brandsRouter from './routes/brands.js'
import stylesRouter from './routes/styles.js'
import enginesRouter from './routes/engines.js'
import studioRouter from './routes/studio.js'
import postsRouter from './routes/posts.js'
import assetsRouter from './routes/assets.js'
import schedulesRouter from './routes/schedules.js'
import voicesRouter from './routes/voices.js'
import sessionRouter from './routes/session.js'
import usersRouter from './routes/users.js'

const __dirname = dirname(fileURLToPath(import.meta.url))
const PORT = parseInt(process.env.PORT) || 3001

function checkDependency(name, cmd) {
  try {
    const arg = cmd === 'ffmpeg' ? '-version' : '--version'
    execSync(`${cmd} ${arg}`, { stdio: 'ignore', timeout: 5000 })
    return true
  } catch {
    return false
  }
}

async function main() {
  console.log('[Check] Memeriksa dependensi sistem...')

  const ffmpegOk = checkDependency('ffmpeg', 'ffmpeg')
  const ytdlpOk = checkDependency('yt-dlp', 'yt-dlp')

  if (!ffmpegOk) console.warn('[WARN] FFmpeg tidak ditemukan. Install: winget install FFmpeg')
  else console.log('[OK] FFmpeg tersedia')

  if (!ytdlpOk) console.warn('[WARN] yt-dlp tidak ditemukan. Install: winget install yt-dlp')
  else console.log('[OK] yt-dlp tersedia')

  await initDb()
  console.log('[DB] Database siap')

  await seedSystemStyles({ waitForPreviews: false })
  console.log('[Styles] Preset Style Library siap')

  const app = express()

  if (process.env.TRUST_PROXY === 'true') app.set('trust proxy', 1)

  if (process.env.CORS_ORIGIN) {
    app.use(cors({ origin: process.env.CORS_ORIGIN.split(',').map((s) => s.trim()), credentials: true }))
  }

  app.use((req, res, next) => {
    res.setHeader('X-Content-Type-Options', 'nosniff')
    res.setHeader('X-Frame-Options', 'SAMEORIGIN')
    res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin')
    next()
  })
  app.use(express.json({ limit: '20mb' }))

  // Attach session user to every API request, then gate everything except the public routes.
  app.use('/api', authenticate)
  app.use('/api', (req, res, next) => {
    if (req.method === 'GET' && req.path === '/health') return res.json({ ok: true })
    const publicRoutes = new Set([
      'POST /session/login',
      'POST /session/setup',
      'GET /session/bootstrap',
      'GET /auth/google/callback',
      'GET /auth/tiktok/callback',
    ])
    if (publicRoutes.has(`${req.method} ${req.path}`)) return next()
    if (!req.user) return res.status(401).json({ error: 'Silakan login terlebih dahulu' })
    next()
  })

  app.use('/api/session', sessionRouter)
  app.use('/api/users', usersRouter)
  app.use('/api/cookies', cookiesRouter)
  app.use('/api/test-key', testKeyRouter)
  app.use('/api/process', processRouter)
  app.use('/api/jobs', jobsRouter)
  app.use('/api/auth', authRouter)
  app.use('/api/publish', publishRouter)
  app.use('/api/brands', brandsRouter)
  app.use('/api/styles', stylesRouter)
  app.use('/api/engines', enginesRouter)
  app.use('/api/studio', studioRouter)
  app.use('/api/posts', postsRouter)
  app.use('/api/assets', assetsRouter)
  app.use('/api/schedules', schedulesRouter)
  app.use('/api/voices', voicesRouter)

  // Serve the built frontend (same origin as API) when available.
  const distDir = resolve(__dirname, '..', '..', 'cliper-frontend', 'dist')
  if (existsSync(distDir)) {
    app.use(express.static(distDir, { index: false }))
    app.use((req, res, next) => {
      if (req.method !== 'GET' || req.path.startsWith('/api')) return next()
      res.sendFile(join(distDir, 'index.html'))
    })
  }

  app.use((err, _req, res, _next) => {
    console.error('[Error]', err)
    res.status(500).json({ error: err.message || 'Terjadi kesalahan server' })
  })

  startCleanupJob()
  startPublishScheduler()

  app.listen(PORT, () => {
    console.log(`[Server] Berjalan di http://localhost:${PORT}`)
    console.log(`[Server] Endpoints:`)
    console.log(`  POST /api/process/youtube`)
    console.log(`  POST /api/process/upload`)
    console.log(`  GET  /api/jobs/:id/status`)
    console.log(`  GET  /api/jobs/:id/result`)
    console.log(`  GET  /api/jobs/:id/download/:clip`)
    console.log(`  GET  /api/jobs/:id/thumbnail/:clip`)
    console.log(`  GET  /api/cookies`)
    console.log(`  POST /api/cookies`)
    console.log(`  POST /api/test-key/openai`)
    console.log(`  POST /api/test-key/deepseek`)
    console.log(`  GET  /api/auth/google`)
    console.log(`  GET  /api/auth/google/callback`)
    console.log(`  GET  /api/auth/tiktok`)
    console.log(`  GET  /api/auth/tiktok/callback`)
    console.log(`  GET  /api/auth/status`)
    console.log(`  POST /api/publish/share`)
    console.log(`  GET  /api/publish/status/:clipId`)
    console.log(`  GET  /api/publish/progress/:clipId`)
    console.log(`  GET  /api/publish/history`)
    console.log(`  GET/POST /api/brands`)
    console.log(`  GET/PUT/DELETE /api/brands/:brandId`)
    console.log(`  GET/POST /api/brands/:brandId/accounts`)
    console.log(`  GET/POST /api/brands/:brandId/products`)
    console.log(`  GET/POST /api/styles`)
    console.log(`  GET/PUT/DELETE /api/styles/:styleId`)
    console.log(`  GET /api/engines & PUT /api/engines/:provider`)
    console.log(`  POST /api/studio/storyboard & GET/PUT/POST /api/studio/:jobId`)
    console.log(`  GET/POST /api/posts & GET/PUT/DELETE/POST /api/posts/:postId`)
    console.log(`  GET/POST/DELETE /api/assets & /api/assets/stock/*`)
    console.log(`  GET/POST/PUT/DELETE /api/schedules & /api/schedules/integrations/*`)
  })
}

main().catch((err) => {
  console.error('[Fatal]', err)
  process.exit(1)
})
