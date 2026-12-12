import { Router } from 'express'
import { v4 as uuidv4 } from 'uuid'
import { existsSync, rmSync } from 'fs'
import { join, resolve } from 'path'
import { getDb } from '../db/index.js'
import { formatAssetRow } from './assets.js'
import { loadAssetsByIds } from '../services/studio_pipeline.js'
import {
  POSTS_UPLOAD_ROOT,
  POST_THEMES,
  generatePostPlan,
  renderContentPost,
} from '../services/post_studio.js'

const router = Router()

router.param('postId', async (req, res, next, postId) => {
  try {
    const [rows] = await getDb().execute(`SELECT id FROM content_posts WHERE id = ? AND user_id = ?`, [postId, req.user.id])
    if (rows.length === 0) return res.status(404).json({ error: 'Post/Carousel tidak ditemukan' })
    next()
  } catch (err) {
    res.status(500).json({ error: 'Gagal memeriksa post: ' + err.message })
  }
})

const VALID_FORMATS = ['single_image', 'carousel']
const VALID_ASPECTS = ['4:5', '1:1', '16:9']
const VALID_THEMES = Object.keys(POST_THEMES)

function parseJsonSafe(val, fallback) {
  if (val === null || val === undefined || val === '') return fallback
  if (typeof val === 'object') return val
  try {
    return JSON.parse(val)
  } catch {
    return fallback
  }
}

function formatPost(row) {
  const rawSlides = parseJsonSafe(row.slides_json, [])
  const slides = (Array.isArray(rawSlides) ? rawSlides : []).map((s, idx) => {
    const fileOnDisk = s.renderedPath && existsSync(s.renderedPath)
      ? s.renderedPath
      : join(POSTS_UPLOAD_ROOT, row.id, `slide-${idx}.jpg`)
    const hasImage = existsSync(fileOnDisk)

    return {
      tag: s.tag || '',
      heading: s.heading || '',
      body: s.body || '',
      visualSource: s.visualSource || 'solid_theme',
      visualPrompt: s.visualPrompt || '',
      productAssetId: s.productAssetId || null,
      workspaceAssetId: s.workspaceAssetId || null,
      assetPageIndex: s.assetPageIndex !== undefined && s.assetPageIndex !== null ? Number(s.assetPageIndex) : null,
      imageUrl: hasImage ? `/api/posts/${row.id}/slides/${idx}` : null,
    }
  })

  return {
    id: row.id,
    brandId: row.brand_id || null,
    brandName: row.brand_name || null,
    productId: row.product_id || null,
    sourceJobId: row.source_job_id || null,
    attachedAssetIds: parseJsonSafe(row.attached_asset_ids_json, []),
    title: row.title,
    prompt: row.prompt,
    format: row.format,
    aspectRatio: row.aspect_ratio,
    designTheme: row.design_theme,
    slideCount: row.slide_count,
    slides,
    captions: parseJsonSafe(row.captions_json, {
      instagram_facebook: '',
      x_threads: '',
      youtube_linkedin: '',
    }),
    status: row.status,
    errorMessage: row.error_message || null,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  }
}

function extractKeys(req) {
  return {
    openaiKey: req.headers['x-openai-api-key'] || '',
    deepseekKey: req.headers['x-deepseek-api-key'] || '',
  }
}

router.get('/', async (req, res) => {
  try {
    const db = getDb()
    const { brandId } = req.query
    let sql = `
      SELECT p.*, b.name AS brand_name
      FROM content_posts p
      LEFT JOIN brands b ON b.id = p.brand_id
      WHERE p.user_id = ?
    `
    const params = [req.user.id]
    if (brandId && brandId !== 'all') {
      sql += ` AND p.brand_id = ?`
      params.push(brandId)
    }
    sql += ` ORDER BY p.created_at DESC`

    const [rows] = await db.execute(sql, params)
    res.json({ posts: rows.map(formatPost), themes: Object.values(POST_THEMES) })
  } catch (err) {
    res.status(500).json({ error: 'Gagal mengambil daftar post/carousel: ' + err.message })
  }
})

