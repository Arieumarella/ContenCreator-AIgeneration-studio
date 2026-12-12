import axios from 'axios'
import { spawn } from 'child_process'
import { existsSync, readFileSync, statSync, unlinkSync, writeFileSync } from 'fs'
import { basename, extname, join, resolve } from 'path'
import { getDb } from '../db/index.js'
import { VOICE_SAMPLES_DIR } from '../middleware/upload.js'
import { encrypt, decrypt } from './encryption.js'
import { downloadFileFromUrl, pollUntil } from './engines/utils.js'
import { falAdapter } from './engines/fal_adapter.js'
import {
  clearEngineApiKey,
  getDecryptedEngineConfig,
  saveEngineConfig,
} from './engines/index.js'

const FAL_QUEUE_BASE = 'https://queue.fal.run'

export const VOICE_PROVIDER_CATALOG = [
  {
    provider: 'fal',
    name: 'Fal.ai (1 Saldo dengan AI Video)',
    tagline: 'Gunakan API Key Fal.ai yang sama untuk AI Video & Voice Cloning Bahasa Indonesia (MiniMax Speech 02, Qwen3-TTS, F5-TTS).',
    sharesVideoEngineKey: true,
    requiresApiKey: true,
    supportsBaseUrl: false,
    defaultBaseUrl: FAL_QUEUE_BASE,
    docsUrl: 'https://fal.ai/models',
    models: [
      {
        id: 'fal-ai/minimax/speech-02-hd',
        name: 'MiniMax Speech-02 HD (Rekomendasi Indo)',
        badge: 'Natural • Emosi',
        desc: 'Kloning suara ekspresif & paling natural untuk narasi Bahasa Indonesia.',
      },
      {
        id: 'fal-ai/minimax/speech-02-turbo',
        name: 'MiniMax Speech-02 Turbo',
        badge: 'Cepat & Hemat',
        desc: 'Lebih cepat & ekonomis untuk produksi video rutin.',
      },
      {
        id: 'fal-ai/qwen-3-tts/clone-voice',
        name: 'Qwen3-TTS (Simpan Embedding)',
        badge: 'Embedding Permanen',
        desc: 'Olah sampel 1x menjadi speaker embedding agar efisien dipakai berulang.',
      },
      {
        id: 'fal-ai/f5-tts',
        name: 'F5-TTS (Zero-Shot Diffusion)',
        badge: '~$0.05 / 1K kar',
        desc: 'Zero-shot langsung dari sampel audio + transkrip teks.',
      },
    ],
  },
  {
    provider: 'fish_audio',
    name: 'Fish Audio (Opsional Volume Tinggi)',
    tagline: 'Sangat hemat (~$15 / 1 juta byte) & mendukung 80+ bahasa termasuk Indonesia dengan kualitas tinggi.',
    sharesVideoEngineKey: false,
    requiresApiKey: true,
    supportsBaseUrl: false,
    defaultBaseUrl: 'https://api.fish.audio',
    docsUrl: 'https://fish.audio/docs',
    models: [
      {
        id: 's1',
        name: 'OpenAudio S1 (Flagship)',
        badge: 'Paling Hemat',
        desc: 'Model flagship Fish Audio dengan kontrol prosodi natural.',
      },
      {
        id: 'speech-1.6',
        name: 'Fish Speech 1.6',
        badge: 'Cepat',
        desc: 'Cepat & stabil untuk voice over pendek hingga panjang.',
      },
    ],
  },
  {
    provider: 'elevenlabs',
    name: 'ElevenLabs Direct (Opsional Studio Premium)',
    tagline: 'Kualitas intonasi studio & Instant Voice Cloning permanen menggunakan API Key ElevenLabs pribadi.',
    sharesVideoEngineKey: false,
    requiresApiKey: true,
    supportsBaseUrl: false,
    defaultBaseUrl: 'https://api.elevenlabs.io/v1',
    docsUrl: 'https://elevenlabs.io/docs',
    models: [
      {
        id: 'eleven_multilingual_v2',
        name: 'Eleven Multilingual v2',
        badge: 'Kualitas Studio',
        desc: 'Paling natural & konsisten untuk narasi panjang Bahasa Indonesia.',
      },
      {
        id: 'eleven_flash_v2_5',
        name: 'Eleven Flash v2.5',
        badge: 'Super Cepat',
        desc: 'Latensi rendah & biaya kredit lebih hemat (~50% dari v2).',
      },
    ],
  },
  {
    provider: 'custom_voice',
    name: 'Custom Endpoint (VPS / Self-Hosted GPU)',
    tagline: 'Hubungkan server TTS pribadi Anda (mis. Chatterbox Indo / F5-TTS GPU / Colab Tunnel) lewat HTTP POST.',
    sharesVideoEngineKey: false,
    requiresApiKey: false,
    supportsBaseUrl: true,
    defaultBaseUrl: '',
    docsUrl: null,
    models: [
      {
        id: 'custom-clone-v1',
        name: 'Custom HTTP Voice Endpoint',
        badge: 'Self-Hosted',
        desc: 'Mengirim JSON teks + data URI sampel suara dan menerima audio MP3/WAV.',
      },
    ],
  },
]

