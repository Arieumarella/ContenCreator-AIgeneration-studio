import { Router } from 'express'
import { v4 as uuidv4 } from 'uuid'
import { existsSync, readFileSync } from 'fs'
import { join, resolve } from 'path'
import { getDb } from '../db/index.js'
import { uploadVoiceSample, VOICE_SAMPLES_DIR } from '../middleware/upload.js'
import { findOwnedBrand, findOwnedBrandAccount } from '../services/access.js'
import {
  VOICE_GUIDE_SCRIPTS,
  autoTranscribeVoiceSample,
  cleanupVoiceSampleFile,
  clearVoiceProviderKey,
  findVoiceProviderMeta,
  getVoiceProvidersWithStatus,
  masterVoiceSample,
  saveVoiceProviderConfig,
  synthesizeWithVoiceProfile,
  testVoiceProvider,
} from '../services/voice_cloning.js'

const router = Router()

const VALID_GENDERS = ['male', 'female', 'neutral']
const VALID_PROVIDERS = ['fal', 'fish_audio', 'elevenlabs', 'custom_voice']

router.param('voiceId', async (req, res, next, voiceId) => {
  try {
    const [rows] = await getDb().execute(`SELECT id FROM voice_profiles WHERE id = ? AND user_id = ?`, [voiceId, req.user.id])
    if (rows.length === 0) return res.status(404).json({ error: 'Profil suara tidak ditemukan' })
    next()
  } catch (err) {
    res.status(500).json({ error: 'Gagal memeriksa profil suara: ' + err.message })
  }
})

function parseJsonSafe(val, fallback) {
  if (val === null || val === undefined || val === '') return fallback
  if (typeof val === 'object') return val
  try {
    return JSON.parse(val)
  } catch {
    return fallback
  }
}

function formatVoiceProfile(row) {
  const cachedIds = parseJsonSafe(row.provider_voice_ids_json, {})
  return {
    id: row.id,
    brandId: row.brand_id || null,
    brandName: row.brand_name || null,
    brandAccountId: row.brand_account_id || null,
    accountName: row.account_name || null,
    accountHandle: row.account_handle || null,
    accountPlatform: row.account_platform || null,
    name: row.name,
    description: row.description || '',
    gender: row.gender || 'neutral',
    language: row.language || 'id',
    provider: row.provider || 'fal',
    modelId: row.model_id || 'fal-ai/minimax/speech-02-hd',
    sampleDurationSec: row.sample_duration_sec !== null && row.sample_duration_sec !== undefined
      ? parseFloat(row.sample_duration_sec)
      : null,
    referenceText: row.reference_text || '',
    hasCachedRemoteVoice: Boolean(cachedIds && Object.keys(cachedIds).length > 0),
    settings: parseJsonSafe(row.settings_json, {}),
    isDefault: Boolean(row.is_default),
    consentConfirmed: Boolean(row.consent_confirmed),
    hasSampleFile: Boolean(row.cleaned_sample_path && existsSync(row.cleaned_sample_path)),
    sampleUrl: `/api/voices/${row.id}/sample`,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  }
}

async function fetchJoinedVoiceProfile(voiceId, userId) {
  const db = getDb()
  const [rows] = await db.execute(
    `SELECT vp.*,
            b.name AS brand_name,
            ba.account_name AS account_name,
            ba.account_handle AS account_handle,
            ba.platform AS account_platform
     FROM voice_profiles vp
     LEFT JOIN brands b ON b.id = vp.brand_id
     LEFT JOIN brand_accounts ba ON ba.id = vp.brand_account_id
     WHERE vp.id = ? AND vp.user_id = ?`,
    [voiceId, userId]
  )
  return rows[0] || null
}