router.get('/:postId', async (req, res) => {
  try {
    const db = getDb()
    const [rows] = await db.execute(
      `SELECT p.*, b.name AS brand_name FROM content_posts p LEFT JOIN brands b ON b.id = p.brand_id WHERE p.id = ? AND p.user_id = ?`,
      [req.params.postId, req.user.id]
    )
    if (rows.length === 0) {
      return res.status(404).json({ error: 'Post/Carousel tidak ditemukan' })
    }

    const row = rows[0]
    let brand = null
    if (row.brand_id) {
      const [bRows] = await db.execute(`SELECT * FROM brands WHERE id = ? AND user_id = ?`, [row.brand_id, req.user.id])
      if (bRows.length > 0) {
        brand = {
          id: bRows[0].id,
          name: bRows[0].name,
          brandType: bRows[0].brand_type,
          niche: bRows[0].niche || '',
          logoUrl: bRows[0].logo_path && existsSync(bRows[0].logo_path) ? `/api/brands/${bRows[0].id}/logo` : null,
        }
      }
    }

    let product = null
    if (row.product_id) {
      const [pRows] = await db.execute(`SELECT * FROM brand_products WHERE id = ?`, [row.product_id])
      if (pRows.length > 0) {
        const rawAssets = parseJsonSafe(pRows[0].assets_json, [])
        product = {
          id: pRows[0].id,
          name: pRows[0].name,
          price: pRows[0].price !== null ? parseFloat(pRows[0].price) : null,
          promoPrice: pRows[0].promo_price !== null ? parseFloat(pRows[0].promo_price) : null,
          assets: (Array.isArray(rawAssets) ? rawAssets : []).map((a) => ({
            id: a.id,
            originalName: a.originalName,
            type: a.type,
            url: `/api/brands/${pRows[0].brand_id}/products/${pRows[0].id}/assets/${a.id}`,
          })),
        }
      }
    }

    const attachedIdsFromPost = parseJsonSafe(row.attached_asset_ids_json, [])
    const attachedAssets = await loadAssetsByIds(attachedIdsFromPost, row.user_id)
    let wsRows = []
    if (row.brand_id) {
      const [rowsWs] = await db.execute(
        `SELECT a.*, b.name AS brand_name
         FROM assets a
         LEFT JOIN brands b ON b.id = a.brand_id
         WHERE a.brand_id = ? AND a.user_id = ? AND a.type IN ('image','pdf')
         ORDER BY a.created_at DESC`,
        [row.brand_id, req.user.id]
      )
      wsRows = rowsWs
    }
    const mergedMap = new Map()
    for (const a of [...attachedAssets, ...wsRows]) {
      if (a && !mergedMap.has(a.id)) mergedMap.set(a.id, a)
    }
    const workspaceAssets = Array.from(mergedMap.values())
      .filter((a) => ['image', 'pdf'].includes(a.type))
      .map((a) => formatAssetRow(a))

    res.json({ post: formatPost(row), brand, product, workspaceAssets, themes: Object.values(POST_THEMES) })
  } catch (err) {
    res.status(500).json({ error: 'Gagal memuat detail post: ' + err.message })
  }
})

