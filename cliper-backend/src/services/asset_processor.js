import { join, resolve } from 'path'
import { existsSync, mkdirSync, readFileSync, readdirSync, renameSync, unlinkSync, rmSync } from 'fs'
import { execSync, spawn } from 'child_process'
import sharp from 'sharp'
import { getDocument } from 'pdfjs-dist/legacy/build/pdf.mjs'
import { getAudioDuration } from './transcription.js'
import {
  ASSETS_UPLOAD_ROOT,
  ASSETS_THUMBS_DIR,
  ASSETS_PAGES_DIR,
} from '../middleware/upload.js'

const MAX_PDF_RENDER_PAGES = 12
const MAX_EXTRACTED_TEXT_CHARS = 250000

let cachedPdfRasterizer = null

function escapeXml(str) {
  return String(str || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;')
}

function wrapTextLines(text, maxChars = 40, maxLines = 15) {
  const paragraphs = String(text || '').split(/\r?\n/)
  const lines = []
  for (const para of paragraphs) {
    const words = para.trim().split(/\s+/).filter(Boolean)
    if (words.length === 0) {
      if (lines.length > 0 && lines.length < maxLines) lines.push('')
      continue
    }
    let curr = ''
    for (const w of words) {
      if ((curr + ' ' + w).trim().length <= maxChars) {
        curr = (curr + ' ' + w).trim()
      } else {
        if (curr) lines.push(curr)
        curr = w
        if (lines.length >= maxLines) break
      }
    }
    if (curr && lines.length < maxLines) lines.push(curr)
    if (lines.length >= maxLines) break
  }
  return lines
}

function spawnCommand(cmd, args) {
  return new Promise((resolvePromise, rejectPromise) => {
    const proc = spawn(cmd, args)
    let stderr = ''
    let stdout = ''
    proc.stdout?.on('data', (d) => { stdout += d.toString() })
    proc.stderr?.on('data', (d) => { stderr += d.toString() })
    proc.on('close', (code) => {
      if (code === 0) resolvePromise({ stdout, stderr })
      else rejectPromise(new Error(`${cmd} exited with code ${code}: ${stderr.slice(-300)}`))
    })
    proc.on('error', rejectPromise)
  })
}

function probeVideoDimensions(filePath) {
  return new Promise((resolvePromise) => {
    const proc = spawn('ffprobe', [
      '-v', 'error',
      '-select_streams', 'v:0',
      '-show_entries', 'stream=width,height',
      '-of', 'csv=s=x:p=0',
      filePath,
    ])
    let stdout = ''
    proc.stdout.on('data', (d) => { stdout += d.toString() })
    proc.on('close', (code) => {
      if (code === 0) {
        const parts = stdout.trim().split('x').map((n) => parseInt(n, 10))
        if (parts.length === 2 && Number.isFinite(parts[0]) && Number.isFinite(parts[1])) {
          return resolvePromise({ width: parts[0], height: parts[1] })
        }
      }
      resolvePromise({ width: null, height: null })
    })
    proc.on('error', () => resolvePromise({ width: null, height: null }))
  })
}

function detectPdfRasterizer() {
  if (cachedPdfRasterizer) return cachedPdfRasterizer
  try {
    execSync('pdftoppm -v', { stdio: 'ignore', timeout: 3000 })
    cachedPdfRasterizer = 'pdftoppm'
    return cachedPdfRasterizer
  } catch {}
  try {
    execSync('python -c "import fitz"', { stdio: 'ignore', timeout: 4000 })
    cachedPdfRasterizer = 'pymupdf'
    return cachedPdfRasterizer
  } catch {}
  cachedPdfRasterizer = 'sharp_card'
  return cachedPdfRasterizer
}

/**
 * Detect logical workspace asset type from MIME type or filename extension.
 */
export function detectWorkspaceAssetType(mimeType = '', originalName = '') {
  const mime = String(mimeType || '').toLowerCase()
  const ext = (String(originalName || '').toLowerCase().match(/\.\w+$/)?.[0] || '')

  if (mime === 'application/pdf' || ext === '.pdf') return 'pdf'
  if (mime.startsWith('text/') || ext === '.txt' || ext === '.md') return 'text'
  if (mime.startsWith('video/') || ['.mp4', '.mov', '.mkv', '.webm'].includes(ext)) return 'video'
  if (mime.startsWith('audio/') || ['.mp3', '.wav', '.m4a'].includes(ext)) return 'audio'
  return 'image'
}

/**
 * Render a clean document visual slide via Sharp SVG (1080x1350) when Poppler/PyMuPDF is absent
 * or for quick thumbnail previews of text/markdown files.
 */
async function renderDocumentSlideCard({
  outputPath,
  title,
  pageNumber,
  totalPages,
  bodyText,
  width = 1080,
  height = 1350,
}) {
  const padX = Math.round(width * 0.08)
  const cardW = width - padX * 2
  const maxChars = Math.round((cardW - 80) / 17.5)
  const maxLines = width >= 800 ? 15 : 10
  const lines = wrapTextLines(bodyText || '(Halaman ini tidak memiliki teks terbaca)', maxChars, maxLines)
  const fontSize = width >= 800 ? 30 : 18
  const lineStep = fontSize + 15
  const titleLabel = String(title || 'Dokumen').slice(0, 40)
  const pageLabel = totalPages > 1 ? `HALAMAN ${pageNumber} / ${totalPages}` : 'DOKUMEN REFERENSI'

  const headerY = Math.round(height * 0.07)
  const cardY = Math.round(height * 0.16)
  const cardH = Math.round(height * 0.75)

  const svg = `
    <svg width="${width}" height="${height}" xmlns="http://www.w3.org/2000/svg">
      <defs>
        <linearGradient id="docBg" x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stop-color="#0f172a" />
          <stop offset="100%" stop-color="#1e1b4b" />
        </linearGradient>
      </defs>
      <rect width="100%" height="100%" fill="url(#docBg)" />
      <circle cx="${Math.round(width * 0.88)}" cy="${Math.round(height * 0.12)}" r="${Math.round(width * 0.18)}" fill="#38bdf8" fill-opacity="0.08" />

      <rect x="${padX}" y="${headerY}" width="260" height="44" rx="22" fill="#38bdf8" />
      <text x="${padX + 130}" y="${headerY + 29}" font-family="Arial, Helvetica, sans-serif" font-size="18" font-weight="bold" fill="#082f49" text-anchor="middle">${escapeXml(pageLabel)}</text>

      <text x="${padX}" y="${headerY + 78}" font-family="Arial, Helvetica, sans-serif" font-size="22" font-weight="bold" fill="#cbd5e1">${escapeXml(titleLabel)}</text>

      <rect x="${padX}" y="${cardY}" width="${cardW}" height="${cardH}" rx="24" fill="rgba(15,23,42,0.85)" stroke="#38bdf8" stroke-opacity="0.35" stroke-width="2" />
      <rect x="${padX + 36}" y="${cardY + 34}" width="72" height="6" rx="3" fill="#38bdf8" />

      ${lines.map((line, i) => `
        <text x="${padX + 36}" y="${cardY + 86 + i * lineStep}" font-family="Arial, Helvetica, sans-serif" font-size="${fontSize}" fill="#f1f5f9">
          ${escapeXml(line)}
        </text>
      `).join('')}

      <text x="${padX}" y="${Math.round(height * 0.955)}" font-family="Arial, Helvetica, sans-serif" font-size="18" fill="#64748b">Cliper AI Studio • Document Context Slide</text>
    </svg>
  `

  await sharp(Buffer.from(svg)).jpeg({ quality: 88 }).toFile(outputPath)
  return outputPath
}

async function processPdfAsset({ assetId, filePath, originalName }) {
  const rawBuffer = readFileSync(filePath)
  const uint8 = Uint8Array.from(rawBuffer)
  const loadingTask = getDocument({
    data: uint8,
    useSystemFonts: true,
    disableFontFace: true,
    verbosity: 0,
  })
  const doc = await loadingTask.promise

  const numPages = doc.numPages || 0
  const pageTexts = []

  try {
    for (let p = 1; p <= numPages; p++) {
      const page = await doc.getPage(p)
      const textContent = await page.getTextContent()
      let txt = ''
      for (const item of textContent.items || []) {
        if (!item || typeof item.str !== 'string') continue
        txt += item.str
        txt += item.hasEOL ? '\n' : ' '
      }
      txt = txt.replace(/[ \t]+/g, ' ').replace(/\n\s+/g, '\n').trim()
      pageTexts.push(txt)
    }
  } finally {
    if (typeof doc?.cleanup === 'function') {
      await Promise.resolve(doc.cleanup()).catch(() => {})
    }
    if (typeof loadingTask?.destroy === 'function') {
      await Promise.resolve(loadingTask.destroy()).catch(() => {})
    }
  }

  const extractedText = pageTexts
    .map((t, idx) => `--- Halaman ${idx + 1} ---\n${t}`)
    .join('\n\n')
    .slice(0, MAX_EXTRACTED_TEXT_CHARS)

  const pagesToRender = Math.min(numPages, MAX_PDF_RENDER_PAGES)
  const pageDir = join(ASSETS_PAGES_DIR, assetId)
  if (pagesToRender > 0 && !existsSync(pageDir)) {
    mkdirSync(pageDir, { recursive: true })
  }

  let renderMode = detectPdfRasterizer()
  const renderedPaths = new Map()

  if (pagesToRender > 0 && renderMode === 'pdftoppm') {
    try {
      await spawnCommand('pdftoppm', [
        '-jpeg',
        '-r', '150',
        '-f', '1',
        '-l', String(pagesToRender),
        filePath,
        join(pageDir, 'rawpage'),
      ])
      const rawFiles = readdirSync(pageDir)
        .filter((f) => /^rawpage-\d+\.jpg$/i.test(f))
        .sort((a, b) => {
          const na = parseInt(a.match(/\d+/)?.[0] || '0', 10)
          const nb = parseInt(b.match(/\d+/)?.[0] || '0', 10)
          return na - nb
        })

      for (let i = 0; i < rawFiles.length; i++) {
        const src = join(pageDir, rawFiles[i])
        const dest = join(pageDir, `page-${i + 1}.jpg`)
        renameSync(src, dest)
        renderedPaths.set(i + 1, dest)
      }
    } catch {
      renderMode = 'sharp_card'
    }
  } else if (pagesToRender > 0 && renderMode === 'pymupdf') {
    try {
      const pyScript = `import sys, fitz; doc = fitz.open(sys.argv[1]); n = min(len(doc), int(sys.argv[3])); [doc[i].get_pixmap(dpi=150).save(f"{sys.argv[2]}/page-{i+1}.jpg") for i in range(n)]`
      await spawnCommand('python', ['-c', pyScript, filePath, pageDir, String(pagesToRender)])
      for (let p = 1; p <= pagesToRender; p++) {
        const pPath = join(pageDir, `page-${p}.jpg`)
        if (existsSync(pPath)) renderedPaths.set(p, pPath)
      }
    } catch {
      renderMode = 'sharp_card'
    }
  }

  if (pagesToRender > 0 && renderedPaths.size === 0) {
    renderMode = 'sharp_card'
    for (let p = 1; p <= pagesToRender; p++) {
      const pPath = join(pageDir, `page-${p}.jpg`)
      await renderDocumentSlideCard({
        outputPath: pPath,
        title: originalName,
        pageNumber: p,
        totalPages: numPages,
        bodyText: pageTexts[p - 1] || '',
      })
      renderedPaths.set(p, pPath)
    }
  }

  const extractedPages = pageTexts.map((text, idx) => {
    const pageNum = idx + 1
    return {
      page: pageNum,
      text: text.slice(0, 6000),
      imagePath: renderedPaths.get(pageNum) || null,
    }
  })

  let thumbnailPath = null
  const firstPageImg = renderedPaths.get(1)
  if (firstPageImg && existsSync(firstPageImg)) {
    thumbnailPath = join(ASSETS_THUMBS_DIR, `${assetId}.jpg`)
    await sharp(firstPageImg)
      .resize(400, 520, { fit: 'inside', withoutEnlargement: true })
      .jpeg({ quality: 82 })
      .toFile(thumbnailPath)
  }

  return {
    type: 'pdf',
    thumbnailPath,
    extractedText,
    extractedPages,
    durationSec: null,
    metadata: {
      pageCount: numPages,
      renderedPageCount: renderedPaths.size,
      renderMode,
      wordCount: extractedText.trim().split(/\s+/).filter(Boolean).length,
    },
  }
}

/**
 * Inspect and extract thumbnails, text content, page images, or duration
 * immediately after an asset file is uploaded or imported.
 */
export async function processUploadedAsset({ assetId, filePath, originalName, mimeType }) {
  const type = detectWorkspaceAssetType(mimeType, originalName)

  if (type === 'image') {
    const meta = await sharp(filePath).metadata().catch(() => ({}))
    const thumbnailPath = join(ASSETS_THUMBS_DIR, `${assetId}.jpg`)
    await sharp(filePath)
      .resize(400, 400, { fit: 'inside', withoutEnlargement: true })
      .jpeg({ quality: 82 })
      .toFile(thumbnailPath)

    return {
      type: 'image',
      thumbnailPath,
      extractedText: null,
      extractedPages: [],
      durationSec: null,
      metadata: {
        width: meta.width || null,
        height: meta.height || null,
        format: meta.format || null,
      },
    }
  }

  if (type === 'text') {
    const rawText = readFileSync(filePath, 'utf-8').slice(0, MAX_EXTRACTED_TEXT_CHARS)
    const thumbnailPath = join(ASSETS_THUMBS_DIR, `${assetId}.jpg`)
    await renderDocumentSlideCard({
      outputPath: thumbnailPath,
      title: originalName,
      pageNumber: 1,
      totalPages: 1,
      bodyText: rawText.slice(0, 700),
      width: 400,
      height: 500,
    }).catch(() => {})

    return {
      type: 'text',
      thumbnailPath: existsSync(thumbnailPath) ? thumbnailPath : null,
      extractedText: rawText,
      extractedPages: [{ page: 1, text: rawText.slice(0, 6000), imagePath: null }],
      durationSec: null,
      metadata: {
        pageCount: 1,
        charCount: rawText.length,
        wordCount: rawText.trim().split(/\s+/).filter(Boolean).length,
      },
    }
  }

  if (type === 'pdf') {
    return processPdfAsset({ assetId, filePath, originalName })
  }

  if (type === 'video') {
    const durationSec = await getAudioDuration(filePath).catch(() => null)
    const dims = await probeVideoDimensions(filePath)
    const thumbnailPath = join(ASSETS_THUMBS_DIR, `${assetId}.jpg`)
    const captureAt = durationSec && durationSec > 1 ? Math.min(0.5, durationSec / 3) : 0

    try {
      await spawnCommand('ffmpeg', [
        '-y',
        '-ss', captureAt.toFixed(2),
        '-i', filePath,
        '-vframes', '1',
        '-vf', 'scale=480:-1',
        '-q:v', '3',
        thumbnailPath,
      ])
    } catch {
      await spawnCommand('ffmpeg', [
        '-y',
        '-i', filePath,
        '-vframes', '1',
        '-vf', 'scale=480:-1',
        '-q:v', '3',
        thumbnailPath,
      ]).catch(() => {})
    }

    return {
      type: 'video',
      thumbnailPath: existsSync(thumbnailPath) ? thumbnailPath : null,
      extractedText: null,
      extractedPages: [],
      durationSec: durationSec !== null ? Number(durationSec.toFixed(2)) : null,
      metadata: {
        width: dims.width,
        height: dims.height,
      },
    }
  }

  // Audio BGM / narration track
  const durationSec = await getAudioDuration(filePath).catch(() => null)
  return {
    type: 'audio',
    thumbnailPath: null,
    extractedText: null,
    extractedPages: [],
    durationSec: durationSec !== null ? Number(durationSec.toFixed(2)) : null,
    metadata: {},
  }
}

/**
 * Safely delete all physical files associated with an asset row.
 * All deletions are strictly constrained within ASSETS_UPLOAD_ROOT.
 */
export function cleanupAssetFiles(assetRow) {
  if (!assetRow) return
  for (const p of [assetRow.file_path, assetRow.thumbnail_path]) {
    if (!p) continue
    try {
      const resolved = resolve(p)
      if (resolved.startsWith(ASSETS_UPLOAD_ROOT) && existsSync(resolved)) {
        unlinkSync(resolved)
      }
    } catch {}
  }

  if (assetRow.id) {
    try {
      const pageDir = resolve(join(ASSETS_PAGES_DIR, assetRow.id))
      if (pageDir.startsWith(ASSETS_UPLOAD_ROOT) && existsSync(pageDir)) {
        rmSync(pageDir, { recursive: true, force: true })
      }
    } catch {}
  }
}