export const VOICE_GUIDE_SCRIPTS = [
  {
    id: 'edukasi',
    title: 'Gaya Edukasi & Storytelling (~25 detik)',
    tip: 'Baca dengan intonasi santai namun jelas di ruangan tenang.',
    text: 'Tahukah kamu kenapa banyak kreator gagal konsisten membuat konten setiap hari? Bukan karena kehabisan ide, tapi karena proses produksinya terlalu lama. Sekarang, cukup dengan satu alur kerja yang rapi, ide sederhana bisa langsung berubah menjadi video menarik yang siap ditonton ribuan orang!',
  },
  {
    id: 'promosi',
    title: 'Gaya Promosi Toko & Affiliate (~25 detik)',
    tip: 'Gunakan nada antusias seperti sedang merekomendasikan produk favorit ke teman.',
    text: 'Jujur, awalnya aku juga ragu sebelum coba produk ini! Tapi setelah dipakai seminggu penuh, hasilnya benar-benar di luar ekspektasi. Bahannya kokoh, praktis dibawa ke mana saja, dan harganya masih sangat ramah di kantong. Cek keranjang sekarang sebelum stok promonya habis!',
  },
  {
    id: 'informatif',
    title: 'Gaya Berita & Penjelasan Singkat (~25 detik)',
    tip: 'Jaga tempo stabil dan artikulasi tegas di setiap kalimat.',
    text: 'Perkembangan teknologi kecerdasan buatan tahun ini membawa perubahan besar bagi industri kreatif digital. Mulai dari penyuntingan video otomatis hingga pengelolaan publikasi multi-platform, kreator kini dapat fokus penuh pada kualitas pesan dan strategi pemasaran.',
  },
]

function parseJsonSafe(val, fallback) {
  if (val === null || val === undefined || val === '') return fallback
  if (typeof val === 'object') return val
  try {
    return JSON.parse(val)
  } catch {
    return fallback
  }
}

function maskKey(plain) {
  if (!plain || typeof plain !== 'string') return null
  if (plain.length <= 6) return '••••••'
  return `••••${plain.slice(-4)}`
}

export function findVoiceProviderMeta(provider) {
  return VOICE_PROVIDER_CATALOG.find((p) => p.provider === provider) || null
}

function getMimeFromAudioPath(filePath) {
  const ext = extname(String(filePath || '')).toLowerCase()
  if (ext === '.wav') return 'audio/wav'
  if (ext === '.m4a') return 'audio/mp4'
  if (ext === '.ogg') return 'audio/ogg'
  if (ext === '.webm') return 'audio/webm'
  if (ext === '.flac') return 'audio/flac'
  return 'audio/mpeg'
}

function fileToAudioDataUri(filePath) {
  if (!filePath || !existsSync(filePath)) return null
  const buf = readFileSync(filePath)
  return `data:${getMimeFromAudioPath(filePath)};base64,${buf.toString('base64')}`
}

export function cleanupVoiceSampleFile(filePath) {
  if (!filePath) return
  try {
    const resolved = resolve(filePath)
    if (resolved.startsWith(VOICE_SAMPLES_DIR) && existsSync(resolved)) {
      unlinkSync(resolved)
    }
  } catch {}
}

function runCommandProcess(cmd, args) {
  return new Promise((resolveFn, rejectFn) => {
    const proc = spawn(cmd, args)
    let stdout = ''
    let stderr = ''
    proc.stdout.on('data', (d) => { stdout += d.toString() })
    proc.stderr.on('data', (d) => { stderr += d.toString() })
    proc.on('close', (code) => {
      if (code === 0) resolveFn({ stdout, stderr })
      else rejectFn(new Error(`${cmd} gagal (code ${code}): ${stderr.slice(-400)}`))
    })
    proc.on('error', rejectFn)
  })
}