router.post('/generate', async (req, res) => {
  const keys = extractKeys(req)
  const db = getDb()

  try {
    const sourceJobId = req.body.sourceJobId || null
    let sourceJobContext = null
    let brandId = req.body.brandId || null
    let productId = req.body.productId || null
    let prompt = (req.body.prompt || '').trim()
    let rawAssetIds = Array.isArray(req.body.attachedAssetIds) ? req.body.attachedAssetIds : null

    if (sourceJobId) {
      const [jRows] = await db.execute(`SELECT * FROM jobs WHERE id = ? AND user_id = ?`, [sourceJobId, req.user.id])
      if (jRows.length > 0) {
        const sj = jRows[0]
        if (!brandId) brandId = sj.brand_id || null
        if (!productId) productId = sj.product_id || null
        if (!prompt) prompt = sj.studio_title || sj.source_url || ''
        if (!rawAssetIds) {
          const sjAssets = parseJsonSafe(sj.attached_asset_ids_json, [])
          if (Array.isArray(sjAssets) && sjAssets.length > 0) {
            rawAssetIds = sjAssets
          }
        }
        const [scRows] = await db.execute(
          `SELECT narration_text FROM studio_scenes WHERE job_id = ? ORDER BY scene_index ASC`,
          [sourceJobId]
        )
        sourceJobContext = {
          title: sj.studio_title || sj.source_url,
          narrations: scRows.map((r) => r.narration_text),
        }
      }
    }

    const manualSlides = Array.isArray(req.body.manualSlides) && req.body.manualSlides.length > 0
      ? req.body.manualSlides
      : null

    const manualWsIds = (manualSlides || []).map((s) => s.workspaceAssetId).filter(Boolean)
    const attachedAssetIds = Array.from(
      new Set([...(rawAssetIds || []), ...manualWsIds].map((x) => String(x || '').trim()).filter(Boolean))
    )
    const attachedAssets = await loadAssetsByIds(attachedAssetIds, req.user.id)

    if (!prompt) {
      return res.status(400).json({ error: 'Topik / Brief post wajib diisi' })
    }
    if (!manualSlides && !keys.deepseekKey) {
      return res.status(400).json({ error: 'API Key DeepSeek wajib diisi untuk membuat rancangan slide & narasi otomatis' })
    }

    const format = VALID_FORMATS.includes(req.body.format) ? req.body.format : 'carousel'
    const aspectRatio = VALID_ASPECTS.includes(req.body.aspectRatio) ? req.body.aspectRatio : '4:5'
    const designTheme = VALID_THEMES.includes(req.body.designTheme) ? req.body.designTheme : 'edu_dark'
    const slideCount = format === 'single_image' ? 1 : Math.min(7, Math.max(3, Number(req.body.slideCount) || 5))
    const autoRender = Boolean(req.body.autoRender)

    let brand = null
    if (brandId) {
      const [bRows] = await db.execute(`SELECT * FROM brands WHERE id = ? AND user_id = ?`, [brandId, req.user.id])
      if (bRows.length > 0) brand = bRows[0]
    }

    let product = null
    if (productId) {
      const [pRows] = await db.execute(
        `SELECT p.* FROM brand_products p JOIN brands b ON b.id = p.brand_id WHERE p.id = ? AND b.user_id = ?`,
        [productId, req.user.id]
      )
      if (pRows.length > 0) {
        const assets = parseJsonSafe(pRows[0].assets_json, [])
        product = { ...pRows[0], assets: Array.isArray(assets) ? assets : [] }
      }
    }

    const plan = await generatePostPlan({
      prompt,
      brand,
      product,
      attachedAssets,
      format,
      slideCount,
      designTheme,
      deepseekKey: keys.deepseekKey,
      manualSlides,
      sourceJobContext,
    })

    const postId = uuidv4()
    await db.execute(
      `INSERT INTO content_posts
        (id, user_id, brand_id, product_id, source_job_id, attached_asset_ids_json, title, prompt, format, aspect_ratio, design_theme, slide_count, slides_json, captions_json, status)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'draft')`,
      [
        postId,
        req.user.id,
        brandId,
        productId,
        sourceJobId,
        attachedAssetIds.length > 0 ? JSON.stringify(attachedAssetIds) : null,
        plan.title,
        prompt,
        format,
        aspectRatio,
        designTheme,
        plan.slides.length,
        JSON.stringify(plan.slides),
        JSON.stringify(plan.captions),
      ]
    )

    if (autoRender) {
      await renderContentPost(postId, keys)
    }

    const [rows] = await db.execute(
      `SELECT p.*, b.name AS brand_name FROM content_posts p LEFT JOIN brands b ON b.id = p.brand_id WHERE p.id = ? AND p.user_id = ?`,
      [postId, req.user.id]
    )

    res.status(201).json({ post: formatPost(rows[0]) })
  } catch (err) {
    console.error('[Posts] Error generate:', err)
    res.status(500).json({ error: err.message || 'Gagal membuat post/carousel' })
  }
})