async function clearCompetingDefaults({ brandId = null, brandAccountId = null, excludeId = null, userId }) {
  const db = getDb()
  let sql = `UPDATE voice_profiles SET is_default = 0 WHERE user_id = ? AND `
  const params = [userId]
  if (brandAccountId) {
    sql += `brand_account_id = ?`
    params.push(brandAccountId)
  } else if (brandId) {
    sql += `brand_id = ? AND brand_account_id IS NULL`
    params.push(brandId)
  } else {
    sql += `brand_id IS NULL AND brand_account_id IS NULL`
  }
  if (excludeId) {
    sql += ` AND id != ?`
    params.push(excludeId)
  }
  await db.execute(sql, params)
}

function maybeUploadVoiceSample(req, res, next) {
  const contentType = req.headers['content-type'] || ''
  if (!contentType.includes('multipart/form-data')) return next()
  uploadVoiceSample.single('sample')(req, res, (err) => {
    if (err) {
      const msg = err.code === 'LIMIT_FILE_SIZE'
        ? 'Ukuran sampel suara melebihi batas maksimal 25 MB'
        : err.message
      return res.status(400).json({ error: msg })
    }
    next()
  })
}

// ============================================================
// STATIC PROVIDER & GUIDE SCRIPT ROUTES (MUST COME BEFORE /:voiceId)
// ============================================================

router.get('/guide-script', (_req, res) => {
  res.json({ scripts: VOICE_GUIDE_SCRIPTS })
})

router.get('/providers', async (req, res) => {
  try {
    const providers = await getVoiceProvidersWithStatus(req.user.id)
    res.json({ providers })
  } catch (err) {
    res.status(500).json({ error: 'Gagal memuat konfigurasi provider suara: ' + err.message })
  }
})

router.put('/providers/:provider', async (req, res) => {
  try {
    const { provider } = req.params
    if (!findVoiceProviderMeta(provider)) {
      return res.status(404).json({ error: `Provider suara "${provider}" tidak ditemukan` })
    }
    const saved = await saveVoiceProviderConfig(provider, req.body || {}, req.user.id)
    res.json({ success: true, provider: saved })
  } catch (err) {
    res.status(500).json({ error: 'Gagal menyimpan konfigurasi provider suara: ' + err.message })
  }
})

router.delete('/providers/:provider/key', async (req, res) => {
  try {
    const { provider } = req.params
    if (!findVoiceProviderMeta(provider)) {
      return res.status(404).json({ error: `Provider suara "${provider}" tidak ditemukan` })
    }
    const cleared = await clearVoiceProviderKey(provider, req.user.id)
    res.json({ success: true, provider: cleared })
  } catch (err) {
    res.status(500).json({ error: 'Gagal menghapus API Key provider suara: ' + err.message })
  }
})

router.post('/providers/:provider/test', async (req, res) => {
  try {
    const { provider } = req.params
    if (!findVoiceProviderMeta(provider)) {
      return res.status(404).json({ valid: false, message: `Provider suara "${provider}" tidak ditemukan` })
    }
    const result = await testVoiceProvider(provider, req.body || {}, req.user.id)
    res.json(result)
  } catch (err) {
    res.status(500).json({ valid: false, message: err.message })
  }
})

// ============================================================
// VOICE PROFILE CRUD & PREVIEW ROUTES
// ============================================================

router.get('/', async (req, res) => {
  try {
    const db = getDb()
    const { brandId, brandAccountId, includeGlobal } = req.query
    const conditions = ['vp.user_id = ?']
    const params = [req.user.id]

    if (brandAccountId) {
      if (includeGlobal === 'true') {
        conditions.push(`(vp.brand_account_id = ? OR (vp.brand_id = ? AND vp.brand_account_id IS NULL) OR vp.brand_id IS NULL)`)
        params.push(brandAccountId, brandId || '')
      } else {
        conditions.push(`vp.brand_account_id = ?`)
        params.push(brandAccountId)
      }
    } else if (brandId && brandId !== 'all') {
      if (brandId === 'global') {
        conditions.push(`vp.brand_id IS NULL`)
      } else if (includeGlobal === 'true') {
        conditions.push(`(vp.brand_id = ? OR vp.brand_id IS NULL)`)
        params.push(brandId)
      } else {
        conditions.push(`vp.brand_id = ?`)
        params.push(brandId)
      }
    }

    let sql = `
      SELECT vp.*,
             b.name AS brand_name,
             ba.account_name AS account_name,
             ba.account_handle AS account_handle,
             ba.platform AS account_platform
      FROM voice_profiles vp
      LEFT JOIN brands b ON b.id = vp.brand_id
      LEFT JOIN brand_accounts ba ON ba.id = vp.brand_account_id
    `
    if (conditions.length > 0) {
      sql += ` WHERE ` + conditions.join(' AND ')
    }
    sql += ` ORDER BY vp.is_default DESC, vp.created_at DESC`

    const [rows] = await db.execute(sql, params)
    res.json({ voices: rows.map(formatVoiceProfile) })
  } catch (err) {
    res.status(500).json({ error: 'Gagal mengambil daftar profil suara: ' + err.message })
  }
})

