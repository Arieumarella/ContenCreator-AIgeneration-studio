import { Router } from 'express'
import { v4 as uuidv4 } from 'uuid'
import { existsSync, unlinkSync } from 'fs'
import { resolve, dirname } from 'path'
import { fileURLToPath } from 'url'
import { getDb } from '../db/index.js'
import { uploadBrandLogo, uploadProductAssets } from '../middleware/upload.js'
import { cleanupAssetFiles } from '../services/asset_processor.js'
import { cleanupVoiceSampleFile } from '../services/voice_cloning.js'

const router = Router()

// Every /:brandId route is scoped to the authenticated user's workspaces.
router.param('brandId', async (req, res, next, brandId) => {
  try {
    const [rows] = await getDb().execute(`SELECT * FROM brands WHERE id = ? AND user_id = ?`, [brandId, req.user.id])
    if (rows.length === 0) return res.status(404).json({ error: 'Workspace / Brand tidak ditemukan' })
    req.brandRow = rows[0]
    next()
  } catch (err) {
    res.status(500).json({ error: 'Gagal memeriksa workspace: ' + err.message })
  }
})
const __dirname = dirname(fileURLToPath(import.meta.url))
const BRANDS_UPLOAD_ROOT = resolve(__dirname, '..', '..', 'uploads', 'brands')

const VALID_BRAND_TYPES = ['content', 'store', 'hybrid']
const VALID_SUBTITLE_STYLES = ['tiktok-yellow', 'neon-green', 'cyberpunk', 'classic-white', 'hot-pink', 'hormozi-box']
const VALID_PLATFORMS = ['youtube', 'tiktok', 'instagram', 'facebook', 'x', 'threads', 'linkedin', 'shopee', 'tokopedia', 'tiktok_shop', 'other']
const MARKETPLACE_PLATFORMS = ['shopee', 'tokopedia', 'tiktok_shop']

function maybeUploadLogo(req, res, next) {
  if (req.is('multipart/form-data')) {
    uploadBrandLogo.single('logo')(req, res, (err) => {
      if (err) {
        const msg = err.code === 'LIMIT_FILE_SIZE' ? 'Ukuran logo maksimal 5 MB' : err.message
        return res.status(400).json({ error: msg })
      }
      next()
    })
  } else {
    next()
  }
}

function maybeUploadAssets(req, res, next) {
  if (req.is('multipart/form-data')) {
    uploadProductAssets.array('assets', 10)(req, res, (err) => {
      if (err) {
        const msg = err.code === 'LIMIT_FILE_SIZE' ? 'Ukuran setiap file aset maksimal 50 MB' : err.message
        return res.status(400).json({ error: msg })
      }
      next()
    })
  } else {
    next()
  }
}

function safeUnlink(filePath) {
  if (!filePath) return
  try {
    const resolved = resolve(filePath)
    if (resolved.startsWith(BRANDS_UPLOAD_ROOT) && existsSync(resolved)) {
      unlinkSync(resolved)
    }
  } catch {}
}

function parseJsonSafe(val, fallback) {
  if (val === null || val === undefined) return fallback
  if (typeof val === 'object') return val
  try {
    return JSON.parse(val)
  } catch {
    return fallback
  }
}

function detectAssetType(file) {
  const mime = (file.mimetype || '').toLowerCase()
  const name = (file.originalname || '').toLowerCase()
  if (mime === 'application/pdf' || name.endsWith('.pdf')) return 'pdf'
  if (mime.startsWith('video/') || name.endsWith('.mp4') || name.endsWith('.mov')) return 'video'
  return 'image'
}