router.put('/:postId', async (req, res) => {
  try {
    const { postId } = req.params
    const db = getDb()
    const [existingRows] = await db.execute(`SELECT * FROM content_posts WHERE id = ?`, [postId])
    if (existingRows.length === 0) {
      return res.status(404).json({ error: 'Post/Carousel tidak ditemukan' })
    }

    const current = existingRows[0]
    const title = req.body.title !== undefined ? String(req.body.title).trim() : current.title
    if (!title) {
      return res.status(400).json({ error: 'Judul post tidak boleh kosong' })
    }

    const designTheme = req.body.designTheme !== undefined && VALID_THEMES.includes(req.body.designTheme)
      ? req.body.designTheme
      : current.design_theme
    const aspectRatio = req.body.aspectRatio !== undefined && VALID_ASPECTS.includes(req.body.aspectRatio)
      ? req.body.aspectRatio
      : current.aspect_ratio

    const currentSlides = parseJsonSafe(current.slides_json, [])
    let nextSlides = currentSlides
    if (Array.isArray(req.body.slides) && req.body.slides.length > 0) {
      nextSlides = req.body.slides.map((s, idx) => ({
        tag: (s.tag || '').trim(),
        heading: (s.heading || '').trim(),
        body: (s.body || '').trim(),
        visualSource: ['solid_theme', 'ai_image', 'product_asset', 'workspace_asset'].includes(s.visualSource) ? s.visualSource : 'solid_theme',
        visualPrompt: (s.visualPrompt || '').trim(),
        productAssetId: s.productAssetId || null,
        workspaceAssetId: s.workspaceAssetId || null,
        assetPageIndex: (s.assetPageIndex !== undefined && s.assetPageIndex !== null && s.assetPageIndex !== '')
          ? Math.max(0, parseInt(s.assetPageIndex, 10) || 0)
          : null,
        renderedPath: currentSlides[idx]?.renderedPath || null,
      }))
    }

    const nextCaptions = req.body.captions !== undefined && typeof req.body.captions === 'object'
      ? req.body.captions
      : parseJsonSafe(current.captions_json, {})

    await db.execute(
      `UPDATE content_posts
       SET title = ?, design_theme = ?, aspect_ratio = ?, slide_count = ?, slides_json = ?, captions_json = ?, updated_at = NOW()
       WHERE id = ?`,
      [title, designTheme, aspectRatio, nextSlides.length, JSON.stringify(nextSlides), JSON.stringify(nextCaptions), postId]
    )

    const [updatedRows] = await db.execute(
      `SELECT p.*, b.name AS brand_name FROM content_posts p LEFT JOIN brands b ON b.id = p.brand_id WHERE p.id = ? AND p.user_id = ?`,
      [postId, req.user.id]
    )
    res.json({ post: formatPost(updatedRows[0]) })
  } catch (err) {
    res.status(500).json({ error: 'Gagal memperbarui post: ' + err.message })
  }
})

router.post('/:postId/render', async (req, res) => {
  try {
    const keys = extractKeys(req)
    await renderContentPost(req.params.postId, keys)
    const db = getDb()
    const [rows] = await db.execute(
      `SELECT p.*, b.name AS brand_name FROM content_posts p LEFT JOIN brands b ON b.id = p.brand_id WHERE p.id = ? AND p.user_id = ?`,
      [req.params.postId, req.user.id]
    )
    res.json({ success: true, post: formatPost(rows[0]) })
  } catch (err) {
    res.status(500).json({ error: 'Gagal merender slide: ' + err.message })
  }
})

router.get('/:postId/slides/:slideIndex', async (req, res) => {
  try {
    const { postId, slideIndex } = req.params
    const idx = parseInt(slideIndex, 10)
    if (!Number.isInteger(idx) || idx < 0) {
      return res.status(400).json({ error: 'Index slide tidak valid' })
    }

    const targetPath = resolve(join(POSTS_UPLOAD_ROOT, postId, `slide-${idx}.jpg`))
    if (!targetPath.startsWith(POSTS_UPLOAD_ROOT) || !existsSync(targetPath)) {
      return res.status(404).json({ error: 'Gambar slide tidak ditemukan' })
    }

    res.sendFile(targetPath)
  } catch (err) {
    res.status(500).json({ error: err.message })
  }
})

router.delete('/:postId', async (req, res) => {
  try {
    const { postId } = req.params
    const db = getDb()
    const [rows] = await db.execute(`SELECT id FROM content_posts WHERE id = ?`, [postId])
    if (rows.length === 0) {
      return res.status(404).json({ error: 'Post/Carousel tidak ditemukan' })
    }

    const postDir = resolve(join(POSTS_UPLOAD_ROOT, postId))
    if (postDir.startsWith(POSTS_UPLOAD_ROOT) && existsSync(postDir)) {
      rmSync(postDir, { recursive: true, force: true })
    }

    await db.execute(`DELETE FROM content_posts WHERE id = ?`, [postId])
    res.json({ success: true, message: 'Post dan semua gambar slide berhasil dihapus' })
  } catch (err) {
    res.status(500).json({ error: 'Gagal menghapus post: ' + err.message })
  }
})

export default router