async function probeAudioDurationSec(filePath) {
  try {
    const { stdout } = await runCommandProcess('ffprobe', [
      '-v', 'error',
      '-show_entries', 'format=duration',
      '-of', 'default=noprint_wrappers=1:nokey=1',
      filePath,
    ])
    const val = parseFloat(stdout.trim())
    return Number.isFinite(val) && val > 0 ? Math.round(val * 100) / 100 : null
  } catch {
    return null
  }
}

/**
 * Clean, denoise/highpass, trim edges, and normalize loudness of a raw voice recording or sample.
 */
export async function masterVoiceSample(inputPath, outputPath) {
  if (!inputPath || !existsSync(inputPath)) {
    throw new Error('Berkas audio sampel suara tidak ditemukan')
  }

  const trimmedArgs = [
    '-y',
    '-i', inputPath,
    '-vn',
    '-af', 'highpass=f=80,silenceremove=start_periods=1:start_duration=0.15:start_threshold=-45dB,loudnorm=I=-16:TP=-1.5:LRA=11',
    '-ac', '1',
    '-ar', '24000',
    '-c:a', 'pcm_s16le',
    outputPath,
  ]

  let usedFallback = false
  try {
    await runCommandProcess('ffmpeg', trimmedArgs)
    const dur = await probeAudioDurationSec(outputPath)
    if (!dur || dur < 1.0) {
      usedFallback = true
    }
  } catch {
    usedFallback = true
  }

  if (usedFallback) {
    await runCommandProcess('ffmpeg', [
      '-y',
      '-i', inputPath,
      '-vn',
      '-af', 'highpass=f=80,loudnorm=I=-16:TP=-1.5:LRA=11',
      '-ac', '1',
      '-ar', '24000',
      '-c:a', 'pcm_s16le',
      outputPath,
    ])
  }

  const durationSec = await probeAudioDurationSec(outputPath)
  if (!existsSync(outputPath) || statSync(outputPath).size < 1000) {
    throw new Error('Hasil pengolahan sampel suara terlalu kecil atau tidak valid')
  }

  return { cleanedPath: outputPath, durationSec }
}

/**
 * Best-effort Whisper transcription of the uploaded sample to enrich zero-shot cloning accuracy.
 */
export async function autoTranscribeVoiceSample(audioPath, { groqKey = '', openaiKey = '' } = {}) {
  const key = (groqKey || openaiKey || '').trim()
  if (!key || !audioPath || !existsSync(audioPath)) return ''

  const useGroq = Boolean(groqKey && groqKey.trim())
  const url = useGroq
    ? 'https://api.groq.com/openai/v1/audio/transcriptions'
    : 'https://api.openai.com/v1/audio/transcriptions'
  const model = useGroq ? 'whisper-large-v3-turbo' : 'whisper-1'

  try {
    const buf = readFileSync(audioPath)
    const form = new FormData()
    form.append('file', new Blob([buf], { type: getMimeFromAudioPath(audioPath) }), basename(audioPath))
    form.append('model', model)
    form.append('language', 'id')

    const res = await fetch(url, {
      method: 'POST',
      headers: { Authorization: `Bearer ${key}` },
      body: form,
    })
    if (!res.ok) return ''
    const data = await res.json().catch(() => ({}))
    return String(data?.text || '').trim()
  } catch {
    return ''
  }
}

// =========================================================================
// PROVIDER CREDENTIALS MANAGEMENT (1-KEY FAL.AI INHERITANCE + OPTIONAL SLOTS)
// =========================================================================

export async function getVoiceProvidersWithStatus(userId) {
  const db = getDb()
  const [voiceRows] = await db.execute(`SELECT * FROM voice_provider_configs WHERE user_id = ?`, [userId])
  const voiceMap = new Map(voiceRows.map((r) => [r.provider, r]))

  const falEngineCfg = await getDecryptedEngineConfig('fal', userId)

  return VOICE_PROVIDER_CATALOG.map((meta) => {
    if (meta.sharesVideoEngineKey) {
      const apiKey = falEngineCfg?.apiKey || null
      return {
        ...meta,
        hasKey: Boolean(apiKey),
        keyPreview: maskKey(apiKey),
        configured: Boolean(apiKey),
        isEnabled: falEngineCfg?.isEnabled ?? true,
        baseUrl: FAL_QUEUE_BASE,
        defaultModel: meta.models[0].id,
      }
    }

    const saved = voiceMap.get(meta.provider)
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
    const baseUrl = saved?.base_url || meta.defaultBaseUrl || ''
    const configured = meta.requiresApiKey ? hasKey : Boolean(baseUrl)

    return {
      ...meta,
      hasKey,
      keyPreview,
      configured,
      isEnabled: saved ? Boolean(saved.is_enabled) : true,
      baseUrl,
      defaultModel: saved?.default_model || meta.models[0]?.id || '',
      updatedAt: saved?.updated_at || null,
    }
  })
}