function formatBrand(row) {
  return {
    id: row.id,
    name: row.name,
    brandType: row.brand_type,
    niche: row.niche || '',
    personaDescription: row.persona_description || '',
    toneOfVoice: row.tone_of_voice || 'informatif',
    logoUrl: row.logo_path && existsSync(row.logo_path) ? `/api/brands/${row.id}/logo` : null,
    defaultCta: row.default_cta || '',
    defaultSubtitleStyle: row.default_subtitle_style || 'tiktok-yellow',
    socialAccountCount: Number(row.social_account_count || 0),
    marketplaceAccountCount: Number(row.marketplace_account_count || 0),
    productCount: Number(row.product_count || 0),
    assetCount: Number(row.asset_count || 0),
    voiceCount: Number(row.voice_count || 0),
    jobCount: Number(row.job_count || 0),
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  }
}

function formatAccount(row) {
  return {
    id: row.id,
    brandId: row.brand_id,
    platform: row.platform,
    accountName: row.account_name,
    accountHandle: row.account_handle || '',
    accountType: row.account_type,
    status: row.status,
    hasToken: Boolean(row.has_token),
    tokenExpiresAt: row.token_expires_at || null,
    metadata: parseJsonSafe(row.metadata_json, {}),
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  }
}

function formatProduct(row) {
  const rawAssets = parseJsonSafe(row.assets_json, [])
  const assets = (Array.isArray(rawAssets) ? rawAssets : []).map((a) => ({
    id: a.id,
    originalName: a.originalName,
    type: a.type,
    size: a.size,
    url: `/api/brands/${row.brand_id}/products/${row.id}/assets/${a.id}`,
    uploadedAt: a.uploadedAt,
  }))

  return {
    id: row.id,
    brandId: row.brand_id,
    name: row.name,
    description: row.description || '',
    price: row.price !== null && row.price !== undefined ? parseFloat(row.price) : null,
    promoPrice: row.promo_price !== null && row.promo_price !== undefined ? parseFloat(row.promo_price) : null,
    productUrl: row.product_url || '',
    affiliateUrl: row.affiliate_url || '',
    marketplace: row.marketplace || 'shopee',
    assets,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  }
}

function parseNullableDecimal(val) {
  if (val === undefined || val === null || val === '') return null
  const num = Number(val)
  return Number.isFinite(num) && num >= 0 ? num : null
}

// ============================================================
//  BRANDS / WORKSPACES CRUD
// ============================================================

router.get('/', async (req, res) => {
  try {
    const db = getDb()
    const [rows] = await db.execute(`
      SELECT
        b.*,
        (SELECT COUNT(*) FROM brand_accounts ba WHERE ba.brand_id = b.id AND ba.account_type = 'social') AS social_account_count,
        (SELECT COUNT(*) FROM brand_accounts ba WHERE ba.brand_id = b.id AND ba.account_type = 'marketplace') AS marketplace_account_count,
        (SELECT COUNT(*) FROM brand_products bp WHERE bp.brand_id = b.id) AS product_count,
        (SELECT COUNT(*) FROM assets a WHERE a.brand_id = b.id) AS asset_count,
        (SELECT COUNT(*) FROM voice_profiles vp WHERE vp.brand_id = b.id) AS voice_count,
        (SELECT COUNT(*) FROM jobs j WHERE j.brand_id = b.id) AS job_count
      FROM brands b
      WHERE b.user_id = ?
      ORDER BY b.created_at DESC
    `, [req.user.id])
    res.json({ brands: rows.map(formatBrand) })
  } catch (err) {
    res.status(500).json({ error: 'Gagal mengambil daftar workspace: ' + err.message })
  }
})

