import { useState, useEffect, useCallback, useRef } from 'react'
import { useSearchParams, Link } from 'react-router-dom'
import {
  getVideoStyles,
  createVideoStyle,
  updateVideoStyle,
  deleteVideoStyle,
  regenerateStylePreview,
  getVideoEngines,
  saveVideoEngineConfig,
  clearVideoEngineKey,
  testVideoEngine,
} from '../services/api'

const CATEGORY_OPTIONS = [
  { value: 'all', label: 'Semua Kategori' },
  { value: 'affiliate', label: 'Affiliate' },
  { value: 'shorts', label: 'Shorts / AI Motion' },
  { value: 'explainer', label: 'Edukasi / Persona' },
  { value: 'youtube_long', label: 'YouTube Panjang' },
  { value: 'listicle', label: 'Listicle / Top 5' },
  { value: 'ugc', label: 'UGC / Avatar' },
]

const ASPECT_OPTIONS = [
  { value: 'all', label: 'Semua Rasio' },
  { value: '9:16', label: '9:16 Vertikal' },
  { value: '16:9', label: '16:9 Landscape' },
  { value: '1:1', label: '1:1 Persegi' },
]

const SUBTITLE_STYLES = [
  { value: 'tiktok-yellow', label: 'TikTok Yellow' },
  { value: 'neon-green', label: 'Neon Green' },
  { value: 'cyberpunk', label: 'Cyberpunk' },
  { value: 'hormozi-box', label: 'Hormozi Box' },
  { value: 'classic-white', label: 'Classic White' },
  { value: 'hot-pink', label: 'Hot Pink' },
]

const CATEGORY_BADGE_MAP = {
  affiliate: { label: 'Affiliate', cls: 'bg-emerald-500/15 text-emerald-300 border-emerald-500/30' },
  shorts: { label: 'AI Shorts', cls: 'bg-pink-500/15 text-pink-300 border-pink-500/30' },
  explainer: { label: 'Edukasi', cls: 'bg-sky-500/15 text-sky-300 border-sky-500/30' },
  youtube_long: { label: 'YouTube Long', cls: 'bg-indigo-500/15 text-indigo-300 border-indigo-500/30' },
  listicle: { label: 'Listicle', cls: 'bg-amber-500/15 text-amber-300 border-amber-500/30' },
  ugc: { label: 'UGC / Avatar', cls: 'bg-purple-500/15 text-purple-300 border-purple-500/30' },
  carousel: { label: 'Carousel', cls: 'bg-cyan-500/15 text-cyan-300 border-cyan-500/30' },
}

const ENGINE_CATEGORY_GROUPS = [
  { key: 'local', title: '1. Mesin Render Lokal (CPU-Optimized & Gratis)' },
  { key: 'aggregator', title: '2. Multi-Model AI Video Aggregators (MAGI-2, Seedance 2.5, Runway Turbo, Veo 3, Kling, Wan)' },
  { key: 'turnkey', title: '3. Turnkey Video Utuh (AI Avatar & UGC Ads Tanpa FFmpeg)' },
  { key: 'cloud_render', title: '4. Cloud Motion Graphics Renderer (Creatomate / Shotstack)' },
]

function StylePreviewCard({ style, isSelected, previewTick, onSelectForStudio, onOpenDetail, onEdit, onDelete }) {
  const videoRef = useRef(null)
  const [hovered, setHovered] = useState(false)
  const catMeta = CATEGORY_BADGE_MAP[style.category] || { label: style.category, cls: 'bg-slate-800 text-slate-300 border-slate-700' }

  const handleMouseEnter = () => {
    setHovered(true)
    if (videoRef.current) {
      videoRef.current.currentTime = 0
      videoRef.current.play().catch(() => {})
    }
  }

  const handleMouseLeave = () => {
    setHovered(false)
    if (videoRef.current) {
      videoRef.current.pause()
      videoRef.current.currentTime = 0
    }
  }

  const videoSrc = style.previewVideoUrl ? `${style.previewVideoUrl}?v=${previewTick}` : null
  const thumbSrc = style.previewThumbnailUrl ? `${style.previewThumbnailUrl}?v=${previewTick}` : null

  return (
    <div
      onMouseEnter={handleMouseEnter}
      onMouseLeave={handleMouseLeave}
      className={`rounded-2xl border bg-slate-900/40 backdrop-blur-md overflow-hidden flex flex-col justify-between transition-all ${
        isSelected
          ? 'border-indigo-500 shadow-lg shadow-indigo-500/15'
          : 'border-slate-800/80 hover:border-slate-700'
      }`}
    >
      {/* Preview Media Header */}
      <div>
        <div
          onClick={() => onOpenDetail(style)}
          className="relative aspect-[16/10] bg-slate-950 overflow-hidden cursor-pointer group flex items-center justify-center"
        >
          {videoSrc ? (
            <video
              ref={videoRef}
              src={videoSrc}
              poster={thumbSrc || undefined}
              muted
              loop
              playsInline
              preload="metadata"
              className="w-full h-full object-contain bg-slate-950"
            />
          ) : thumbSrc ? (
            <img src={thumbSrc} alt={style.name} className="w-full h-full object-contain bg-slate-950" />
          ) : (
            <div className="text-xs text-slate-500">Preview belum tersedia</div>
          )}

          {/* Top Left Badges */}
          <div className="absolute top-2.5 left-2.5 flex flex-wrap gap-1.5">
            <span className={`px-2 py-0.5 rounded-md text-[10px] font-bold border backdrop-blur-sm ${catMeta.cls}`}>
              {catMeta.label}
            </span>
            <span className="px-2 py-0.5 rounded-md text-[10px] font-bold bg-slate-950/80 border border-slate-700 text-slate-200">
              {style.aspectRatio} • {style.durationPreset}
            </span>
          </div>

          {/* Top Right Mode Badge */}
          <div className="absolute top-2.5 right-2.5">
            <span className={`px-2 py-0.5 rounded-md text-[9px] font-bold border backdrop-blur-sm ${
              style.renderMode === 'turnkey_full_video'
                ? 'bg-purple-500/20 border-purple-400/40 text-purple-200'
                : 'bg-slate-950/80 border-slate-700 text-slate-300'
            }`}>
              {style.renderMode === 'turnkey_full_video' ? 'Video Utuh API' : 'Scene-Based'}
            </span>
          </div>

          {/* Hover Play Indicator */}
          {!hovered && videoSrc && (
            <div className="absolute inset-0 flex items-center justify-center bg-black/20 group-hover:bg-black/0 transition-colors">
              <div className="w-10 h-10 rounded-full bg-black/70 border border-white/20 flex items-center justify-center text-white shadow-lg">
                <svg className="w-4 h-4 ml-0.5" fill="currentColor" viewBox="0 0 20 20">
                  <polygon points="6,4 16,10 6,16" />
                </svg>
              </div>
            </div>
          )}
        </div>

        {/* Body */}
        <div className="p-4 space-y-2.5">
          <div className="flex items-start justify-between gap-2">
            <h3 className="text-sm font-bold text-slate-100 leading-snug">{style.name}</h3>
            {isSelected && (
              <span className="px-2 py-0.5 rounded text-[9px] font-bold bg-emerald-500/15 text-emerald-300 border border-emerald-500/30 shrink-0">
                Terpilih
              </span>
            )}
          </div>

          <p className="text-xs text-slate-400 line-clamp-2 leading-relaxed">{style.description}</p>

          {/* Engine & Model Chips */}
          <div className="flex flex-wrap items-center gap-1.5 pt-1">
            <span className="px-2 py-0.5 rounded text-[10px] font-semibold bg-indigo-500/15 border border-indigo-500/30 text-indigo-300">
              Default: {style.defaultEngine}
            </span>
            {style.defaultModel && (
              <span className="px-2 py-0.5 rounded text-[10px] font-mono bg-slate-950 border border-slate-800 text-slate-300 truncate max-w-[190px]">
                {style.defaultModel}
              </span>
            )}
            {style.engineConfig?.useNativeAudio && (
              <span className="px-1.5 py-0.5 rounded text-[9px] font-bold bg-pink-500/15 border border-pink-500/30 text-pink-300">
                Native Audio
              </span>
            )}
          </div>
        </div>
      </div>

      {/* Footer Actions */}
      <div className="px-4 pb-4 pt-2 border-t border-slate-800/70 flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => onOpenDetail(style)}
            className="px-2.5 py-1.5 rounded-lg text-[11px] font-semibold bg-slate-800 hover:bg-slate-700 text-slate-200 cursor-pointer"
          >
            Preview &amp; Detail
          </button>
          <button
            type="button"
            onClick={() => onEdit(style)}
            className="px-2.5 py-1.5 rounded-lg text-[11px] font-semibold bg-slate-800/70 hover:bg-slate-700 text-slate-300 cursor-pointer"
          >
            Edit
          </button>
          {!style.isSystem && (
            <button
              type="button"
              onClick={() => onDelete(style)}
              className="px-2.5 py-1.5 rounded-lg text-[11px] font-semibold bg-red-500/10 hover:bg-red-500/20 text-red-400 cursor-pointer"
            >
              Hapus
            </button>
          )}
        </div>

        <button
          type="button"
          onClick={() => onSelectForStudio(style)}
          className={`px-3 py-1.5 rounded-lg text-[11px] font-bold transition-all cursor-pointer ${
            isSelected
              ? 'bg-emerald-600/20 border border-emerald-500/40 text-emerald-300'
              : 'bg-indigo-600 hover:bg-indigo-500 text-white'
          }`}
        >
          {isSelected ? '✓ Dipilih Studio' : 'Pilih Style'}
        </button>
      </div>
    </div>
  )
}