export async function resolveVoiceProviderCreds(provider, userId) {
  const meta = findVoiceProviderMeta(provider)
  if (!meta) return null

  if (meta.sharesVideoEngineKey) {
    const falCfg = await getDecryptedEngineConfig('fal', userId)
    return {
      provider: 'fal',
      meta,
      apiKey: falCfg?.apiKey || null,
      baseUrl: FAL_QUEUE_BASE,
      defaultModel: meta.models[0].id,
      isEnabled: falCfg?.isEnabled ?? true,
    }
  }

  const db = getDb()
  const [rows] = await db.execute(`SELECT * FROM voice_provider_configs WHERE provider = ? AND user_id = ?`, [provider, userId])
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
    baseUrl: row?.base_url || meta.defaultBaseUrl || '',
    defaultModel: row?.default_model || meta.models[0]?.id || '',
    isEnabled: row ? Boolean(row.is_enabled) : true,
  }
}

export async function saveVoiceProviderConfig(provider, { apiKey, baseUrl, defaultModel, isEnabled } = {}, userId) {
  const meta = findVoiceProviderMeta(provider)
  if (!meta) throw new Error(`Provider suara "${provider}" tidak ditemukan`)

  if (meta.sharesVideoEngineKey) {
    await saveEngineConfig('fal', {
      ...(typeof apiKey === 'string' && apiKey.trim() ? { apiKey: apiKey.trim() } : {}),
      ...(isEnabled !== undefined ? { isEnabled } : {}),
    }, userId)
    const list = await getVoiceProvidersWithStatus(userId)
    return list.find((p) => p.provider === provider)
  }

  const db = getDb()
  const [rows] = await db.execute(`SELECT * FROM voice_provider_configs WHERE provider = ? AND user_id = ?`, [provider, userId])
  const existing = rows[0] || null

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
  const finalEnabled = isEnabled !== undefined ? (isEnabled ? 1 : 0) : (existing ? existing.is_enabled : 1)

  await db.execute(
    `INSERT INTO voice_provider_configs
      (user_id, provider, display_name, encrypted_api_key, base_url, default_model, is_enabled)
     VALUES (?, ?, ?, ?, ?, ?, ?)
     ON DUPLICATE KEY UPDATE
       display_name = VALUES(display_name),
       encrypted_api_key = VALUES(encrypted_api_key),
       base_url = VALUES(base_url),
       default_model = VALUES(default_model),
       is_enabled = VALUES(is_enabled),
       updated_at = NOW()`,
    [userId, provider, meta.name, encryptedKey, finalBaseUrl, finalModel, finalEnabled]
  )

  const list = await getVoiceProvidersWithStatus(userId)
  return list.find((p) => p.provider === provider)
}

export async function clearVoiceProviderKey(provider, userId) {
  const meta = findVoiceProviderMeta(provider)
  if (!meta) throw new Error(`Provider suara "${provider}" tidak ditemukan`)

  if (meta.sharesVideoEngineKey) {
    await clearEngineApiKey('fal', userId)
  } else {
    const db = getDb()
    await db.execute(
      `UPDATE voice_provider_configs SET encrypted_api_key = NULL, updated_at = NOW() WHERE provider = ? AND user_id = ?`,
      [provider, userId]
    )
  }

  const list = await getVoiceProvidersWithStatus(userId)
  return list.find((p) => p.provider === provider)
}