router.get('/:brandId', async (req, res) => {
  try {
    const { brandId } = req.params
    const db = getDb()
    const [brandRows] = await db.execute(`
      SELECT
        b.*,
        (SELECT COUNT(*) FROM brand_accounts ba WHERE ba.brand_id = b.id AND ba.account_type = 'social') AS social_account_count,
        (SELECT COUNT(*) FROM brand_accounts ba WHERE ba.brand_id = b.id AND ba.account_type = 'marketplace') AS marketplace_account_count,
        (SELECT COUNT(*) FROM brand_products bp WHERE bp.brand_id = b.id) AS product_count,
        (SELECT COUNT(*) FROM assets a WHERE a.brand_id = b.id) AS asset_count,
        (SELECT COUNT(*) FROM voice_profiles vp WHERE vp.brand_id = b.id) AS voice_count,
        (SELECT COUNT(*) FROM jobs j WHERE j.brand_id = b.id) AS job_count
      FROM brands b
      WHERE b.id = ? AND b.user_id = ?
    `, [brandId, req.user.id])

    if (brandRows.length === 0) {
      return res.status(404).json({ error: 'Workspace / Brand tidak ditemukan' })
    }

    const [accountRows] = await db.execute(`
      SELECT id, brand_id, platform, account_name, account_handle, account_type,
             status, (encrypted_refresh_token IS NOT NULL) AS has_token,
             token_expires_at, metadata_json, created_at, updated_at
      FROM brand_accounts
      WHERE brand_id = ?
      ORDER BY account_type ASC, created_at DESC
    `, [brandId])

    const [productRows] = await db.execute(`
      SELECT * FROM brand_products
      WHERE brand_id = ?
      ORDER BY created_at DESC
    `, [brandId])

    res.json({
      brand: formatBrand(brandRows[0]),
      accounts: accountRows.map(formatAccount),
      products: productRows.map(formatProduct),
    })
  } catch (err) {
    res.status(500).json({ error: 'Gagal mengambil detail workspace: ' + err.message })
  }
})