function EngineConfigCard({ engine, onSaved, onNotify }) {
  const [apiKey, setApiKey] = useState('')
  const [baseUrl, setBaseUrl] = useState(engine.baseUrl || engine.defaultBaseUrl || '')
  const [defaultModel, setDefaultModel] = useState(engine.defaultModel || engine.models[0]?.id || '')
  const [customModel, setCustomModel] = useState('')
  const [creatifyApiId, setCreatifyApiId] = useState(engine.extraConfig?.apiId || '')
  const [heygenAvatarId, setHeygenAvatarId] = useState(engine.extraConfig?.avatarId || '')
  const [heygenVoiceId, setHeygenVoiceId] = useState(engine.extraConfig?.voiceId || '')
  const [creatomateTemplateId, setCreatomateTemplateId] = useState(engine.extraConfig?.templateId || '')
  const [shotstackStageUrl, setShotstackStageUrl] = useState(engine.extraConfig?.stageUrl || '')
  const [isEnabled, setIsEnabled] = useState(engine.isEnabled ?? true)
  const [saving, setSaving] = useState(false)
  const [testing, setTesting] = useState(false)
  const [testResult, setTestResult] = useState(null)

  const knownModelIds = engine.models.map((m) => m.id)
  const isCustomSelected = defaultModel === '__custom__' || (defaultModel && !knownModelIds.includes(defaultModel))

  const effectiveModel = isCustomSelected ? (customModel.trim() || defaultModel) : defaultModel

  const buildExtraConfig = () => {
    if (engine.provider === 'creatify') {
      return { ...engine.extraConfig, apiId: creatifyApiId.trim() }
    }
    if (engine.provider === 'heygen') {
      return {
        ...engine.extraConfig,
        ...(heygenAvatarId.trim() ? { avatarId: heygenAvatarId.trim() } : { avatarId: '' }),
        ...(heygenVoiceId.trim() ? { voiceId: heygenVoiceId.trim() } : { voiceId: '' }),
      }
    }
    if (engine.provider === 'cloud_render') {
      return {
        ...engine.extraConfig,
        templateId: creatomateTemplateId.trim(),
        stageUrl: shotstackStageUrl.trim(),
      }
    }
    return engine.extraConfig
  }

  const handleSave = async (e) => {
    e.preventDefault()
    setSaving(true)
    setTestResult(null)
    try {
      const extraConfig = buildExtraConfig()
      await saveVideoEngineConfig(engine.provider, {
        ...(apiKey.trim() ? { apiKey: apiKey.trim() } : {}),
        ...(engine.supportsBaseUrl ? { baseUrl: baseUrl.trim() } : {}),
        defaultModel: effectiveModel === '__custom__' ? '' : effectiveModel,
        extraConfig,
        isEnabled,
      })
      setApiKey('')
      await onSaved()
      onNotify('success', `Konfigurasi ${engine.name} tersimpan`)
    } catch (err) {
      onNotify('error', err.response?.data?.error || 'Gagal menyimpan konfigurasi engine')
    } finally {
      setSaving(false)
    }
  }

  const handleClearKey = async () => {
    if (!window.confirm(`Hapus API Key tersimpan untuk ${engine.name}?`)) return
    try {
      await clearVideoEngineKey(engine.provider)
      setTestResult(null)
      await onSaved()
      onNotify('success', `API Key ${engine.name} dihapus`)
    } catch (err) {
      onNotify('error', err.response?.data?.error || 'Gagal menghapus API key')
    }
  }

  const handleTest = async () => {
    setTesting(true)
    setTestResult(null)
    try {
      const extraConfig = buildExtraConfig()
      const res = await testVideoEngine(engine.provider, {
        ...(apiKey.trim() ? { apiKey: apiKey.trim() } : {}),
        ...(engine.supportsBaseUrl ? { baseUrl: baseUrl.trim() } : {}),
        defaultModel: effectiveModel === '__custom__' ? '' : effectiveModel,
        extraConfig,
      })
      setTestResult(res.data)
    } catch (err) {
      setTestResult({ valid: false, message: err.response?.data?.message || 'Gagal menguji koneksi' })
    } finally {
      setTesting(false)
    }
  }

  return (
    <form onSubmit={handleSave} className="rounded-2xl border border-slate-800/80 bg-slate-900/40 p-5 space-y-4">
      <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
        <div className="space-y-1">
          <div className="flex items-center gap-2 flex-wrap">
            <h3 className="text-sm font-bold text-slate-100">{engine.name}</h3>
            <span className={`px-2 py-0.5 rounded-md text-[10px] font-bold border ${
              engine.configured
                ? 'bg-emerald-500/15 text-emerald-300 border-emerald-500/30'
                : 'bg-amber-500/15 text-amber-300 border-amber-500/30'
            }`}>
              {engine.requiresApiKey ? (engine.configured ? `Aktif (${engine.keyPreview || 'Tersimpan'})` : 'Siap Integrasi — Butuh API Key') : 'Aktif (Gratis / Lokal)'}
            </span>
            <span className="px-2 py-0.5 rounded-md text-[10px] bg-slate-950 border border-slate-800 text-slate-400">
              {engine.renderMode === 'turnkey_full_video' ? 'Output Video Utuh' : 'Scene-Based'}
            </span>
          </div>
          <p className="text-xs text-slate-400 leading-relaxed">{engine.tagline}</p>
        </div>

        <label className="flex items-center gap-2 text-xs text-slate-300 shrink-0 cursor-pointer">
          <input
            type="checkbox"
            checked={isEnabled}
            onChange={(e) => setIsEnabled(e.target.checked)}
            className="rounded border-slate-700 bg-slate-950 text-indigo-500"
          />
          <span>Aktifkan</span>
        </label>
      </div>

      {/* Capabilities + Model Chips */}
      <div className="space-y-2">
        <div className="flex flex-wrap gap-1.5">
          {engine.supportsNativeAudio && (
            <span className="px-2 py-0.5 rounded text-[10px] font-semibold bg-pink-500/10 border border-pink-500/25 text-pink-300">
              ♪ Native Audio
            </span>
          )}
          {engine.supportsImageToVideo && (
            <span className="px-2 py-0.5 rounded text-[10px] font-semibold bg-sky-500/10 border border-sky-500/25 text-sky-300">
              Image-to-Video (Foto Produk)
            </span>
          )}
          {engine.supportsOmniReference && (
            <span className="px-2 py-0.5 rounded text-[10px] font-semibold bg-purple-500/10 border border-purple-500/25 text-purple-300">
              Omni-Reference
            </span>
          )}
        </div>

        <div className="flex flex-wrap gap-1.5">
          {engine.models.map((m) => {
            const priceLabel = m.pricing?.unit === 'free'
              ? 'Gratis'
              : m.pricing?.unit === 'per_min'
                ? `~$${m.pricing.usdPerUnit}/mnt`
                : m.pricing
                  ? `~$${m.pricing.usdPerUnit}/dtk`
                  : ''
            return (
              <span
                key={m.id}
                title={m.id}
                className={`px-2 py-1 rounded-lg text-[10px] border ${
                  (m.id.includes('magi-2') || m.id.includes('seedance-2.5'))
                    ? 'bg-indigo-500/15 border-indigo-500/40 text-indigo-200 font-bold'
                    : 'bg-slate-950/70 border-slate-800 text-slate-400'
                }`}
              >
                {m.name} {m.badge ? `• ${m.badge}` : ''} {priceLabel ? `(${priceLabel})` : ''}
              </span>
            )
          })}
        </div>
      </div>

      {/* Config Fields */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-3 pt-2 border-t border-slate-800/70">
        {engine.requiresApiKey && (
          <div className="space-y-1">
            <div className="flex items-center justify-between">
              <label className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
                API Key {engine.hasKey ? `(tersimpan ${engine.keyPreview})` : ''}
              </label>
              {engine.hasKey && (
                <button type="button" onClick={handleClearKey} className="text-[10px] text-red-400 hover:underline cursor-pointer">
                  Hapus Key
                </button>
              )}
            </div>
            <input
              type="password"
              value={apiKey}
              onChange={(e) => setApiKey(e.target.value)}
              placeholder={engine.hasKey ? 'Biarkan kosong jika tidak ingin mengganti key' : `Masukkan API Key ${engine.provider}...`}
              className="w-full px-3 py-2 bg-slate-950 border border-slate-800 rounded-xl text-xs text-slate-200 placeholder:text-slate-600 focus:outline-none focus:border-indigo-500"
            />
          </div>
        )}

        {engine.provider === 'creatify' && (
          <div className="space-y-1">
            <label className="block text-[10px] font-bold uppercase tracking-wider text-slate-400">Creatify X-API-ID</label>
            <input
              type="text"
              value={creatifyApiId}
              onChange={(e) => setCreatifyApiId(e.target.value)}
              placeholder="Masukkan Creatify API ID"
              className="w-full px-3 py-2 bg-slate-950 border border-slate-800 rounded-xl text-xs text-slate-200 placeholder:text-slate-600 focus:outline-none focus:border-indigo-500"
            />
          </div>
        )}

        {engine.provider === 'heygen' && (
          <>
            <div className="space-y-1">
              <label className="block text-[10px] font-bold uppercase tracking-wider text-slate-400">HeyGen Avatar ID (Opsional)</label>
              <input
                type="text"
                value={heygenAvatarId}
                onChange={(e) => setHeygenAvatarId(e.target.value)}
                placeholder="Default: Daisy-inskirt-20220818"
                className="w-full px-3 py-2 bg-slate-950 border border-slate-800 rounded-xl text-xs text-slate-200 placeholder:text-slate-600 focus:outline-none focus:border-indigo-500"
              />
            </div>
            <div className="space-y-1">
              <label className="block text-[10px] font-bold uppercase tracking-wider text-slate-400">HeyGen Voice ID (Opsional)</label>
              <input
                type="text"
                value={heygenVoiceId}
                onChange={(e) => setHeygenVoiceId(e.target.value)}
                placeholder="ID Suara HeyGen Indonesia / EN"
                className="w-full px-3 py-2 bg-slate-950 border border-slate-800 rounded-xl text-xs text-slate-200 placeholder:text-slate-600 focus:outline-none focus:border-indigo-500"
              />
            </div>
          </>
        )}

        {engine.provider === 'cloud_render' && (
          <>
            <div className="space-y-1">
              <label className="block text-[10px] font-bold uppercase tracking-wider text-slate-400">Creatomate Template ID</label>
              <input
                type="text"
                value={creatomateTemplateId}
                onChange={(e) => setCreatomateTemplateId(e.target.value)}
                placeholder="UUID Template Creatomate Anda"
                className="w-full px-3 py-2 bg-slate-950 border border-slate-800 rounded-xl text-xs text-slate-200 placeholder:text-slate-600 focus:outline-none focus:border-indigo-500"
              />
            </div>
            <div className="space-y-1">
              <label className="block text-[10px] font-bold uppercase tracking-wider text-slate-400">Shotstack Stage URL (Opsional)</label>
              <input
                type="url"
                value={shotstackStageUrl}
                onChange={(e) => setShotstackStageUrl(e.target.value)}
                placeholder="https://api.shotstack.io/edit/stage"
                className="w-full px-3 py-2 bg-slate-950 border border-slate-800 rounded-xl text-xs text-slate-200 placeholder:text-slate-600 focus:outline-none focus:border-indigo-500"
              />
            </div>
          </>
        )}

        {engine.supportsBaseUrl && (
          <div className="space-y-1">
            <label className="block text-[10px] font-bold uppercase tracking-wider text-slate-400">Gateway Base URL (EvoLink / Sand.ai / Custom)</label>
            <input
              type="url"
              value={baseUrl}
              onChange={(e) => setBaseUrl(e.target.value)}
              placeholder={engine.defaultBaseUrl || 'https://api.evolink.ai/v1'}
              className="w-full px-3 py-2 bg-slate-950 border border-slate-800 rounded-xl text-xs text-slate-200 placeholder:text-slate-600 focus:outline-none focus:border-indigo-500"
            />
          </div>
        )}

        <div className="space-y-1">
          <label className="block text-[10px] font-bold uppercase tracking-wider text-slate-400">Default Model</label>
          <select
            value={isCustomSelected ? '__custom__' : defaultModel}
            onChange={(e) => {
              const val = e.target.value
              if (val === '__custom__') {
                setCustomModel(knownModelIds.includes(defaultModel) ? '' : defaultModel)
                setDefaultModel('__custom__')
              } else {
                setDefaultModel(val)
              }
            }}
            className="w-full px-3 py-2 bg-slate-950 border border-slate-800 rounded-xl text-xs text-slate-200 focus:outline-none focus:border-indigo-500"
          >
            {engine.models.map((m) => (
              <option key={m.id} value={m.id}>{m.name} ({m.id})</option>
            ))}
            {engine.requiresApiKey && <option value="__custom__">+ Custom Model ID / Slug...</option>}
          </select>
        </div>

        {isCustomSelected && (
          <div className="space-y-1">
            <label className="block text-[10px] font-bold uppercase tracking-wider text-slate-400">Custom Model ID</label>
            <input
              type="text"
              value={customModel || (knownModelIds.includes(defaultModel) ? '' : (defaultModel === '__custom__' ? '' : defaultModel))}
              onChange={(e) => setCustomModel(e.target.value)}
              placeholder="Contoh: sand-ai/magi-2 atau bytedance/seedance-2.5"
              className="w-full px-3 py-2 bg-slate-950 border border-slate-800 rounded-xl text-xs text-slate-200 placeholder:text-slate-600 focus:outline-none focus:border-indigo-500"
            />
          </div>
        )}
      </div>

      {/* Actions & Test Result */}
      <div className="flex flex-wrap items-center justify-between gap-3 pt-2">
        <div className="flex items-center gap-2">
          <button
            type="submit"
            disabled={saving}
            className="px-4 py-2 bg-indigo-600 hover:bg-indigo-500 disabled:opacity-50 text-white rounded-xl text-xs font-bold cursor-pointer"
          >
            {saving ? 'Menyimpan...' : 'Simpan Konfigurasi'}
          </button>
          <button
            type="button"
            onClick={handleTest}
            disabled={testing}
            className="px-4 py-2 bg-slate-800 hover:bg-slate-700 border border-slate-700 text-slate-200 rounded-xl text-xs font-semibold cursor-pointer"
          >
            {testing ? 'Menguji...' : 'Test Koneksi'}
          </button>
        </div>

        {engine.docsUrl && (
          <a href={engine.docsUrl} target="_blank" rel="noopener noreferrer" className="text-[11px] text-indigo-400 hover:underline">
            Dokumentasi API →
          </a>
        )}
      </div>

      {testResult && (
        <div className={`p-2.5 rounded-xl text-xs border ${
          testResult.valid
            ? 'bg-emerald-500/10 border-emerald-500/30 text-emerald-300'
            : 'bg-red-500/10 border-red-500/30 text-red-300'
        }`}>
          {testResult.valid ? '✓ ' : '✕ '}
          {testResult.message}
        </div>
      )}
    </form>
  )
}

export default function StyleLibrary() {
  const [searchParams, setSearchParams] = useSearchParams()
  const activeTab = searchParams.get('tab') === 'engines' ? 'engines' : 'styles'

  const [styles, setStyles] = useState([])
  const [engines, setEngines] = useState([])
  const [loading, setLoading] = useState(true)
  const [previewTick, setPreviewTick] = useState(1)

  const [categoryFilter, setCategoryFilter] = useState('all')
  const [aspectFilter, setAspectFilter] = useState('all')
  const [selectedStyleId, setSelectedStyleId] = useState(() => localStorage.getItem('cliper_selectedStyleId') || '')

  const [detailStyle, setDetailStyle] = useState(null)
  const [regeneratingId, setRegeneratingId] = useState(null)

  const [showStyleForm, setShowStyleForm] = useState(false)
  const [editingStyle, setEditingStyle] = useState(null)
  const [formName, setFormName] = useState('')
  const [formCategory, setFormCategory] = useState('shorts')
  const [formDescription, setFormDescription] = useState('')
  const [formAspect, setFormAspect] = useState('9:16')
  const [formDuration, setFormDuration] = useState('30-60s')
  const [formRenderMode, setFormRenderMode] = useState('scene_based')
  const [formEngine, setFormEngine] = useState('local_ffmpeg')
  const [formModel, setFormModel] = useState('')
  const [formSubtitleStyle, setFormSubtitleStyle] = useState('tiktok-yellow')
  const [formNativeAudio, setFormNativeAudio] = useState(false)
  const [formScriptTpl, setFormScriptTpl] = useState('')
  const [formVisualStyle, setFormVisualStyle] = useState('')
  const [formPreviewFile, setFormPreviewFile] = useState(null)
  const [savingStyle, setSavingStyle] = useState(false)

  const [feedback, setFeedback] = useState(null)

  const notify = useCallback((type, message) => {
    setFeedback({ type, message })
    setTimeout(() => setFeedback((prev) => (prev?.message === message ? null : prev)), 5000)
  }, [])

  const refreshAll = useCallback(async () => {
    try {
      const [stylesRes, enginesRes] = await Promise.all([getVideoStyles(), getVideoEngines()])
      setStyles(stylesRes.data.styles || [])
      setEngines(enginesRes.data.engines || [])
    } catch (err) {
      notify('error', err.response?.data?.error || 'Gagal memuat Style Library & Engines')
    } finally {
      setLoading(false)
    }
  }, [notify])

  useEffect(() => {
    let active = true
    Promise.all([getVideoStyles(), getVideoEngines()])
      .then(([stylesRes, enginesRes]) => {
        if (!active) return
        setStyles(stylesRes.data.styles || [])
        setEngines(enginesRes.data.engines || [])
      })
      .catch((err) => {
        if (active) notify('error', err.response?.data?.error || 'Gagal memuat Style Library & Engines')
      })
      .finally(() => {
        if (active) setLoading(false)
      })
    return () => { active = false }
  }, [notify])

  const setTab = (tab) => {
    const next = new URLSearchParams(searchParams)
    if (tab === 'engines') next.set('tab', 'engines')
    else next.delete('tab')
    setSearchParams(next, { replace: true })
  }

  const handleSelectForStudio = (style) => {
    localStorage.setItem('cliper_selectedStyleId', style.id)
    setSelectedStyleId(style.id)
    notify('success', `Style "${style.name}" dipilih sebagai preset Studio aktif`)
  }

  const openCreateForm = () => {
    setEditingStyle(null)
    setFormName('')
    setFormCategory('shorts')
    setFormDescription('')
    setFormAspect('9:16')
    setFormDuration('30-60s')
    setFormRenderMode('scene_based')
    setFormEngine('local_ffmpeg')
    setFormModel('ffmpeg-kenburns')
    setFormSubtitleStyle('tiktok-yellow')
    setFormNativeAudio(false)
    setFormScriptTpl('')
    setFormVisualStyle('')
    setFormPreviewFile(null)
    setShowStyleForm(true)
  }

  const openEditForm = (style) => {
    setEditingStyle(style)
    setFormName(style.name || '')
    setFormCategory(style.category || 'shorts')
    setFormDescription(style.description || '')
    setFormAspect(style.aspectRatio || '9:16')
    setFormDuration(style.durationPreset || '30-60s')
    setFormRenderMode(style.renderMode || 'scene_based')
    setFormEngine(style.defaultEngine || 'local_ffmpeg')
    setFormModel(style.defaultModel || '')
    setFormSubtitleStyle(style.engineConfig?.subtitleStyle || 'tiktok-yellow')
    setFormNativeAudio(Boolean(style.engineConfig?.useNativeAudio))
    setFormScriptTpl(style.scriptPromptTemplate || '')
    setFormVisualStyle(style.visualPromptStyle || '')
    setFormPreviewFile(null)
    setShowStyleForm(true)
  }

  const handleSaveStyle = async (e) => {
    e.preventDefault()
    if (!formName.trim()) return
    setSavingStyle(true)
    try {
      const form = new FormData()
      form.append('name', formName.trim())
      form.append('category', formCategory)
      form.append('description', formDescription.trim())
      form.append('aspectRatio', formAspect)
      form.append('durationPreset', formDuration.trim() || '30-60s')
      form.append('renderMode', formRenderMode)
      form.append('defaultEngine', formEngine)
      form.append('defaultModel', formModel.trim())
      form.append('supportedEngines', JSON.stringify(Array.from(new Set([formEngine, 'local_ffmpeg']))))
      form.append('scriptPromptTemplate', formScriptTpl.trim())
      form.append('visualPromptStyle', formVisualStyle.trim())
      form.append('engineConfig', JSON.stringify({
        ...(editingStyle?.engineConfig || {}),
        subtitleStyle: formSubtitleStyle,
        useNativeAudio: formNativeAudio,
      }))
      if (formPreviewFile) {
        form.append('previewVideo', formPreviewFile)
      }

      if (editingStyle) {
        await updateVideoStyle(editingStyle.id, form)
        notify('success', `Style "${formName}" diperbarui`)
      } else {
        await createVideoStyle(form)
        notify('success', `Style kustom "${formName}" dibuat beserta video preview-nya!`)
      }

      setShowStyleForm(false)
      setEditingStyle(null)
      setPreviewTick((t) => t + 1)
      await refreshAll()
    } catch (err) {
      notify('error', err.response?.data?.error || 'Gagal menyimpan style')
    } finally {
      setSavingStyle(false)
    }
  }

  const handleDeleteStyle = async (style) => {
    if (!window.confirm(`Hapus style kustom "${style.name}"?`)) return
    try {
      await deleteVideoStyle(style.id)
      if (selectedStyleId === style.id) {
        localStorage.removeItem('cliper_selectedStyleId')
        setSelectedStyleId('')
      }
      if (detailStyle?.id === style.id) setDetailStyle(null)
      await refreshAll()
      notify('success', `Style "${style.name}" dihapus`)
    } catch (err) {
      notify('error', err.response?.data?.error || 'Gagal menghapus style')
    }
  }

  const handleRegeneratePreview = async (style) => {
    setRegeneratingId(style.id)
    try {
      const res = await regenerateStylePreview(style.id)
      const updated = res.data.style
      setPreviewTick((t) => t + 1)
      if (detailStyle?.id === style.id) setDetailStyle(updated)
      await refreshAll()
      notify('success', `Preview video "${style.name}" berhasil dibuat ulang`)
    } catch (err) {
      notify('error', err.response?.data?.error || 'Gagal membuat ulang preview video')
    } finally {
      setRegeneratingId(null)
    }
  }

  const filteredStyles = styles.filter((s) => {
    if (categoryFilter !== 'all' && s.category !== categoryFilter) return false
    if (aspectFilter !== 'all' && s.aspectRatio !== aspectFilter) return false
    return true
  })

  const selectedEngineMeta = engines.find((e) => e.provider === formEngine)

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight bg-gradient-to-r from-indigo-400 via-purple-300 to-pink-400 bg-clip-text text-transparent">
            Style Library &amp; AI Video Engines
          </h1>
          <p className="text-xs sm:text-sm text-slate-400 mt-1">
            Pilih preset gaya video lengkap dengan contoh video, atau integrasikan mesin AI Video pihak ketiga (MAGI-2, Seedance 2.5, Fal.ai, Replicate, HeyGen, Creatify).
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 self-start">
          <Link
            to="/studio"
            className="px-4 py-2.5 bg-slate-800 hover:bg-slate-700 border border-slate-700 text-slate-200 rounded-xl text-xs font-bold transition-colors"
          >
            Buka AI Video Studio →
          </Link>
          {activeTab === 'styles' && (
            <button
              type="button"
              onClick={openCreateForm}
              className="px-4 py-2.5 bg-indigo-600 hover:bg-indigo-500 text-white rounded-xl text-xs font-bold transition-all inline-flex items-center gap-2 cursor-pointer shadow-lg shadow-indigo-600/20"
            >
              <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24" strokeWidth="2.5">
                <path strokeLinecap="round" strokeLinejoin="round" d="M12 4.5v15m7.5-7.5h-15" />
              </svg>
              Buat Custom Style
            </button>
          )}
        </div>
      </div>

      {/* Top Tabs */}
      <div className="flex bg-slate-900/50 p-1.5 rounded-2xl border border-slate-800 max-w-2xl">
        <button
          type="button"
          onClick={() => setTab('styles')}
          className={`flex-1 py-2.5 px-4 rounded-xl text-xs font-bold transition-all cursor-pointer ${
            activeTab === 'styles'
              ? 'bg-indigo-600 text-white shadow-lg shadow-indigo-600/20'
              : 'text-slate-400 hover:text-slate-200'
          }`}
        >
          🎬 Galeri Style &amp; Contoh Video ({styles.length})
        </button>
        <button
          type="button"
          onClick={() => setTab('engines')}
          className={`flex-1 py-2.5 px-4 rounded-xl text-xs font-bold transition-all cursor-pointer ${
            activeTab === 'engines'
              ? 'bg-indigo-600 text-white shadow-lg shadow-indigo-600/20'
              : 'text-slate-400 hover:text-slate-200'
          }`}
        >
          ⚡ Integrasi Mesin AI Video ({engines.filter((e) => e.configured).length}/{engines.length} Aktif)
        </button>
      </div>

      {/* Feedback Banner */}
      {feedback && (
        <div className={`p-3.5 rounded-xl border text-xs font-medium flex items-center justify-between ${
          feedback.type === 'success'
            ? 'bg-emerald-500/10 border-emerald-500/30 text-emerald-300'
            : 'bg-red-500/10 border-red-500/30 text-red-300'
        }`}>
          <span>{feedback.message}</span>
          <button type="button" onClick={() => setFeedback(null)} className="opacity-70 hover:opacity-100 ml-4 cursor-pointer">✕</button>
        </div>
      )}

      {/* TAB 1: STYLE GALLERY */}
      {activeTab === 'styles' && (
        <div className="space-y-6">
          {/* Custom Style Form */}
          {showStyleForm && (
            <form onSubmit={handleSaveStyle} className="bg-slate-900/70 border border-indigo-500/30 rounded-2xl p-6 space-y-4 shadow-2xl">
              <div className="flex items-center justify-between border-b border-slate-800 pb-3">
                <h2 className="text-sm font-bold text-slate-100">
                  {editingStyle ? `Edit Style: ${editingStyle.name}` : 'Buat Custom Video Style Baru'}
                </h2>
                <button type="button" onClick={() => setShowStyleForm(false)} className="text-xs text-slate-400 hover:text-slate-200 cursor-pointer">Batal</button>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                <div className="space-y-1">
                  <label className="block text-[10px] font-bold uppercase text-slate-400">Nama Style *</label>
                  <input
                    type="text"
                    required
                    value={formName}
                    onChange={(e) => setFormName(e.target.value)}
                    placeholder="Contoh: Iklan Sepatu Seedance 2.5"
                    className="w-full px-3 py-2 bg-slate-950 border border-slate-800 rounded-xl text-xs text-slate-100 focus:outline-none focus:border-indigo-500"
                  />
                </div>
                <div className="space-y-1">
                  <label className="block text-[10px] font-bold uppercase text-slate-400">Kategori</label>
                  <select
                    value={formCategory}
                    onChange={(e) => setFormCategory(e.target.value)}
                    className="w-full px-3 py-2 bg-slate-950 border border-slate-800 rounded-xl text-xs text-slate-100 focus:outline-none focus:border-indigo-500"
                  >
                    {CATEGORY_OPTIONS.filter((c) => c.value !== 'all').map((c) => (
                      <option key={c.value} value={c.value}>{c.label}</option>
                    ))}
                  </select>
                </div>
                <div className="space-y-1">
                  <label className="block text-[10px] font-bold uppercase text-slate-400">Mode Render</label>
                  <select
                    value={formRenderMode}
                    onChange={(e) => setFormRenderMode(e.target.value)}
                    className="w-full px-3 py-2 bg-slate-950 border border-slate-800 rounded-xl text-xs text-slate-100 focus:outline-none focus:border-indigo-500"
                  >
                    <option value="scene_based">Scene-Based (Lokal / Klip AI per Scene)</option>
                    <option value="turnkey_full_video">Turnkey Video Utuh (HeyGen / Creatify)</option>
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
                <div className="space-y-1">
                  <label className="block text-[10px] font-bold uppercase text-slate-400">Rasio Aspek</label>
                  <select
                    value={formAspect}
                    onChange={(e) => setFormAspect(e.target.value)}
                    className="w-full px-3 py-2 bg-slate-950 border border-slate-800 rounded-xl text-xs text-slate-100 focus:outline-none focus:border-indigo-500"
                  >
                    <option value="9:16">9:16 (Shorts/TikTok/Reels)</option>
                    <option value="16:9">16:9 (YouTube Landscape)</option>
                    <option value="1:1">1:1 (Feed Persegi)</option>
                  </select>
                </div>
                <div className="space-y-1">
                  <label className="block text-[10px] font-bold uppercase text-slate-400">Preset Durasi</label>
                  <input
                    type="text"
                    value={formDuration}
                    onChange={(e) => setFormDuration(e.target.value)}
                    placeholder="30-60s / 5-15m"
                    className="w-full px-3 py-2 bg-slate-950 border border-slate-800 rounded-xl text-xs text-slate-100 focus:outline-none focus:border-indigo-500"
                  />
                </div>
                <div className="space-y-1">
                  <label className="block text-[10px] font-bold uppercase text-slate-400">Default Engine</label>
                  <select
                    value={formEngine}
                    onChange={(e) => {
                      const nextProvider = e.target.value
                      setFormEngine(nextProvider)
                      const meta = engines.find((x) => x.provider === nextProvider)
                      if (meta?.models?.[0]?.id) setFormModel(meta.models[0].id)
                      if (meta?.renderMode) setFormRenderMode(meta.renderMode)
                    }}
                    className="w-full px-3 py-2 bg-slate-950 border border-slate-800 rounded-xl text-xs text-slate-100 focus:outline-none focus:border-indigo-500"
                  >
                    {engines.map((eng) => (
                      <option key={eng.provider} value={eng.provider}>{eng.name}</option>
                    ))}
                  </select>
                </div>
                <div className="space-y-1">
                  <label className="block text-[10px] font-bold uppercase text-slate-400">Default Model ID</label>
                  <input
                    type="text"
                    list="engine-models-datalist"
                    value={formModel}
                    onChange={(e) => setFormModel(e.target.value)}
                    placeholder="bytedance/seedance-2.5/text-to-video"
                    className="w-full px-3 py-2 bg-slate-950 border border-slate-800 rounded-xl text-xs text-slate-100 focus:outline-none focus:border-indigo-500"
                  />
                  <datalist id="engine-models-datalist">
                    {(selectedEngineMeta?.models || []).map((m) => (
                      <option key={m.id} value={m.id}>{m.name}</option>
                    ))}
                  </datalist>
                </div>
              </div>

              <div className="space-y-1">
                <label className="block text-[10px] font-bold uppercase text-slate-400">Deskripsi Style</label>
                <textarea
                  rows={2}
                  value={formDescription}
                  onChange={(e) => setFormDescription(e.target.value)}
                  placeholder="Jelaskan ciri khas style video ini..."
                  className="w-full px-3 py-2 bg-slate-950 border border-slate-800 rounded-xl text-xs text-slate-100 focus:outline-none focus:border-indigo-500 resize-none"
                />
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div className="space-y-1">
                  <label className="block text-[10px] font-bold uppercase text-slate-400">Template Instruksi Naskah AI</label>
                  <textarea
                    rows={2}
                    value={formScriptTpl}
                    onChange={(e) => setFormScriptTpl(e.target.value)}
                    placeholder="Instruksi untuk DeepSeek saat menyusun storyboard..."
                    className="w-full px-3 py-2 bg-slate-950 border border-slate-800 rounded-xl text-xs text-slate-100 focus:outline-none focus:border-indigo-500 resize-none"
                  />
                </div>
                <div className="space-y-1">
                  <label className="block text-[10px] font-bold uppercase text-slate-400">Gaya Prompt Visual AI</label>
                  <textarea
                    rows={2}
                    value={formVisualStyle}
                    onChange={(e) => setFormVisualStyle(e.target.value)}
                    placeholder="Cinematic 8k, commercial product lighting, smooth dolly..."
                    className="w-full px-3 py-2 bg-slate-950 border border-slate-800 rounded-xl text-xs text-slate-100 focus:outline-none focus:border-indigo-500 resize-none"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-3 gap-4 items-center">
                <div className="space-y-1">
                  <label className="block text-[10px] font-bold uppercase text-slate-400">Subtitle Style</label>
                  <select
                    value={formSubtitleStyle}
                    onChange={(e) => setFormSubtitleStyle(e.target.value)}
                    className="w-full px-3 py-2 bg-slate-950 border border-slate-800 rounded-xl text-xs text-slate-100 focus:outline-none focus:border-indigo-500"
                  >
                    {SUBTITLE_STYLES.map((s) => (
                      <option key={s.value} value={s.value}>{s.label}</option>
                    ))}
                  </select>
                </div>

                <div className="space-y-1">
                  <label className="block text-[10px] font-bold uppercase text-slate-400">Upload Contoh Video (Opsional)</label>
                  <input
                    type="file"
                    accept=".mp4,.webm,.mov"
                    onChange={(e) => setFormPreviewFile(e.target.files?.[0] || null)}
                    className="w-full px-3 py-1.5 bg-slate-950 border border-slate-800 rounded-xl text-xs text-slate-400 file:mr-2 file:py-1 file:px-2 file:rounded-lg file:border-0 file:bg-indigo-600/20 file:text-indigo-300 file:text-[11px] cursor-pointer"
                  />
                </div>

                <label className="flex items-center gap-2 text-xs text-slate-300 pt-4 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={formNativeAudio}
                    onChange={(e) => setFormNativeAudio(e.target.checked)}
                    className="rounded border-slate-700 bg-slate-950 text-indigo-500"
                  />
                  <span>Gunakan Native Audio AI (MAGI-2 / Seedance 2.5)</span>
                </label>
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="submit"
                  disabled={savingStyle || !formName.trim()}
                  className="px-5 py-2.5 bg-indigo-600 hover:bg-indigo-500 disabled:opacity-50 text-white rounded-xl text-xs font-bold cursor-pointer"
                >
                  {savingStyle ? 'Menyimpan...' : editingStyle ? 'Simpan Perubahan' : 'Simpan & Buat Preview'}
                </button>
              </div>
            </form>
          )}

          {/* Filters */}
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
            <div className="flex flex-wrap gap-1.5">
              {CATEGORY_OPTIONS.map((c) => (
                <button
                  key={c.value}
                  type="button"
                  onClick={() => setCategoryFilter(c.value)}
                  className={`px-3 py-1.5 rounded-xl text-xs font-semibold border transition-all cursor-pointer ${
                    categoryFilter === c.value
                      ? 'bg-indigo-600/20 border-indigo-500 text-indigo-300'
                      : 'bg-slate-900/40 border-slate-800 text-slate-400 hover:text-slate-200'
                  }`}
                >
                  {c.label}
                </button>
              ))}
            </div>

            <div className="flex flex-wrap gap-1.5">
              {ASPECT_OPTIONS.map((a) => (
                <button
                  key={a.value}
                  type="button"
                  onClick={() => setAspectFilter(a.value)}
                  className={`px-3 py-1.5 rounded-xl text-xs font-semibold border transition-all cursor-pointer ${
                    aspectFilter === a.value
                      ? 'bg-purple-600/20 border-purple-500 text-purple-300'
                      : 'bg-slate-900/40 border-slate-800 text-slate-400 hover:text-slate-200'
                  }`}
                >
                  {a.label}
                </button>
              ))}
            </div>
          </div>

          {/* Grid */}
          {loading ? (
            <div className="py-16 text-center text-xs text-slate-500">Memuat galeri style &amp; contoh video...</div>
          ) : filteredStyles.length === 0 ? (
            <div className="py-16 text-center text-xs text-slate-500 border border-dashed border-slate-800 rounded-2xl">
              Tidak ada style yang cocok dengan filter ini.
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
              {filteredStyles.map((style) => (
                <StylePreviewCard
                  key={style.id}
                  style={style}
                  isSelected={selectedStyleId === style.id}
                  previewTick={previewTick}
                  onSelectForStudio={handleSelectForStudio}
                  onOpenDetail={setDetailStyle}
                  onEdit={openEditForm}
                  onDelete={handleDeleteStyle}
                />
              ))}
            </div>
          )}
        </div>
      )}

      {/* TAB 2: AI VIDEO ENGINES INTEGRATION */}
      {activeTab === 'engines' && (
        <div className="space-y-8">
          <div className="p-4 rounded-2xl bg-indigo-500/10 border border-indigo-500/25 text-xs text-slate-300 leading-relaxed">
            <strong>Arsitektur Multi-Engine:</strong> Anda bebas memilih mesin lokal gratis (FFmpeg) maupun API AI Video pihak ketiga seperti{' '}
            <strong>MAGI-2 (Sand.ai)</strong>, <strong>ByteDance Seedance 2.5</strong>, <strong>Fal.ai</strong>, <strong>Replicate</strong>,{' '}
            serta generator video iklan/avatar utuh seperti <strong>HeyGen</strong> &amp; <strong>Creatify</strong>. Semua API Key disimpan terenkripsi AES-256-GCM di server.
          </div>

          {ENGINE_CATEGORY_GROUPS.map((group) => {
            const list = engines.filter((e) => e.category === group.key)
            if (list.length === 0) return null
            return (
              <div key={group.key} className="space-y-3">
                <h2 className="text-xs font-bold uppercase tracking-wider text-slate-400">{group.title}</h2>
                <div className="space-y-4">
                  {list.map((engine) => (
                    <EngineConfigCard
                      key={engine.provider}
                      engine={engine}
                      onSaved={refreshAll}
                      onNotify={notify}
                    />
                  ))}
                </div>
              </div>
            )
          })}
        </div>
      )}

      {/* STYLE DETAIL & PREVIEW MODAL */}
      {detailStyle && (
        <div className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-center justify-center p-4" onClick={() => setDetailStyle(null)}>
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-3xl bg-slate-900 border border-slate-700 rounded-2xl overflow-hidden shadow-2xl max-h-[90vh] flex flex-col"
          >
            <div className="px-5 py-4 border-b border-slate-800 flex items-center justify-between">
              <div>
                <h3 className="text-base font-bold text-slate-100">{detailStyle.name}</h3>
                <p className="text-xs text-slate-400">
                  {detailStyle.aspectRatio} • {detailStyle.durationPreset} • {detailStyle.renderMode === 'turnkey_full_video' ? 'Video Utuh (Turnkey)' : 'Scene-Based'}
                </p>
              </div>
              <button type="button" onClick={() => setDetailStyle(null)} className="text-slate-400 hover:text-slate-100 text-sm cursor-pointer">✕</button>
            </div>

            <div className="p-5 overflow-y-auto space-y-4">
              {detailStyle.previewVideoUrl && (
                <div className="bg-slate-950 rounded-xl overflow-hidden border border-slate-800 flex justify-center">
                  <video
                    src={`${detailStyle.previewVideoUrl}?v=${previewTick}`}
                    controls
                    autoPlay
                    loop
                    className="max-h-[340px] w-full object-contain"
                  />
                </div>
              )}

              <p className="text-xs text-slate-300 leading-relaxed">{detailStyle.description}</p>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs">
                <div className="p-3 rounded-xl bg-slate-950/70 border border-slate-800 space-y-1">
                  <div className="text-[10px] font-bold uppercase text-slate-500">Default Engine &amp; Model</div>
                  <div className="font-semibold text-indigo-300">{detailStyle.defaultEngine}</div>
                  {detailStyle.defaultModel && <div className="font-mono text-[11px] text-slate-300">{detailStyle.defaultModel}</div>}
                  <div className="text-[11px] text-slate-500 pt-1">
                    Didukung: {(detailStyle.supportedEngines || []).join(', ')}
                  </div>
                </div>
                <div className="p-3 rounded-xl bg-slate-950/70 border border-slate-800 space-y-1">
                  <div className="text-[10px] font-bold uppercase text-slate-500">Pengaturan Visual &amp; Subtitle</div>
                  <div className="text-slate-300">Subtitle: <strong>{detailStyle.engineConfig?.subtitleStyle || 'tiktok-yellow'}</strong></div>
                  <div className="text-slate-300">Motion: <strong>{detailStyle.engineConfig?.motion || 'zoom_in'}</strong></div>
                  <div className="text-slate-300">Native Audio AI: <strong>{detailStyle.engineConfig?.useNativeAudio ? 'Ya' : 'Tidak (TTS/Backsound)'}</strong></div>
                </div>
              </div>

              {detailStyle.scriptPromptTemplate && (
                <div className="p-3 rounded-xl bg-slate-950/70 border border-slate-800 space-y-1">
                  <div className="text-[10px] font-bold uppercase text-slate-500">Template Naskah AI (DeepSeek)</div>
                  <p className="text-xs text-slate-300 leading-relaxed">{detailStyle.scriptPromptTemplate}</p>
                </div>
              )}

              {detailStyle.visualPromptStyle && (
                <div className="p-3 rounded-xl bg-slate-950/70 border border-slate-800 space-y-1">
                  <div className="text-[10px] font-bold uppercase text-slate-500">Gaya Prompt Visual</div>
                  <p className="text-xs text-slate-400 leading-relaxed">{detailStyle.visualPromptStyle}</p>
                </div>
              )}
            </div>

            <div className="px-5 py-3.5 border-t border-slate-800 flex flex-wrap items-center justify-between gap-2 bg-slate-950/50">
              <button
                type="button"
                onClick={() => handleRegeneratePreview(detailStyle)}
                disabled={regeneratingId === detailStyle.id}
                className="px-3.5 py-2 rounded-xl text-xs font-semibold bg-slate-800 hover:bg-slate-700 text-slate-200 cursor-pointer"
              >
                {regeneratingId === detailStyle.id ? 'Merender Preview...' : '↻ Regenerate Preview Video'}
              </button>

              <button
                type="button"
                onClick={() => { handleSelectForStudio(detailStyle); setDetailStyle(null) }}
                className="px-4 py-2 rounded-xl text-xs font-bold bg-indigo-600 hover:bg-indigo-500 text-white cursor-pointer"
              >
                Gunakan Style Ini di Studio
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
