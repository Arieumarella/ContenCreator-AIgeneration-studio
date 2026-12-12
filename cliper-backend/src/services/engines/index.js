import { getDb } from '../../db/index.js'
import { encrypt, decrypt } from '../encryption.js'
import { ENGINE_CATALOG, findEngineMeta } from './registry.js'
import { localFfmpegAdapter } from './local_ffmpeg_adapter.js'
import { falAdapter } from './fal_adapter.js'
import { replicateAdapter } from './replicate_adapter.js'
import { gatewayAdapter } from './gateway_adapter.js'
import { heygenAdapter, creatifyAdapter } from './turnkey_adapters.js'
import { cloudRenderAdapter } from './cloud_render_adapter.js'

const ADAPTERS = {
  local_ffmpeg: localFfmpegAdapter,
  fal: falAdapter,
  gateway: gatewayAdapter,
  replicate: replicateAdapter,
  heygen: heygenAdapter,
  creatify: creatifyAdapter,
  cloud_render: cloudRenderAdapter,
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

function maskKey(plainKey) {
  if (!plainKey || typeof plainKey !== 'string') return null
  if (plainKey.length <= 6) return '••••••'
  return `••••${plainKey.slice(-4)}`
}

export function getEngineAdapter(provider) {
  return ADAPTERS[provider] || null
}

/**
 * Merge static ENGINE_CATALOG with saved database configuration.
 * Never leaks raw or encrypted API keys to the client.
 */
export async function getEngineCatalogWithStatus(userId) {
  const db = getDb()
  const [rows] = await db.execute(`SELECT * FROM video_engine_configs WHERE user_id = ?`, [userId])
  const savedMap = new Map(rows.map((r) => [r.provider, r]))

  return ENGINE_CATALOG.map((meta) => {
    const saved = savedMap.get(meta.provider)
    let hasKey = !meta.requiresApiKey
    let keyPreview = null

    if (saved?.encrypted_api_key) {
      hasKey = true
      try {
        keyPreview = maskKey(decrypt(saved.encrypted_api_key))
      } catch {
        keyPreview = '••••••'
      }
    }

    const isEnabled = saved ? Boolean(saved.is_enabled) : true
    const configured = meta.requiresApiKey ? hasKey : true

    return {
      ...meta,
      hasKey,
      keyPreview,
      configured,
      isEnabled,
      baseUrl: saved?.base_url || meta.defaultBaseUrl || '',
      defaultModel: saved?.default_model || meta.models[0]?.id || '',
      extraConfig: parseJsonSafe(saved?.extra_config_json, {}),
      updatedAt: saved?.updated_at || null,
    }
  })
}

/**
 * Save provider configuration. Encrypts apiKey with AES-256-GCM when provided,
 * or preserves existing stored key when apiKey is omitted.
 */
export async function saveEngineConfig(provider, { apiKey, baseUrl, defaultModel, extraConfig, isEnabled } = {}, userId) {
  const meta = findEngineMeta(provider)
  if (!meta) throw new Error(`Provider engine "${provider}" tidak dikenal`)

  const db = getDb()
  const [existingRows] = await db.execute(`SELECT * FROM video_engine_configs WHERE provider = ? AND user_id = ?`, [provider, userId])
  const existing = existingRows[0] || null

  let encryptedKey = existing?.encrypted_api_key || null
  if (typeof apiKey === 'string' && apiKey.trim()) {
    encryptedKey = encrypt(apiKey.trim())
  }

  const finalBaseUrl = baseUrl !== undefined
    ? (String(baseUrl || '').trim() || meta.defaultBaseUrl || null)
    : (existing?.base_url || meta.defaultBaseUrl || null)

  const finalModel = defaultModel !== undefined
    ? (String(defaultModel || '').trim() || meta.models[0]?.id || null)
    : (existing?.default_model || meta.models[0]?.id || null)

  const finalExtra = extraConfig !== undefined
    ? JSON.stringify(extraConfig && typeof extraConfig === 'object' ? extraConfig : {})
    : (existing?.extra_config_json ? (typeof existing.extra_config_json === 'string' ? existing.extra_config_json : JSON.stringify(existing.extra_config_json)) : JSON.stringify({}))

  const finalEnabled = isEnabled !== undefined ? (isEnabled ? 1 : 0) : (existing ? existing.is_enabled : 1)

  await db.execute(
    `INSERT INTO video_engine_configs
      (user_id, provider, display_name, encrypted_api_key, base_url, default_model, extra_config_json, is_enabled)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?)
     ON DUPLICATE KEY UPDATE
       display_name = VALUES(display_name),
       encrypted_api_key = VALUES(encrypted_api_key),
       base_url = VALUES(base_url),
       default_model = VALUES(default_model),
       extra_config_json = VALUES(extra_config_json),
       is_enabled = VALUES(is_enabled),
       updated_at = NOW()`,
    [userId, provider, meta.name, encryptedKey, finalBaseUrl, finalModel, finalExtra, finalEnabled]
  )

  const catalog = await getEngineCatalogWithStatus(userId)
  return catalog.find((e) => e.provider === provider)
}

export async function clearEngineApiKey(provider, userId) {
  const meta = findEngineMeta(provider)
  if (!meta) throw new Error(`Provider engine "${provider}" tidak dikenal`)

  const db = getDb()
  await db.execute(
    `UPDATE video_engine_configs SET encrypted_api_key = NULL, updated_at = NOW() WHERE provider = ? AND user_id = ?`,
    [provider, userId]
  )

  const catalog = await getEngineCatalogWithStatus(userId)
  return catalog.find((e) => e.provider === provider)
}

/**
 * Internal server-only helper returning decrypted credentials for pipelines & connection testing.
 */
export async function getDecryptedEngineConfig(provider, userId) {
  const meta = findEngineMeta(provider)
  if (!meta) return null

  const db = getDb()
  const [rows] = await db.execute(`SELECT * FROM video_engine_configs WHERE provider = ? AND user_id = ?`, [provider, userId])
  const row = rows[0] || null

  let apiKey = null
  if (row?.encrypted_api_key) {
    try {
      apiKey = decrypt(row.encrypted_api_key)
    } catch {
      apiKey = null
    }
  }

  return {
    provider,
    meta,
    apiKey,
    baseUrl: row?.base_url || meta.defaultBaseUrl || null,
    defaultModel: row?.default_model || meta.models[0]?.id || null,
    extraConfig: parseJsonSafe(row?.extra_config_json, {}),
    isEnabled: row ? Boolean(row.is_enabled) : true,
  }
}

export async function testEngineConnection(provider, overrideCreds = {}, userId) {
  const adapter = getEngineAdapter(provider)
  if (!adapter) {
    return { valid: false, message: `Adapter untuk "${provider}" tidak ditemukan` }
  }

  const stored = await getDecryptedEngineConfig(provider, userId)
  const apiKey = (typeof overrideCreds.apiKey === 'string' && overrideCreds.apiKey.trim())
    ? overrideCreds.apiKey.trim()
    : stored?.apiKey
  const baseUrl = overrideCreds.baseUrl || stored?.baseUrl
  const extraConfig = overrideCreds.extraConfig || stored?.extraConfig || {}
  const defaultModel = overrideCreds.defaultModel || stored?.defaultModel

  return adapter.testConnection({ apiKey, baseUrl, extraConfig, defaultModel })
}

/**
 * Standardized multi-engine video generation entry point:
 * generateVideo(provider, params) -> { videoPath, duration, metadata }
 */
export async function generateVideo(provider, params = {}, userId) {
  const adapter = getEngineAdapter(provider)
  if (!adapter || typeof adapter.generateVideo !== 'function') {
    throw new Error(`Engine "${provider}" tidak ditemukan atau belum mengimplementasikan generateVideo()`)
  }

  const stored = await getDecryptedEngineConfig(provider, userId)
  const apiKey = params.apiKey || stored?.apiKey || null
  if (stored?.meta?.requiresApiKey && !apiKey) {
    throw new Error(`API Key untuk engine "${stored.meta.name}" belum dikonfigurasi`)
  }

  return adapter.generateVideo({
    ...params,
    apiKey,
    baseUrl: params.baseUrl || stored?.baseUrl || null,
    modelId: params.modelId || stored?.defaultModel || undefined,
    extraConfig: params.extraConfig || stored?.extraConfig || {},
  })
}