router.post('/', maybeUploadLogo, async (req, res) => {
  try {
    const name = (req.body.name || '').trim()
    if (!name) {
      if (req.file) safeUnlink(req.file.path)
      return res.status(400).json({ error: 'Nama workspace / brand wajib diisi' })
    }

    const brandType = VALID_BRAND_TYPES.includes(req.body.brandType || req.body.brand_type)
      ? (req.body.brandType || req.body.brand_type)
      : 'content'
    const niche = (req.body.niche || '').trim() || null
    const personaDescription = (req.body.personaDescription || req.body.persona_description || '').trim() || null
    const toneOfVoice = (req.body.toneOfVoice || req.body.tone_of_voice || 'informatif').trim()
    const defaultCta = (req.body.defaultCta || req.body.default_cta || '').trim() || null
    const rawSub = req.body.defaultSubtitleStyle || req.body.default_subtitle_style
    const defaultSubtitleStyle = VALID_SUBTITLE_STYLES.includes(rawSub) ? rawSub : 'tiktok-yellow'
    const logoPath = req.file ? req.file.path : null

    const id = uuidv4()
    const db = getDb()

    await db.execute(
      `INSERT INTO brands (id, user_id, name, brand_type, niche, persona_description, tone_of_voice, logo_path, default_cta, default_subtitle_style)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [id, req.user.id, name, brandType, niche, personaDescription, toneOfVoice, logoPath, defaultCta, defaultSubtitleStyle]
    )

    const [rows] = await db.execute(`SELECT * FROM brands WHERE id = ?`, [id])
    res.status(201).json({ brand: formatBrand(rows[0]) })
  } catch (err) {
    if (req.file) safeUnlink(req.file.path)
    res.status(500).json({ error: 'Gagal membuat workspace: ' + err.message })
  }
})

router.put('/:brandId', maybeUploadLogo, async (req, res) => {
  try {
    const { brandId } = req.params
    const db = getDb()
    const [existingRows] = await db.execute(`SELECT * FROM brands WHERE id = ? AND user_id = ?`, [brandId, req.user.id])
    if (existingRows.length === 0) {
      if (req.file) safeUnlink(req.file.path)
      return res.status(404).json({ error: 'Workspace / Brand tidak ditemukan' })
    }

    const current = existingRows[0]
    const name = req.body.name !== undefined ? req.body.name.trim() : current.name
    if (!name) {
      if (req.file) safeUnlink(req.file.path)
      return res.status(400).json({ error: 'Nama workspace / brand tidak boleh kosong' })
    }

    const rawType = req.body.brandType ?? req.body.brand_type
    const brandType = rawType !== undefined && VALID_BRAND_TYPES.includes(rawType) ? rawType : current.brand_type
    const niche = req.body.niche !== undefined ? (req.body.niche.trim() || null) : current.niche
    const rawPersona = req.body.personaDescription ?? req.body.persona_description
    const personaDescription = rawPersona !== undefined ? (rawPersona.trim() || null) : current.persona_description
    const rawTone = req.body.toneOfVoice ?? req.body.tone_of_voice
    const toneOfVoice = rawTone !== undefined ? (rawTone.trim() || 'informatif') : current.tone_of_voice
    const rawCta = req.body.defaultCta ?? req.body.default_cta
    const defaultCta = rawCta !== undefined ? (rawCta.trim() || null) : current.default_cta
    const rawSub = req.body.defaultSubtitleStyle ?? req.body.default_subtitle_style
    const defaultSubtitleStyle = rawSub !== undefined && VALID_SUBTITLE_STYLES.includes(rawSub)
      ? rawSub
      : current.default_subtitle_style

    let logoPath = current.logo_path
    if (req.file) {
      if (current.logo_path) safeUnlink(current.logo_path)
      logoPath = req.file.path
    } else if (req.body.removeLogo === 'true' || req.body.removeLogo === true) {
      if (current.logo_path) safeUnlink(current.logo_path)
      logoPath = null
    }

    await db.execute(
      `UPDATE brands
       SET name = ?, brand_type = ?, niche = ?, persona_description = ?, tone_of_voice = ?,
           logo_path = ?, default_cta = ?, default_subtitle_style = ?, updated_at = NOW()
       WHERE id = ? AND user_id = ?`,
      [name, brandType, niche, personaDescription, toneOfVoice, logoPath, defaultCta, defaultSubtitleStyle, brandId, req.user.id]
    )

    const [updated] = await db.execute(`
      SELECT
        b.*,
        (SELECT COUNT(*) FROM brand_accounts ba WHERE ba.brand_id = b.id AND ba.account_type = 'social') AS social_account_count,
        (SELECT COUNT(*) FROM brand_accounts ba WHERE ba.brand_id = b.id AND ba.account_type = 'marketplace') AS marketplace_account_count,
        (SELECT COUNT(*) FROM brand_products bp WHERE bp.brand_id = b.id) AS product_count,
        (SELECT COUNT(*) FROM assets a WHERE a.brand_id = b.id) AS asset_count,
        (SELECT COUNT(*) FROM voice_profiles vp WHERE vp.brand_id = b.id) AS voice_count,
        (SELECT COUNT(*) FROM jobs j WHERE j.brand_id = b.id) AS job_count
      FROM brands b WHERE b.id = ? AND b.user_id = ?
    `, [brandId, req.user.id])

    res.json({ brand: formatBrand(updated[0]) })
  } catch (err) {
    if (req.file) safeUnlink(req.file.path)
    res.status(500).json({ error: 'Gagal memperbarui workspace: ' + err.message })
  }
})

router.delete('/:brandId', async (req, res) => {
  try {
    const { brandId } = req.params
    const db = getDb()

    const [brandRows] = await db.execute(`SELECT logo_path FROM brands WHERE id = ? AND user_id = ?`, [brandId, req.user.id])
    if (brandRows.length === 0) {
      return res.status(404).json({ error: 'Workspace / Brand tidak ditemukan' })
    }

    // Cleanup product asset files
    const [products] = await db.execute(`SELECT assets_json FROM brand_products WHERE brand_id = ?`, [brandId])
    for (const prod of products) {
      const assets = parseJsonSafe(prod.assets_json, [])
      if (Array.isArray(assets)) {
        for (const a of assets) safeUnlink(a.path)
      }
    }

    // Cleanup workspace universal asset files
    const [workspaceAssets] = await db.execute(`SELECT * FROM assets WHERE brand_id = ?`, [brandId])
    for (const wa of workspaceAssets) {
      cleanupAssetFiles(wa)
    }
    await db.execute(`DELETE FROM assets WHERE brand_id = ?`, [brandId])

    // Cleanup brand voice samples
    const [voiceRows] = await db.execute(`SELECT cleaned_sample_path FROM voice_profiles WHERE brand_id = ?`, [brandId])
    for (const vr of voiceRows) {
      cleanupVoiceSampleFile(vr.cleaned_sample_path)
    }
    await db.execute(`DELETE FROM voice_profiles WHERE brand_id = ?`, [brandId])

    // Cleanup brand logo file
    safeUnlink(brandRows[0].logo_path)

    // Keep existing jobs intact (just unlink brand_id)
    await db.execute(`UPDATE jobs SET brand_id = NULL, product_id = NULL WHERE brand_id = ?`, [brandId])

    // Cascade deletes brand_accounts and brand_products
    await db.execute(`DELETE FROM brands WHERE id = ?`, [brandId])

    res.json({ success: true, message: 'Workspace dan semua akun/produk terkait berhasil dihapus' })
  } catch (err) {
    res.status(500).json({ error: 'Gagal menghapus workspace: ' + err.message })
  }
})

router.get('/:brandId/logo', async (req, res) => {
  try {
    const { brandId } = req.params
    const db = getDb()
    const [rows] = await db.execute(`SELECT logo_path FROM brands WHERE id = ?`, [brandId])
    if (rows.length === 0 || !rows[0].logo_path) {
      return res.status(404).json({ error: 'Logo tidak ditemukan' })
    }
    const resolved = resolve(rows[0].logo_path)
    if (!resolved.startsWith(BRANDS_UPLOAD_ROOT) || !existsSync(resolved)) {
      return res.status(404).json({ error: 'File logo tidak ditemukan' })
    }
    res.sendFile(resolved)
  } catch (err) {
    res.status(500).json({ error: err.message })
  }
})

// ============================================================
//  BRAND ACCOUNTS (SOCIAL & MARKETPLACE)
// ============================================================

router.get('/:brandId/accounts', async (req, res) => {
  try {
    const { brandId } = req.params
    const db = getDb()
    const [rows] = await db.execute(`
      SELECT id, brand_id, platform, account_name, account_handle, account_type,
             status, (encrypted_refresh_token IS NOT NULL) AS has_token,
             token_expires_at, metadata_json, created_at, updated_at
      FROM brand_accounts
      WHERE brand_id = ?
      ORDER BY account_type ASC, created_at DESC
    `, [brandId])
    res.json({ accounts: rows.map(formatAccount) })
  } catch (err) {
    res.status(500).json({ error: 'Gagal mengambil akun workspace: ' + err.message })
  }
})

router.post('/:brandId/accounts', async (req, res) => {
  try {
    const { brandId } = req.params
    const db = getDb()
    const [brandRows] = await db.execute(`SELECT id FROM brands WHERE id = ?`, [brandId])
    if (brandRows.length === 0) {
      return res.status(404).json({ error: 'Workspace tidak ditemukan' })
    }

    const platform = (req.body.platform || '').toLowerCase().trim()
    const accountName = (req.body.accountName || req.body.account_name || '').trim()
    if (!VALID_PLATFORMS.includes(platform)) {
      return res.status(400).json({ error: `Platform tidak valid. Pilihan: ${VALID_PLATFORMS.join(', ')}` })
    }
    if (!accountName) {
      return res.status(400).json({ error: 'Nama akun / toko wajib diisi' })
    }

    const accountHandle = (req.body.accountHandle || req.body.account_handle || '').trim() || null
    const defaultType = MARKETPLACE_PLATFORMS.includes(platform) ? 'marketplace' : 'social'
    const rawType = req.body.accountType || req.body.account_type
    const accountType = ['social', 'marketplace'].includes(rawType) ? rawType : defaultType
    const metadata = req.body.metadata && typeof req.body.metadata === 'object' ? req.body.metadata : {}

    const id = uuidv4()
    await db.execute(
      `INSERT INTO brand_accounts (id, brand_id, platform, account_name, account_handle, account_type, metadata_json, status)
       VALUES (?, ?, ?, ?, ?, ?, ?, 'manual')`,
      [id, brandId, platform, accountName, accountHandle, accountType, JSON.stringify(metadata)]
    )

    const [rows] = await db.execute(`
      SELECT id, brand_id, platform, account_name, account_handle, account_type,
             status, (encrypted_refresh_token IS NOT NULL) AS has_token,
             token_expires_at, metadata_json, created_at, updated_at
      FROM brand_accounts WHERE id = ?
    `, [id])

    res.status(201).json({ account: formatAccount(rows[0]) })
  } catch (err) {
    res.status(500).json({ error: 'Gagal menambahkan akun: ' + err.message })
  }
})

router.put('/:brandId/accounts/:accountId', async (req, res) => {
  try {
    const { brandId, accountId } = req.params
    const db = getDb()
    const [existingRows] = await db.execute(
      `SELECT * FROM brand_accounts WHERE id = ? AND brand_id = ?`,
      [accountId, brandId]
    )
    if (existingRows.length === 0) {
      return res.status(404).json({ error: 'Akun tidak ditemukan' })
    }

    const current = existingRows[0]
    const accountName = req.body.accountName !== undefined ? req.body.accountName.trim() : current.account_name
    if (!accountName) {
      return res.status(400).json({ error: 'Nama akun tidak boleh kosong' })
    }
    const accountHandle = req.body.accountHandle !== undefined ? (req.body.accountHandle.trim() || null) : current.account_handle
    const metadata = req.body.metadata !== undefined
      ? (typeof req.body.metadata === 'object' ? req.body.metadata : parseJsonSafe(req.body.metadata, {}))
      : parseJsonSafe(current.metadata_json, {})

    await db.execute(
      `UPDATE brand_accounts SET account_name = ?, account_handle = ?, metadata_json = ?, updated_at = NOW() WHERE id = ? AND brand_id = ?`,
      [accountName, accountHandle, JSON.stringify(metadata), accountId, brandId]
    )

    const [rows] = await db.execute(`
      SELECT id, brand_id, platform, account_name, account_handle, account_type,
             status, (encrypted_refresh_token IS NOT NULL) AS has_token,
             token_expires_at, metadata_json, created_at, updated_at
      FROM brand_accounts WHERE id = ?
    `, [accountId])

    res.json({ account: formatAccount(rows[0]) })
  } catch (err) {
    res.status(500).json({ error: 'Gagal memperbarui akun: ' + err.message })
  }
})

router.delete('/:brandId/accounts/:accountId', async (req, res) => {
  try {
    const { brandId, accountId } = req.params
    const db = getDb()
    await db.execute(
      `UPDATE voice_profiles SET brand_account_id = NULL WHERE brand_account_id = ?`,
      [accountId]
    ).catch(() => {})
    const [result] = await db.execute(
      `DELETE FROM brand_accounts WHERE id = ? AND brand_id = ?`,
      [accountId, brandId]
    )
    if (result.affectedRows === 0) {
      return res.status(404).json({ error: 'Akun tidak ditemukan' })
    }
    res.json({ success: true, message: 'Akun berhasil dihapus' })
  } catch (err) {
    res.status(500).json({ error: 'Gagal menghapus akun: ' + err.message })
  }
})

// ============================================================
//  BRAND PRODUCTS (KATALOG PRODUK)
// ============================================================

router.get('/:brandId/products', async (req, res) => {
  try {
    const { brandId } = req.params
    const db = getDb()
    const [rows] = await db.execute(
      `SELECT * FROM brand_products WHERE brand_id = ? ORDER BY created_at DESC`,
      [brandId]
    )
    res.json({ products: rows.map(formatProduct) })
  } catch (err) {
    res.status(500).json({ error: 'Gagal mengambil daftar produk: ' + err.message })
  }
})

router.post('/:brandId/products', maybeUploadAssets, async (req, res) => {
  try {
    const { brandId } = req.params
    const db = getDb()
    const [brandRows] = await db.execute(`SELECT id FROM brands WHERE id = ?`, [brandId])
    if (brandRows.length === 0) {
      for (const f of req.files || []) safeUnlink(f.path)
      return res.status(404).json({ error: 'Workspace tidak ditemukan' })
    }

    const name = (req.body.name || '').trim()
    if (!name) {
      for (const f of req.files || []) safeUnlink(f.path)
      return res.status(400).json({ error: 'Nama produk wajib diisi' })
    }

    const description = (req.body.description || '').trim() || null
    const price = parseNullableDecimal(req.body.price)
    const promoPrice = parseNullableDecimal(req.body.promoPrice ?? req.body.promo_price)
    const productUrl = (req.body.productUrl || req.body.product_url || '').trim() || null
    const affiliateUrl = (req.body.affiliateUrl || req.body.affiliate_url || '').trim() || null
    const marketplace = (req.body.marketplace || 'shopee').trim().toLowerCase()

    const assets = (req.files || []).map((f) => ({
      id: uuidv4(),
      filename: f.filename,
      originalName: f.originalname,
      type: detectAssetType(f),
      path: f.path,
      size: f.size,
      uploadedAt: new Date().toISOString(),
    }))

    const id = uuidv4()
    await db.execute(
      `INSERT INTO brand_products (id, brand_id, name, description, price, promo_price, product_url, affiliate_url, marketplace, assets_json)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [id, brandId, name, description, price, promoPrice, productUrl, affiliateUrl, marketplace, JSON.stringify(assets)]
    )

    const [rows] = await db.execute(`SELECT * FROM brand_products WHERE id = ?`, [id])
    res.status(201).json({ product: formatProduct(rows[0]) })
  } catch (err) {
    for (const f of req.files || []) safeUnlink(f.path)
    res.status(500).json({ error: 'Gagal menambahkan produk: ' + err.message })
  }
})