export async function testVoiceProvider(provider, override = {}, userId) {
  const stored = await resolveVoiceProviderCreds(provider, userId)
  if (!stored) return { valid: false, message: `Provider "${provider}" tidak ditemukan` }

  const apiKey = (typeof override.apiKey === 'string' && override.apiKey.trim())
    ? override.apiKey.trim()
    : stored.apiKey
  const baseUrl = override.baseUrl !== undefined ? String(override.baseUrl || '').trim() : stored.baseUrl

  if (provider === 'fal') {
    return falAdapter.testConnection({ apiKey })
  }

  if (provider === 'fish_audio') {
    if (!apiKey) return { valid: false, message: 'API Key Fish Audio wajib diisi' }
    try {
      const res = await axios.get('https://api.fish.audio/wallet/self/api-credit', {
        headers: { Authorization: `Bearer ${apiKey}` },
        timeout: 10000,
        validateStatus: () => true,
      })
      if (res.status >= 200 && res.status < 300) {
        return { valid: true, message: 'Koneksi Fish Audio berhasil' }
      }
      if (res.status === 401 || res.status === 403) {
        return { valid: false, message: 'API Key Fish Audio tidak valid (401/403)' }
      }
      return { valid: false, message: `Fish Audio merespons HTTP ${res.status}` }
    } catch (err) {
      return { valid: false, message: `Gagal menghubungi Fish Audio: ${err.message}` }
    }
  }

  if (provider === 'elevenlabs') {
    if (!apiKey) return { valid: false, message: 'API Key ElevenLabs wajib diisi' }
    try {
      const res = await axios.get('https://api.elevenlabs.io/v1/user', {
        headers: { 'xi-api-key': apiKey },
        timeout: 10000,
        validateStatus: () => true,
      })
      if (res.status >= 200 && res.status < 300) {
        return { valid: true, message: 'Koneksi ElevenLabs berhasil' }
      }
      if (res.status === 401 || res.status === 403) {
        return { valid: false, message: 'API Key ElevenLabs tidak valid (401/403)' }
      }
      return { valid: false, message: `ElevenLabs merespons HTTP ${res.status}` }
    } catch (err) {
      return { valid: false, message: `Gagal menghubungi ElevenLabs: ${err.message}` }
    }
  }

  if (provider === 'custom_voice') {
    if (!baseUrl || !/^https?:\/\//i.test(baseUrl)) {
      return { valid: false, message: 'URL Endpoint Custom Voice wajib diisi (http:// atau https://)' }
    }
    try {
      const headers = apiKey ? { Authorization: `Bearer ${apiKey}` } : {}
      const res = await axios.get(baseUrl, {
        headers,
        timeout: 8000,
        validateStatus: () => true,
      })
      if (res.status >= 200 && res.status < 500) {
        return { valid: true, message: `Endpoint Custom Voice merespons HTTP ${res.status}` }
      }
      return { valid: false, message: `Endpoint merespons HTTP ${res.status}` }
    } catch (err) {
      return { valid: false, message: `Gagal menghubungi endpoint Custom Voice: ${err.message}` }
    }
  }

  return { valid: false, message: 'Test koneksi tidak tersedia' }
}

// =========================================================================
// VOICE PROFILE VALIDATION & MULTI-PROVIDER SPEECH CLONING SYNTHESIS
// =========================================================================

export async function validateVoiceProfileReady(voiceProfileId, userId = null) {
  if (!voiceProfileId) {
    return { ok: false, error: 'Pilih Profil Suara Kloningan terlebih dahulu sebelum menjalankan render' }
  }
  const db = getDb()
  const [rows] = userId
    ? await db.execute(`SELECT * FROM voice_profiles WHERE id = ? AND user_id = ?`, [voiceProfileId, userId])
    : await db.execute(`SELECT * FROM voice_profiles WHERE id = ?`, [voiceProfileId])
  if (rows.length === 0) {
    return { ok: false, error: 'Profil Suara Kloningan tidak ditemukan di database' }
  }
  const profile = rows[0]
  if (!profile.cleaned_sample_path || !existsSync(profile.cleaned_sample_path)) {
    return { ok: false, error: `Berkas sampel audio untuk profil suara "${profile.name}" tidak ditemukan di server` }
  }

  const creds = await resolveVoiceProviderCreds(profile.provider, profile.user_id)
  if (!creds) {
    return { ok: false, error: `Provider suara "${profile.provider}" tidak dikenal` }
  }
  if (creds.meta.requiresApiKey && !creds.apiKey) {
    const label = profile.provider === 'fal'
      ? 'API Key Fal.ai belum diisi (1 API Key Fal.ai dipakai bersama AI Video Studio & Voice Cloning).'
      : `API Key ${creds.meta.name} belum diisi di menu Suara & Voice Clone.`
    return { ok: false, error: label }
  }
  if (creds.meta.supportsBaseUrl && !creds.baseUrl) {
    return { ok: false, error: `URL Endpoint ${creds.meta.name} belum dikonfigurasi` }
  }

  return { ok: true, profile, creds }
}