router.post('/', maybeUploadVoiceSample, async (req, res) => {
  const rawUploadPath = req.file?.path || null
  let masteredPath = null

  try {
    const name = String(req.body.name || '').trim()
    if (!name) {
      cleanupVoiceSampleFile(rawUploadPath)
      return res.status(400).json({ error: 'Nama profil suara wajib diisi' })
    }
    if (!rawUploadPath || !existsSync(rawUploadPath)) {
      return res.status(400).json({ error: 'Sampel audio suara (rekaman atau file) wajib diunggah' })
    }

    const consentConfirmed = req.body.consentConfirmed === 'false' || req.body.consentConfirmed === false ? false : true
    if (!consentConfirmed) {
      cleanupVoiceSampleFile(rawUploadPath)
      return res.status(400).json({ error: 'Harap centang konfirmasi kepemilikan/izin sampel suara' })
    }

    const voiceId = uuidv4()
    const brandId = String(req.body.brandId || '').trim() || null
    const brandAccountId = String(req.body.brandAccountId || '').trim() || null
    const description = String(req.body.description || '').trim() || null
    const gender = VALID_GENDERS.includes(req.body.gender) ? req.body.gender : 'neutral'
    const language = String(req.body.language || 'id').trim().slice(0, 10) || 'id'
    const provider = VALID_PROVIDERS.includes(req.body.provider) ? req.body.provider : 'fal'
    const providerMeta = findVoiceProviderMeta(provider)
    const modelId = String(req.body.modelId || '').trim() || providerMeta?.models?.[0]?.id || 'fal-ai/minimax/speech-02-hd'
    const isDefault = req.body.isDefault === 'true' || req.body.isDefault === true
    const autoTranscribe = req.body.autoTranscribe !== 'false' && req.body.autoTranscribe !== false
    const settings = parseJsonSafe(req.body.settings, { speed: 1.0 })

    if (brandId && !(await findOwnedBrand(req.user.id, brandId))) {
      cleanupVoiceSampleFile(rawUploadPath)
      return res.status(404).json({ error: 'Workspace / Brand tidak ditemukan' })
    }
    if (brandAccountId && !(await findOwnedBrandAccount(req.user.id, brandAccountId))) {
      cleanupVoiceSampleFile(rawUploadPath)
      return res.status(404).json({ error: 'Akun brand tidak ditemukan' })
    }

    masteredPath = join(VOICE_SAMPLES_DIR, `voice-${voiceId}.wav`)
    const { durationSec } = await masterVoiceSample(rawUploadPath, masteredPath)
    cleanupVoiceSampleFile(rawUploadPath)

    let referenceText = String(req.body.referenceText || '').trim()
    if (!referenceText && autoTranscribe) {
      referenceText = await autoTranscribeVoiceSample(masteredPath, {
        groqKey: req.headers['x-groq-api-key'] || '',
        openaiKey: req.headers['x-openai-api-key'] || '',
      })
    }

    const db = getDb()
    if (isDefault) {
      await clearCompetingDefaults({ brandId, brandAccountId, userId: req.user.id })
    }

    await db.execute(
      `INSERT INTO voice_profiles
        (id, user_id, brand_id, brand_account_id, name, description, gender, language, provider, model_id,
         cleaned_sample_path, sample_duration_sec, reference_text, settings_json, is_default, consent_confirmed)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1)`,
      [
        voiceId,
        req.user.id,
        brandId,
        brandAccountId,
        name.slice(0, 120),
        description,
        gender,
        language,
        provider,
        modelId.slice(0, 120),
        masteredPath,
        durationSec,
        referenceText || null,
        JSON.stringify(settings || {}),
        isDefault ? 1 : 0,
      ]
    )

    const joined = await fetchJoinedVoiceProfile(voiceId)
    res.status(201).json({ success: true, voice: formatVoiceProfile(joined) })
  } catch (err) {
    cleanupVoiceSampleFile(rawUploadPath)
    cleanupVoiceSampleFile(masteredPath)
    res.status(500).json({ error: 'Gagal memproses sampel suara: ' + err.message })
  }
})