router.put('/:brandId/products/:productId', maybeUploadAssets, async (req, res) => {
  try {
    const { brandId, productId } = req.params
    const db = getDb()
    const [existingRows] = await db.execute(
      `SELECT * FROM brand_products WHERE id = ? AND brand_id = ?`,
      [productId, brandId]
    )
    if (existingRows.length === 0) {
      for (const f of req.files || []) safeUnlink(f.path)
      return res.status(404).json({ error: 'Produk tidak ditemukan' })
    }

    const current = existingRows[0]
    const name = req.body.name !== undefined ? req.body.name.trim() : current.name
    if (!name) {
      for (const f of req.files || []) safeUnlink(f.path)
      return res.status(400).json({ error: 'Nama produk tidak boleh kosong' })
    }

    const description = req.body.description !== undefined ? (req.body.description.trim() || null) : current.description
    const price = req.body.price !== undefined ? parseNullableDecimal(req.body.price) : current.price
    const rawPromo = req.body.promoPrice !== undefined ? req.body.promoPrice : req.body.promo_price
    const promoPrice = rawPromo !== undefined ? parseNullableDecimal(rawPromo) : current.promo_price
    const rawProdUrl = req.body.productUrl !== undefined ? req.body.productUrl : req.body.product_url
    const productUrl = rawProdUrl !== undefined ? (rawProdUrl.trim() || null) : current.product_url
    const rawAffUrl = req.body.affiliateUrl !== undefined ? req.body.affiliateUrl : req.body.affiliate_url
    const affiliateUrl = rawAffUrl !== undefined ? (rawAffUrl.trim() || null) : current.affiliate_url
    const marketplace = req.body.marketplace !== undefined ? req.body.marketplace.trim().toLowerCase() : current.marketplace

    let assets = parseJsonSafe(current.assets_json, [])
    if (!Array.isArray(assets)) assets = []

    // Remove requested asset IDs
    const removeIds = parseJsonSafe(req.body.removeAssetIds, [])
    if (Array.isArray(removeIds) && removeIds.length > 0) {
      const removeSet = new Set(removeIds)
      for (const a of assets) {
        if (removeSet.has(a.id)) safeUnlink(a.path)
      }
      assets = assets.filter((a) => !removeSet.has(a.id))
    }

    // Append newly uploaded assets
    if (req.files && req.files.length > 0) {
      for (const f of req.files) {
        assets.push({
          id: uuidv4(),
          filename: f.filename,
          originalName: f.originalname,
          type: detectAssetType(f),
          path: f.path,
          size: f.size,
          uploadedAt: new Date().toISOString(),
        })
      }
    }

    await db.execute(
      `UPDATE brand_products
       SET name = ?, description = ?, price = ?, promo_price = ?, product_url = ?, affiliate_url = ?,
           marketplace = ?, assets_json = ?, updated_at = NOW()
       WHERE id = ? AND brand_id = ?`,
      [name, description, price, promoPrice, productUrl, affiliateUrl, marketplace, JSON.stringify(assets), productId, brandId]
    )

    const [rows] = await db.execute(`SELECT * FROM brand_products WHERE id = ?`, [productId])
    res.json({ product: formatProduct(rows[0]) })
  } catch (err) {
    for (const f of req.files || []) safeUnlink(f.path)
    res.status(500).json({ error: 'Gagal memperbarui produk: ' + err.message })
  }
})