async function submitFalQueue(modelPath, payload, apiKey, label) {
  const submitRes = await axios.post(`${FAL_QUEUE_BASE}/${modelPath}`, payload, {
    headers: {
      Authorization: `Key ${apiKey}`,
      'Content-Type': 'application/json',
    },
    timeout: 45000,
  })

  const statusUrl = submitRes.data?.status_url
  const responseUrl = submitRes.data?.response_url
  if (!statusUrl || !responseUrl) {
    return submitRes.data
  }

  await pollUntil(async () => {
    const st = await axios.get(statusUrl, {
      headers: { Authorization: `Key ${apiKey}` },
      timeout: 15000,
    })
    if (st.data?.status === 'COMPLETED') return { done: true }
    if (st.data?.status === 'FAILED') {
      throw new Error(st.data?.error || `${label} gagal diproses oleh Fal.ai`)
    }
    return { done: false }
  }, { intervalMs: 2500, maxAttempts: 72, label })

  const resultRes = await axios.get(responseUrl, {
    headers: { Authorization: `Key ${apiKey}` },
    timeout: 30000,
  })
  return resultRes.data
}

function extractFalAudioUrl(data) {
  return (
    data?.audio?.url
    || data?.audio_file?.url
    || data?.audio_url?.url
    || data?.output?.url
    || data?.data?.audio?.url
    || null
  )
}

async function saveCachedProviderVoiceIds(profileId, mapObj) {
  const db = getDb()
  await db.execute(
    `UPDATE voice_profiles SET provider_voice_ids_json = ?, updated_at = NOW() WHERE id = ?`,
    [JSON.stringify(mapObj), profileId]
  )
}

async function synthesizeViaFal({ profile, text, apiKey, settings, outputPath }) {
  const modelId = profile.model_id || 'fal-ai/minimax/speech-02-hd'
  const cachedMap = parseJsonSafe(profile.provider_voice_ids_json, {})
  const dataUri = fileToAudioDataUri(profile.cleaned_sample_path)

  // Branch A: MiniMax Speech-02 HD / Turbo (requires minimax/voice-clone ID, expires ~7d idle)
  if (modelId.includes('minimax')) {
    const now = Date.now()
    const cached = cachedMap.fal_minimax
    const sixDaysMs = 6 * 24 * 60 * 60 * 1000
    let customVoiceId = (cached?.voiceId && cached?.createdAt && (now - cached.createdAt < sixDaysMs))
      ? cached.voiceId
      : null

    if (!customVoiceId) {
      const cloneOut = await submitFalQueue(
        'fal-ai/minimax/voice-clone',
        { audio_url: dataUri, need_noise_reduction: true, need_volume_normalization: true },
        apiKey,
        'Fal MiniMax Voice Clone'
      )
      customVoiceId = cloneOut?.custom_voice_id || cloneOut?.voice_id || null
      if (!customVoiceId) {
        throw new Error('Fal.ai MiniMax voice-clone tidak mengembalikan custom_voice_id')
      }
      cachedMap.fal_minimax = { voiceId: customVoiceId, createdAt: now }
      await saveCachedProviderVoiceIds(profile.id, cachedMap)
    }

    const speed = Number(settings?.speed) || 1.0
    const emotion = settings?.emotion || undefined
    const ttsOut = await submitFalQueue(
      modelId,
      {
        text,
        voice_setting: {
          voice_id: customVoiceId,
          speed,
          ...(emotion ? { emotion } : {}),
        },
        language_boost: 'Indonesian',
      },
      apiKey,
      `Fal MiniMax (${modelId})`
    )

    const audioUrl = extractFalAudioUrl(ttsOut)
    if (!audioUrl) throw new Error('Fal.ai MiniMax tidak mengembalikan URL audio')
    await downloadFileFromUrl(audioUrl, outputPath)
    return outputPath
  }

  // Branch B: Qwen3-TTS Clone -> Speaker Embedding (.safetensors) cached permanently
  if (modelId.includes('qwen-3-tts')) {
    let embeddingUrl = cachedMap.fal_qwen3?.embeddingUrl || null
    if (!embeddingUrl) {
      const cloneOut = await submitFalQueue(
        'fal-ai/qwen-3-tts/clone-voice',
        {
          audio_url: dataUri,
          ...(profile.reference_text ? { reference_text: profile.reference_text } : {}),
        },
        apiKey,
        'Fal Qwen3-TTS Clone'
      )
      embeddingUrl = cloneOut?.speaker_embedding?.url || cloneOut?.embedding_url || null
      if (!embeddingUrl) {
        throw new Error('Fal.ai Qwen3-TTS clone-voice tidak mengembalikan URL speaker_embedding')
      }
      cachedMap.fal_qwen3 = { embeddingUrl, createdAt: Date.now() }
      await saveCachedProviderVoiceIds(profile.id, cachedMap)
    }

    const ttsOut = await submitFalQueue(
      'fal-ai/qwen-3-tts/text-to-speech',
      {
        text,
        speaker_embedding_url: embeddingUrl,
        language: profile.language === 'en' ? 'English' : 'Auto',
      },
      apiKey,
      'Fal Qwen3-TTS'
    )
    const audioUrl = extractFalAudioUrl(ttsOut)
    if (!audioUrl) throw new Error('Fal.ai Qwen3-TTS tidak mengembalikan URL audio')
    await downloadFileFromUrl(audioUrl, outputPath)
    return outputPath
  }

  // Branch C: F5-TTS Zero-Shot
  const f5Out = await submitFalQueue(
    modelId,
    {
      gen_text: text,
      ref_audio_url: dataUri,
      ref_text: profile.reference_text || '',
      model_type: 'F5-TTS',
      remove_silence: true,
    },
    apiKey,
    'Fal F5-TTS'
  )
  const audioUrl = extractFalAudioUrl(f5Out)
  if (!audioUrl) throw new Error('Fal.ai F5-TTS tidak mengembalikan URL audio')
  await downloadFileFromUrl(audioUrl, outputPath)
  return outputPath
}