router.put('/:voiceId', maybeUploadVoiceSample, async (req, res) => {
  const rawUploadPath = req.file?.path || null
  let newMasteredPath = null

  try {
    const { voiceId } = req.params
    const db = getDb()
    const [rows] = await db.execute(`SELECT * FROM voice_profiles WHERE id = ?`, [voiceId])
    if (rows.length === 0) {
      cleanupVoiceSampleFile(rawUploadPath)
      return res.status(404).json({ error: 'Profil suara tidak ditemukan' })
    }

    const curr = rows[0]
    const nextName = req.body.name !== undefined ? String(req.body.name || '').trim() : curr.name
    if (!nextName) {
      cleanupVoiceSampleFile(rawUploadPath)
      return res.status(400).json({ error: 'Nama profil suara tidak boleh kosong' })
    }

    const nextBrandId = req.body.brandId !== undefined ? (String(req.body.brandId || '').trim() || null) : curr.brand_id
    const nextAccountId = req.body.brandAccountId !== undefined ? (String(req.body.brandAccountId || '').trim() || null) : curr.brand_account_id
    const nextDesc = req.body.description !== undefined ? (String(req.body.description || '').trim() || null) : curr.description
    const nextGender = req.body.gender && VALID_GENDERS.includes(req.body.gender) ? req.body.gender : curr.gender
    const nextProvider = req.body.provider && VALID_PROVIDERS.includes(req.body.provider) ? req.body.provider : curr.provider
    const nextModel = req.body.modelId !== undefined ? String(req.body.modelId || '').trim() : curr.model_id
    const nextRefText = req.body.referenceText !== undefined ? (String(req.body.referenceText || '').trim() || null) : curr.reference_text
    const nextSettings = req.body.settings !== undefined
      ? parseJsonSafe(req.body.settings, {})
      : parseJsonSafe(curr.settings_json, {})
    const nextIsDefault = req.body.isDefault !== undefined
      ? (req.body.isDefault === 'true' || req.body.isDefault === true)
      : Boolean(curr.is_default)

    let nextSamplePath = curr.cleaned_sample_path
    let nextDuration = curr.sample_duration_sec
    let nextCachedVoiceIds = curr.provider_voice_ids_json

    if (rawUploadPath && existsSync(rawUploadPath)) {
      newMasteredPath = join(VOICE_SAMPLES_DIR, `voice-${voiceId}-${Date.now()}.wav`)
      const { durationSec } = await masterVoiceSample(rawUploadPath, newMasteredPath)
      cleanupVoiceSampleFile(rawUploadPath)
      cleanupVoiceSampleFile(curr.cleaned_sample_path)
      nextSamplePath = newMasteredPath
      nextDuration = durationSec
      nextCachedVoiceIds = null
    }

    if (nextIsDefault) {
      await clearCompetingDefaults({ brandId: nextBrandId, brandAccountId: nextAccountId, excludeId: voiceId })
    }

    const cachedIdsValue = nextCachedVoiceIds === null
      ? null
      : (typeof nextCachedVoiceIds === 'string' ? nextCachedVoiceIds : JSON.stringify(nextCachedVoiceIds))

    await db.execute(
      `UPDATE voice_profiles
       SET brand_id = ?, brand_account_id = ?, name = ?, description = ?, gender = ?,
           provider = ?, model_id = ?, cleaned_sample_path = ?, sample_duration_sec = ?,
           reference_text = ?, provider_voice_ids_json = ?, settings_json = ?, is_default = ?, updated_at = NOW()
       WHERE id = ?`,
      [
        nextBrandId,
        nextAccountId,
        nextName.slice(0, 120),
        nextDesc,
        nextGender,
        nextProvider,
        nextModel,
        nextSamplePath,
        nextDuration,
        nextRefText,
        cachedIdsValue,
        JSON.stringify(nextSettings || {}),
        nextIsDefault ? 1 : 0,
        voiceId,
      ]
    )

    const joined = await fetchJoinedVoiceProfile(voiceId)
    res.json({ success: true, voice: formatVoiceProfile(joined) })
  } catch (err) {
    cleanupVoiceSampleFile(rawUploadPath)
    cleanupVoiceSampleFile(newMasteredPath)
    res.status(500).json({ error: 'Gagal memperbarui profil suara: ' + err.message })
  }
})