router.delete('/:brandId/products/:productId', async (req, res) => {
  try {
    const { brandId, productId } = req.params
    const db = getDb()
    const [rows] = await db.execute(
      `SELECT assets_json FROM brand_products WHERE id = ? AND brand_id = ?`,
      [productId, brandId]
    )
    if (rows.length === 0) {
      return res.status(404).json({ error: 'Produk tidak ditemukan' })
    }

    const assets = parseJsonSafe(rows[0].assets_json, [])
    if (Array.isArray(assets)) {
      for (const a of assets) safeUnlink(a.path)
    }

    await db.execute(`UPDATE jobs SET product_id = NULL WHERE product_id = ?`, [productId])
    await db.execute(`DELETE FROM brand_products WHERE id = ? AND brand_id = ?`, [productId, brandId])
    res.json({ success: true, message: 'Produk dan asetnya berhasil dihapus' })
  } catch (err) {
    res.status(500).json({ error: 'Gagal menghapus produk: ' + err.message })
  }
})

router.get('/:brandId/products/:productId/assets/:assetId', async (req, res) => {
  try {
    const { brandId, productId, assetId } = req.params
    const db = getDb()
    const [rows] = await db.execute(
      `SELECT assets_json FROM brand_products WHERE id = ? AND brand_id = ?`,
      [productId, brandId]
    )
    if (rows.length === 0) {
      return res.status(404).json({ error: 'Produk tidak ditemukan' })
    }

    const assets = parseJsonSafe(rows[0].assets_json, [])
    const asset = Array.isArray(assets) ? assets.find((a) => a.id === assetId) : null
    if (!asset || !asset.path) {
      return res.status(404).json({ error: 'Aset tidak ditemukan' })
    }

    const resolved = resolve(asset.path)
    if (!resolved.startsWith(BRANDS_UPLOAD_ROOT) || !existsSync(resolved)) {
      return res.status(404).json({ error: 'File aset tidak ditemukan di server' })
    }

    res.sendFile(resolved)
  } catch (err) {
    res.status(500).json({ error: err.message })
  }
})

export default router