async function synthesizeViaFishAudio({ profile, text, apiKey, outputPath }) {
  const cachedMap = parseJsonSafe(profile.provider_voice_ids_json, {})
  let referenceId = cachedMap.fish_audio?.voiceId || null

  if (!referenceId) {
    const sampleBuf = readFileSync(profile.cleaned_sample_path)
    const form = new FormData()
    form.append('title', profile.name.slice(0, 80))
    form.append('type', 'tts')
    form.append('train_mode', 'fast')
    form.append('visibility', 'private')
    form.append('voices', new Blob([sampleBuf], { type: getMimeFromAudioPath(profile.cleaned_sample_path) }), basename(profile.cleaned_sample_path))
    if (profile.reference_text) {
      form.append('texts', profile.reference_text)
    }

    const createRes = await fetch('https://api.fish.audio/model', {
      method: 'POST',
      headers: { Authorization: `Bearer ${apiKey}` },
      body: form,
    })
    if (createRes.ok) {
      const created = await createRes.json().catch(() => ({}))
      if (created?._id || created?.id) {
        referenceId = created._id || created.id
        cachedMap.fish_audio = { voiceId: referenceId, createdAt: Date.now() }
        await saveCachedProviderVoiceIds(profile.id, cachedMap)
      }
    }
  }

  const bodyPayload = referenceId
    ? { text, reference_id: referenceId, format: 'mp3' }
    : {
        text,
        format: 'mp3',
        references: [
          {
            audio: readFileSync(profile.cleaned_sample_path).toString('base64'),
            text: profile.reference_text || '',
          },
        ],
      }

  const ttsRes = await axios.post('https://api.fish.audio/v1/tts', bodyPayload, {
    headers: {
      Authorization: `Bearer ${apiKey}`,
      'Content-Type': 'application/json',
      model: profile.model_id || 's1',
    },
    responseType: 'arraybuffer',
    timeout: 60000,
  })
  writeFileSync(outputPath, Buffer.from(ttsRes.data))
  return outputPath
}