router.delete('/:voiceId', async (req, res) => {
  try {
    const { voiceId } = req.params
    const db = getDb()
    const [rows] = await db.execute(`SELECT cleaned_sample_path FROM voice_profiles WHERE id = ?`, [voiceId])
    if (rows.length === 0) {
      return res.status(404).json({ error: 'Profil suara tidak ditemukan' })
    }

    cleanupVoiceSampleFile(rows[0].cleaned_sample_path)
    await db.execute(`UPDATE jobs SET voice_profile_id = NULL WHERE voice_profile_id = ?`, [voiceId]).catch(() => {})
    await db.execute(`DELETE FROM voice_profiles WHERE id = ?`, [voiceId])

    res.json({ success: true, message: 'Profil suara & berkas sampelnya berhasil dihapus' })
  } catch (err) {
    res.status(500).json({ error: 'Gagal menghapus profil suara: ' + err.message })
  }
})

router.get('/:voiceId/sample', async (req, res) => {
  try {
    const db = getDb()
    const [rows] = await db.execute(`SELECT cleaned_sample_path FROM voice_profiles WHERE id = ?`, [req.params.voiceId])
    if (rows.length === 0 || !rows[0].cleaned_sample_path) {
      return res.status(404).json({ error: 'Sampel suara tidak ditemukan' })
    }
    const target = resolve(rows[0].cleaned_sample_path)
    if (!target.startsWith(VOICE_SAMPLES_DIR) || !existsSync(target)) {
      return res.status(404).json({ error: 'Berkas sampel suara tidak ditemukan di server' })
    }
    res.sendFile(target)
  } catch (err) {
    res.status(500).json({ error: err.message })
  }
})

router.post('/:voiceId/preview', async (req, res) => {
  const previewOutPath = join(VOICE_SAMPLES_DIR, `preview-${req.params.voiceId}-${Date.now()}.mp3`)
  try {
    const text = String(req.body?.text || '').trim()
      || 'Halo! Ini adalah contoh hasil suara kloning yang siap digunakan untuk banyak video Anda.'
    await synthesizeWithVoiceProfile(req.params.voiceId, text, {}, previewOutPath)
    const audioBuf = readFileSync(previewOutPath)
    const isRiffWav = audioBuf.slice(0, 4).toString('ascii') === 'RIFF'
    const mime = isRiffWav ? 'audio/wav' : 'audio/mpeg'
    const audioDataUrl = `data:${mime};base64,${audioBuf.toString('base64')}`

    res.json({ success: true, audioDataUrl, bytes: audioBuf.length })
  } catch (err) {
    res.status(400).json({ success: false, error: err.message })
  } finally {
    cleanupVoiceSampleFile(previewOutPath)
  }
})

export default router