async function synthesizeViaElevenLabs({ profile, text, apiKey, settings, outputPath }) {
  const cachedMap = parseJsonSafe(profile.provider_voice_ids_json, {})
  let voiceId = cachedMap.elevenlabs?.voiceId || null

  if (!voiceId) {
    const sampleBuf = readFileSync(profile.cleaned_sample_path)
    const form = new FormData()
    form.append('name', profile.name.slice(0, 80))
    form.append('description', profile.description || 'Cliper Voice Profile')
    form.append('files', new Blob([sampleBuf], { type: getMimeFromAudioPath(profile.cleaned_sample_path) }), basename(profile.cleaned_sample_path))

    const addRes = await fetch('https://api.elevenlabs.io/v1/voices/add', {
      method: 'POST',
      headers: { 'xi-api-key': apiKey },
      body: form,
    })
    if (!addRes.ok) {
      const errText = await addRes.text().catch(() => '')
      throw new Error(`ElevenLabs voice add gagal (${addRes.status}): ${errText}`)
    }
    const added = await addRes.json()
    voiceId = added?.voice_id
    if (!voiceId) throw new Error('ElevenLabs tidak mengembalikan voice_id')
    cachedMap.elevenlabs = { voiceId, createdAt: Date.now() }
    await saveCachedProviderVoiceIds(profile.id, cachedMap)
  }

  const ttsRes = await axios.post(
    `https://api.elevenlabs.io/v1/text-to-speech/${voiceId}`,
    {
      text,
      model_id: profile.model_id || 'eleven_multilingual_v2',
      voice_settings: {
        stability: Number(settings?.stability ?? 0.5),
        similarity_boost: Number(settings?.similarityBoost ?? 0.8),
      },
    },
    {
      headers: {
        'xi-api-key': apiKey,
        'Content-Type': 'application/json',
        Accept: 'audio/mpeg',
      },
      responseType: 'arraybuffer',
      timeout: 60000,
    }
  )
  writeFileSync(outputPath, Buffer.from(ttsRes.data))
  return outputPath
}

async function synthesizeViaCustomEndpoint({ profile, text, apiKey, baseUrl, settings, outputPath }) {
  const dataUri = fileToAudioDataUri(profile.cleaned_sample_path)
  const headers = { 'Content-Type': 'application/json' }
  if (apiKey) headers.Authorization = `Bearer ${apiKey}`

  const res = await axios.post(
    baseUrl,
    {
      text,
      voiceProfileId: profile.id,
      voiceName: profile.name,
      language: profile.language || 'id',
      modelId: profile.model_id || 'custom-clone-v1',
      referenceText: profile.reference_text || '',
      referenceAudioDataUri: dataUri,
      settings,
    },
    {
      headers,
      responseType: 'arraybuffer',
      timeout: 120000,
    }
  )

  const contentType = String(res.headers?.['content-type'] || '').toLowerCase()
  if (contentType.includes('application/json')) {
    const parsed = JSON.parse(Buffer.from(res.data).toString('utf8'))
    if (parsed.audioUrl) {
      await downloadFileFromUrl(parsed.audioUrl, outputPath)
      return outputPath
    }
    if (parsed.audioBase64) {
      const cleanB64 = String(parsed.audioBase64).replace(/^data:[^;]+;base64,/, '')
      writeFileSync(outputPath, Buffer.from(cleanB64, 'base64'))
      return outputPath
    }
    throw new Error(parsed.error || 'Response JSON Custom Voice tidak berisi audioUrl atau audioBase64')
  }

  writeFileSync(outputPath, Buffer.from(res.data))
  return outputPath
}

/**
 * Synthesize narration audio matching a saved Brand/Account Voice Profile.
 */
export async function synthesizeWithVoiceProfile(voiceProfileId, text, options = {}, outputPath) {
  const check = await validateVoiceProfileReady(voiceProfileId)
  if (!check.ok) {
    throw new Error(check.error)
  }

  const { profile, creds } = check
  const settings = {
    ...parseJsonSafe(profile.settings_json, {}),
    ...(options?.settings || {}),
  }

  const safeText = String(text || '').trim()
  if (!safeText) {
    throw new Error('Teks narasi kosong untuk Voice Cloning')
  }

  if (profile.provider === 'fal') {
    return synthesizeViaFal({ profile, text: safeText, apiKey: creds.apiKey, settings, outputPath })
  }
  if (profile.provider === 'fish_audio') {
    return synthesizeViaFishAudio({ profile, text: safeText, apiKey: creds.apiKey, outputPath })
  }
  if (profile.provider === 'elevenlabs') {
    return synthesizeViaElevenLabs({ profile, text: safeText, apiKey: creds.apiKey, settings, outputPath })
  }
  if (profile.provider === 'custom_voice') {
    return synthesizeViaCustomEndpoint({
      profile,
      text: safeText,
      apiKey: creds.apiKey,
      baseUrl: creds.baseUrl,
      settings,
      outputPath,
    })
  }

  throw new Error(`Provider suara "${profile.provider}" tidak didukung`)
}
