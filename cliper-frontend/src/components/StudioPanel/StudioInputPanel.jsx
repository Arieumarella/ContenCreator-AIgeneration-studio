import { useState, useEffect } from 'react'
import { Link } from 'react-router-dom'
import { useBrands } from '../../context/BrandContext'
import AssetPickerBar from '../Assets/AssetPickerBar'
import EngineCostCard from './EngineCostCard'
import { getVideoStyles, getVideoEngines, getBrandDetail, getVoiceProfiles } from '../../services/api'

const DURATION_OPTIONS = [
  { value: '15-30s', label: '15-30s', desc: 'Iklan / Hook Cepat' },
  { value: '30-60s', label: '30-60s', desc: 'Shorts / Reels / TikTok' },
  { value: '1-3m', label: '1-3 Menit', desc: 'Explainer / Review' },
  { value: '5-15m', label: '5-15 Menit', desc: 'YouTube Dokumenter' },
]

const SUBTITLE_STYLES = [
  { value: 'tiktok-yellow', label: 'TikTok Yellow' },
  { value: 'neon-green', label: 'Neon Green' },
  { value: 'cyberpunk', label: 'Cyberpunk' },
  { value: 'hormozi-box', label: 'Hormozi Box' },
  { value: 'classic-white', label: 'Classic White' },
  { value: 'hot-pink', label: 'Hot Pink' },
]

function formatRupiah(val) {
  if (val === null || val === undefined || val === '') return ''
  return new Intl.NumberFormat('id-ID', { style: 'currency', currency: 'IDR', maximumFractionDigits: 0 }).format(val)
}

export default function StudioInputPanel({ onGenerate, isLoading }) {
  const { activeBrand, activeBrandId } = useBrands()

  const [prompt, setPrompt] = useState(() => localStorage.getItem('studio_prompt') || '')
  const [styleId, setStyleId] = useState(() => localStorage.getItem('cliper_selectedStyleId') || '')
  const [productId, setProductId] = useState('')
  const [aspectRatio, setAspectRatio] = useState('9:16')
  const [durationPreset, setDurationPreset] = useState('30-60s')
  const [engineProvider, setEngineProvider] = useState('local_ffmpeg')
  const [engineModel, setEngineModel] = useState('ffmpeg-kenburns')
  const [renderMode, setRenderMode] = useState('scene_based')
  const [subtitleStyle, setSubtitleStyle] = useState('tiktok-yellow')
  const [useSubtitle, setUseSubtitle] = useState(true)
  const [useNativeAudio, setUseNativeAudio] = useState(false)
  const [ttsEngine, setTtsEngine] = useState('edge')
  const [ttsGender, setTtsGender] = useState('male')
  const [voiceProfileId, setVoiceProfileId] = useState('')
  const [voiceProfiles, setVoiceProfiles] = useState([])
  const [showAdvanced, setShowAdvanced] = useState(false)

  const [styles, setStyles] = useState([])
  const [engines, setEngines] = useState([])
  const [products, setProducts] = useState([])
  const [attachedByBrand, setAttachedByBrand] = useState({})

  useEffect(() => {
    localStorage.setItem('studio_prompt', prompt)
  }, [prompt])

  const applyStyleDefaults = (styleObj) => {
    if (!styleObj) return
    setStyleId(styleObj.id)
    localStorage.setItem('cliper_selectedStyleId', styleObj.id)
    if (styleObj.aspectRatio) setAspectRatio(styleObj.aspectRatio)
    if (styleObj.durationPreset) setDurationPreset(styleObj.durationPreset)
    if (styleObj.defaultEngine) setEngineProvider(styleObj.defaultEngine)
    if (styleObj.defaultModel !== undefined) setEngineModel(styleObj.defaultModel || '')
    if (styleObj.renderMode) setRenderMode(styleObj.renderMode)
    if (styleObj.engineConfig?.subtitleStyle) setSubtitleStyle(styleObj.engineConfig.subtitleStyle)
    setUseNativeAudio(Boolean(styleObj.engineConfig?.useNativeAudio))
  }

  useEffect(() => {
    let active = true
    Promise.all([getVideoStyles(), getVideoEngines()])
      .then(([sRes, eRes]) => {
        if (!active) return
        const styleList = sRes.data.styles || []
        const engineList = eRes.data.engines || []
        setStyles(styleList)
        setEngines(engineList)

        const savedId = localStorage.getItem('cliper_selectedStyleId')
        const matched = styleList.find((s) => s.id === savedId) || styleList[0]
        if (matched) {
          setStyleId(matched.id)
          setAspectRatio(matched.aspectRatio || '9:16')
          setDurationPreset(matched.durationPreset || '30-60s')
          setEngineProvider(matched.defaultEngine || 'local_ffmpeg')
          setEngineModel(matched.defaultModel || '')
          setRenderMode(matched.renderMode || 'scene_based')
          if (matched.engineConfig?.subtitleStyle) setSubtitleStyle(matched.engineConfig.subtitleStyle)
          setUseNativeAudio(Boolean(matched.engineConfig?.useNativeAudio))
        }
      })
      .catch(() => {})
    return () => { active = false }
  }, [])

  useEffect(() => {
    let active = true
    const isStoreBrand = activeBrand && (activeBrand.brandType === 'store' || activeBrand.brandType === 'hybrid')
    if (!activeBrandId || !isStoreBrand) {
      Promise.resolve().then(() => {
        if (!active) return
        setProducts([])
        setProductId('')
      })
      return () => { active = false }
    }

    getBrandDetail(activeBrandId)
      .then((res) => {
        if (!active) return
        const list = res.data.products || []
        setProducts(list)
        setProductId((prev) => (list.some((p) => p.id === prev) ? prev : ''))
      })
      .catch(() => {
        if (active) setProducts([])
      })

    return () => { active = false }
  }, [activeBrandId, activeBrand])

  useEffect(() => {
    let active = true
    getVoiceProfiles({
      ...(activeBrandId ? { brandId: activeBrandId, includeGlobal: 'true' } : {}),
    })
      .then((res) => {
        if (!active) return
        const list = res.data?.voices || []
        setVoiceProfiles(list)
        setVoiceProfileId((prev) => {
          if (prev && list.some((v) => v.id === prev)) return prev
          const preferred = list.find((v) => v.brandId === activeBrandId && v.isDefault)
            || list.find((v) => v.isDefault)
            || list[0]
          return preferred?.id || ''
        })
      })
      .catch(() => {
        if (active) setVoiceProfiles([])
      })
    return () => { active = false }
  }, [activeBrandId])

  const selectedStyle = styles.find((s) => s.id === styleId) || null
  const selectedEngine = engines.find((e) => e.provider === engineProvider) || null
  const selectedProduct = products.find((p) => p.id === productId) || null
  const showProductSection = activeBrand && (activeBrand.brandType === 'store' || activeBrand.brandType === 'hybrid')
  const engineNeedsKey = selectedEngine?.requiresApiKey && !selectedEngine?.configured
  const brandBucketKey = activeBrandId || '__global__'
  const attachedAssetIds = attachedByBrand[brandBucketKey] || []

  const triggerSubmit = (autoRender) => {
    if (!prompt.trim() || isLoading) return
    onGenerate({
      prompt: prompt.trim(),
      brandId: activeBrandId || null,
      productId: productId || null,
      styleId: styleId || null,
      attachedAssetIds,
      engineProvider,
      engineModel: engineModel.trim() || null,
      renderMode,
      aspectRatio,
      durationPreset,
      subtitleStyle,
      useSubtitle,
      useNativeAudio,
      ttsEngine,
      ttsGender,
      voiceProfileId: ttsEngine === 'voice_clone' ? (voiceProfileId || null) : null,
      autoRender,
    })
  }

  return (
    <section className="space-y-6 max-w-4xl mx-auto">
      <div className="text-center space-y-2 mt-2">
        <h1 className="text-3xl sm:text-4xl font-extrabold tracking-tight bg-gradient-to-r from-indigo-400 via-purple-300 to-pink-400 bg-clip-text text-transparent">
          AI Video Studio
        </h1>
        <p className="text-xs sm:text-sm text-slate-400 max-w-xl mx-auto leading-relaxed">
          Buat video pendek, iklan afiliasi produk, maupun dokumenter YouTube lengkap dengan Storyboard Editor, Style Library, dan pilihan Engine Lokal / AI Video Pihak Ketiga.
        </p>
      </div>

      <div className="bg-slate-900/35 border border-slate-800/80 rounded-2xl p-6 md:p-7 backdrop-blur-md shadow-2xl relative overflow-hidden space-y-6">
        <div className="absolute top-0 left-0 w-full h-[2px] bg-gradient-to-r from-transparent via-indigo-500/40 to-transparent" />

        {/* 1. Style Picker */}
        <div className="space-y-2.5">
          <div className="flex items-center justify-between gap-2">
            <label className="block text-[10px] font-bold text-slate-400 uppercase tracking-wider">
              1. Pilih Gaya / Style Video
            </label>
            <Link to="/styles" className="text-[11px] font-semibold text-indigo-400 hover:underline">
              Lihat Contoh Video &amp; Galeri Style →
            </Link>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5">
            {styles.slice(0, 8).map((s) => {
              const isSelected = styleId === s.id
              return (
                <button
                  key={s.id}
                  type="button"
                  disabled={isLoading}
                  onClick={() => applyStyleDefaults(s)}
                  className={`p-3 rounded-xl border text-left transition-all cursor-pointer space-y-1 ${
                    isSelected
                      ? 'bg-indigo-600/15 border-indigo-500 text-indigo-200 shadow-md shadow-indigo-500/10'
                      : 'bg-slate-950/45 border-slate-800 text-slate-400 hover:border-slate-700 hover:text-slate-200'
                  }`}
                >
                  <div className="text-xs font-bold line-clamp-1">{s.name}</div>
                  <div className="flex items-center gap-1.5 text-[10px] text-slate-500">
                    <span>{s.aspectRatio}</span>
                    <span>•</span>
                    <span>{s.durationPreset}</span>
                  </div>
                </button>
              )
            })}
          </div>

          {selectedStyle && (
            <div className="px-3.5 py-2.5 rounded-xl bg-slate-950/60 border border-slate-800/90 text-xs text-slate-400 flex flex-wrap items-center justify-between gap-2">
              <span className="line-clamp-1">{selectedStyle.description}</span>
              <span className="px-2 py-0.5 rounded bg-indigo-500/15 border border-indigo-500/30 text-indigo-300 text-[10px] font-semibold shrink-0">
                {selectedStyle.renderMode === 'turnkey_full_video' ? 'Mode Video Utuh' : 'Mode Storyboard / Scene'}
              </span>
            </div>
          )}
        </div>

        {/* 2. Optional Product Picker (Only for Store / Hybrid Workspaces) */}
        {showProductSection && (
          <div className="space-y-2 p-4 rounded-xl bg-emerald-500/5 border border-emerald-500/20">
            <div className="flex items-center justify-between gap-2">
              <label className="block text-[10px] font-bold text-emerald-300 uppercase tracking-wider">
                Produk Katalog Toko ({activeBrand.name})
              </label>
              <Link to={`/workspace?brandId=${activeBrand.id}`} className="text-[11px] text-emerald-400 hover:underline">
                Kelola Katalog Produk →
              </Link>
            </div>
            <select
              value={productId}
              onChange={(e) => {
                const pid = e.target.value
                setProductId(pid)
                const prod = products.find((p) => p.id === pid)
                if (prod && !prompt.trim()) {
                  setPrompt(`Video promosi dan review jujur untuk ${prod.name}`)
                }
              }}
              disabled={isLoading}
              className="w-full px-3 py-2.5 bg-slate-950 border border-slate-800 rounded-xl text-xs text-slate-200 focus:outline-none focus:border-emerald-500"
            >
              <option value="">-- Tanpa Produk Spesifik (Prompt Bebas) --</option>
              {products.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name} {p.promoPrice ? `(${formatRupiah(p.promoPrice)})` : p.price ? `(${formatRupiah(p.price)})` : ''} • {p.assets?.length || 0} aset
                </option>
              ))}
            </select>
            {selectedProduct && (
              <p className="text-[11px] text-slate-400">
                Foto/video produk akan otomatis masuk ke scene storyboard beserta info harga &amp; link affiliate.
              </p>
            )}
          </div>
        )}

        {/* 3. Multi-Asset Picker (PDF/TXT Grounding, Images, B-Roll, Stock HD) */}
        <AssetPickerBar
          brandId={activeBrandId || null}
          brandName={activeBrand?.name || null}
          selectedIds={attachedAssetIds}
          onChange={(nextIds) => setAttachedByBrand((prev) => ({ ...prev, [brandBucketKey]: nextIds }))}
          allowedTypes={['image', 'pdf', 'text', 'video']}
          disabled={isLoading}
        />

        {/* 4. Topic / Brief Input */}
        <div className="space-y-2">
          <label className="block text-[10px] font-bold text-slate-400 uppercase tracking-wider">
            2. Topik, Ide Cerita, atau Brief Video *
          </label>
          <textarea
            value={prompt}
            onChange={(e) => setPrompt(e.target.value)}
            disabled={isLoading}
            rows={3}
            placeholder={
              activeBrand?.brandType === 'store'
                ? 'Contoh: Review kelebihan sepatu lari ringan anti slip untuk pemula + promo gajian...'
                : 'Contoh: Mengapa waktu melambat di dekat lubang hitam menurut Relativitas Einstein...'
            }
            className="w-full px-4 py-3 bg-slate-950/60 border border-slate-800 rounded-xl text-xs text-slate-100 placeholder:text-slate-600 focus:outline-none focus:border-indigo-500 resize-none"
          />
        </div>

        {/* 4. Duration, Aspect Ratio & Engine Selection */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
          {/* Duration */}
          <div className="space-y-2">
            <label className="block text-[10px] font-bold text-slate-400 uppercase tracking-wider">Durasi Target</label>
            <div className="grid grid-cols-2 gap-2">
              {DURATION_OPTIONS.map((d) => (
                <button
                  key={d.value}
                  type="button"
                  disabled={isLoading}
                  onClick={() => setDurationPreset(d.value)}
                  className={`p-2.5 rounded-xl border text-left transition-all cursor-pointer ${
                    durationPreset === d.value
                      ? 'bg-indigo-600/15 border-indigo-500 text-indigo-300'
                      : 'bg-slate-950/40 border-slate-800 text-slate-400 hover:border-slate-700'
                  }`}
                >
                  <div className="text-xs font-bold">{d.label}</div>
                  <div className="text-[10px] text-slate-500">{d.desc}</div>
                </button>
              ))}
            </div>
          </div>

          {/* Aspect Ratio + Engine */}
          <div className="space-y-4">
            <div className="space-y-2">
              <label className="block text-[10px] font-bold text-slate-400 uppercase tracking-wider">Rasio Aspek</label>
              <div className="grid grid-cols-3 gap-2">
                {['9:16', '16:9', '1:1'].map((ar) => (
                  <button
                    key={ar}
                    type="button"
                    disabled={isLoading}
                    onClick={() => setAspectRatio(ar)}
                    className={`py-2 px-3 rounded-xl border text-xs font-bold transition-all cursor-pointer ${
                      aspectRatio === ar
                        ? 'bg-indigo-600/15 border-indigo-500 text-indigo-300'
                        : 'bg-slate-950/40 border-slate-800 text-slate-400 hover:border-slate-700'
                    }`}
                  >
                    {ar === '9:16' ? '9:16 Shorts' : ar === '16:9' ? '16:9 YT' : '1:1 Feed'}
                  </button>
                ))}
              </div>
            </div>

            <div className="space-y-2">
              <label className="block text-[10px] font-bold text-slate-400 uppercase tracking-wider">Engine Pembuat Video</label>

              {/* Quick Engine Tier Selector */}
              <div className="grid grid-cols-3 gap-1.5">
                <button
                  type="button"
                  disabled={isLoading}
                  onClick={() => {
                    setEngineProvider('local_ffmpeg')
                    setEngineModel('ffmpeg-kenburns')
                    setRenderMode('scene_based')
                  }}
                  className={`p-2 rounded-xl border text-left transition-all cursor-pointer ${
                    engineProvider === 'local_ffmpeg'
                      ? 'bg-emerald-500/15 border-emerald-500 text-emerald-200'
                      : 'bg-slate-950/40 border-slate-800 text-slate-400 hover:border-slate-700'
                  }`}
                >
                  <div className="text-[11px] font-bold">Lokal Gratis</div>
                  <div className="text-[9px] text-slate-500">FFmpeg CPU $0</div>
                </button>
                <button
                  type="button"
                  disabled={isLoading}
                  onClick={() => {
                    const picked = engines.find((x) => x.category === 'aggregator' && x.configured)
                      || engines.find((x) => x.category === 'aggregator')
                    if (picked) {
                      setEngineProvider(picked.provider)
                      setEngineModel(picked.defaultModel || picked.models?.[0]?.id || '')
                      setRenderMode('scene_based')
                    }
                  }}
                  className={`p-2 rounded-xl border text-left transition-all cursor-pointer ${
                    selectedEngine?.category === 'aggregator'
                      ? 'bg-indigo-600/15 border-indigo-500 text-indigo-200'
                      : 'bg-slate-950/40 border-slate-800 text-slate-400 hover:border-slate-700'
                  }`}
                >
                  <div className="text-[11px] font-bold">AI Motion</div>
                  <div className="text-[9px] text-slate-500">MAGI-2 / Seedance</div>
                </button>
                <button
                  type="button"
                  disabled={isLoading}
                  onClick={() => {
                    const picked = engines.find((x) => x.renderMode === 'turnkey_full_video' && x.configured)
                      || engines.find((x) => x.renderMode === 'turnkey_full_video')
                    if (picked) {
                      setEngineProvider(picked.provider)
                      setEngineModel(picked.defaultModel || picked.models?.[0]?.id || '')
                      setRenderMode('turnkey_full_video')
                    }
                  }}
                  className={`p-2 rounded-xl border text-left transition-all cursor-pointer ${
                    selectedEngine?.renderMode === 'turnkey_full_video'
                      ? 'bg-purple-600/15 border-purple-500 text-purple-200'
                      : 'bg-slate-950/40 border-slate-800 text-slate-400 hover:border-slate-700'
                  }`}
                >
                  <div className="text-[11px] font-bold">Avatar / Cloud</div>
                  <div className="text-[9px] text-slate-500">HeyGen / Creatomate</div>
                </button>
              </div>

              <select
                value={engineProvider}
                onChange={(e) => {
                  const next = e.target.value
                  setEngineProvider(next)
                  const eng = engines.find((x) => x.provider === next)
                  if (eng) {
                    setEngineModel(eng.defaultModel || eng.models?.[0]?.id || '')
                    setRenderMode(eng.renderMode || 'scene_based')
                  }
                }}
                disabled={isLoading}
                className="w-full px-3 py-2.5 bg-slate-950 border border-slate-800 rounded-xl text-xs text-slate-200 focus:outline-none focus:border-indigo-500"
              >
                {engines.map((eng) => (
                  <option key={eng.provider} value={eng.provider}>
                    {eng.name} {eng.requiresApiKey ? (eng.configured ? '(Siap)' : '(Butuh API Key)') : '(Gratis)'}
                  </option>
                ))}
              </select>

              {engineNeedsKey && (
                <div className="p-2.5 rounded-xl bg-amber-500/10 border border-amber-500/30 text-[11px] text-amber-300 flex items-center justify-between gap-2">
                  <span>API Key {selectedEngine?.name} belum diisi.</span>
                  <div className="flex items-center gap-2 shrink-0">
                    <Link to="/styles?tab=engines" className="underline font-bold">Isi Key</Link>
                    <button
                      type="button"
                      onClick={() => { setEngineProvider('local_ffmpeg'); setEngineModel('ffmpeg-kenburns'); setRenderMode('scene_based') }}
                      className="px-2 py-0.5 rounded bg-slate-800 text-slate-200 cursor-pointer"
                    >
                      Pakai Lokal
                    </button>
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>

        {/* Voice Over & AI Voice Cloning Selector */}
        <div className="rounded-2xl bg-slate-950/55 border border-slate-800/90 p-4 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <label className="block text-[10px] font-bold text-slate-400 uppercase tracking-wider">
              Suara Narator / Voice Over
            </label>
            <Link to={activeBrandId ? `/voices?brandId=${activeBrandId}` : '/voices'} className="text-[11px] font-semibold text-indigo-400 hover:underline">
              + Kelola Sampel Suara →
            </Link>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            <select
              value={ttsEngine}
              disabled={isLoading}
              onChange={(e) => setTtsEngine(e.target.value)}
              className="px-3 py-2.5 bg-slate-900 border border-slate-800 rounded-xl text-xs font-semibold text-slate-200 focus:outline-none focus:border-indigo-500"
            >
              <option value="edge">Edge TTS (Gratis Default)</option>
              <option value="voice_clone">🎙️ Suara Kloningan Saya ({voiceProfiles.length} sampel)</option>
              <option value="openai">OpenAI TTS</option>
              <option value="google">Google Cloud TTS</option>
            </select>

            {ttsEngine === 'voice_clone' ? (
              <select
                value={voiceProfileId}
                disabled={isLoading}
                onChange={(e) => setVoiceProfileId(e.target.value)}
                className="px-3 py-2.5 bg-slate-900 border border-indigo-500/40 rounded-xl text-xs font-semibold text-indigo-200 focus:outline-none focus:border-indigo-500"
              >
                {voiceProfiles.length === 0 ? (
                  <option value="">Belum ada sampel suara — klik Kelola Sampel Suara</option>
                ) : (
                  voiceProfiles.map((vp) => (
                    <option key={vp.id} value={vp.id}>
                      {vp.name}
                      {vp.brandName ? ` • ${vp.brandName}` : ' • Global'}
                      {vp.accountName ? ` (${vp.accountName})` : ''}
                      {vp.isDefault ? ' ★ Default' : ''}
                    </option>
                  ))
                )}
              </select>
            ) : (
              <select
                value={ttsGender}
                disabled={isLoading}
                onChange={(e) => setTtsGender(e.target.value)}
                className="px-3 py-2.5 bg-slate-900 border border-slate-800 rounded-xl text-xs font-semibold text-slate-200 focus:outline-none focus:border-indigo-500"
              >
                <option value="male">Suara Pria</option>
                <option value="female">Suara Wanita</option>
              </select>
            )}
          </div>
        </div>

        {/* Live Pre-Render Cost & Credit Estimator */}
        <EngineCostCard
          renderMode={renderMode}
          engineProvider={engineProvider}
          engineModel={engineModel}
          durationPreset={durationPreset}
          ttsEngine={ttsEngine}
          useNativeAudio={useNativeAudio}
        />

        {/* Advanced Options Toggle */}
        <div className="border-t border-slate-800/80 pt-3">
          <button
            type="button"
            onClick={() => setShowAdvanced((v) => !v)}
            className="text-xs font-semibold text-slate-400 hover:text-indigo-300 flex items-center gap-1.5 cursor-pointer"
          >
            <span>{showAdvanced ? '▾' : '▸'} Pengaturan Lanjutan (Model AI, Voice Over TTS, Subtitle)</span>
          </button>

          {showAdvanced && (
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4 pt-4">
              <div className="space-y-1">
                <label className="block text-[10px] font-bold uppercase text-slate-400">Model Engine</label>
                <input
                  type="text"
                  list="studio-engine-models"
                  value={engineModel}
                  onChange={(e) => setEngineModel(e.target.value)}
                  className="w-full px-3 py-2 bg-slate-950 border border-slate-800 rounded-xl text-xs text-slate-200 focus:outline-none focus:border-indigo-500"
                />
                <datalist id="studio-engine-models">
                  {(selectedEngine?.models || []).map((m) => (
                    <option key={m.id} value={m.id}>
                      {m.name} {m.pricing?.unit === 'per_sec' ? `(~$${m.pricing.usdPerUnit}/dtk)` : m.pricing?.unit === 'per_min' ? `(~$${m.pricing.usdPerUnit}/mnt)` : '(Gratis)'}
                    </option>
                  ))}
                </datalist>
              </div>

              <div className="space-y-1">
                <label className="block text-[10px] font-bold uppercase text-slate-400">Subtitle Karaoke</label>
                <div className="flex items-center gap-2">
                  <input
                    type="checkbox"
                    checked={useSubtitle}
                    onChange={(e) => setUseSubtitle(e.target.checked)}
                    className="rounded border-slate-700 bg-slate-950 text-indigo-500"
                  />
                  <select
                    value={subtitleStyle}
                    disabled={!useSubtitle}
                    onChange={(e) => setSubtitleStyle(e.target.value)}
                    className="flex-1 px-2.5 py-2 bg-slate-950 border border-slate-800 rounded-xl text-xs text-slate-200 disabled:opacity-40"
                  >
                    {SUBTITLE_STYLES.map((s) => (
                      <option key={s.value} value={s.value}>{s.label}</option>
                    ))}
                  </select>
                </div>
              </div>

              {selectedEngine?.supportsNativeAudio && (
                <label className="md:col-span-3 flex items-center gap-2 text-xs text-slate-300 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={useNativeAudio}
                    onChange={(e) => setUseNativeAudio(e.target.checked)}
                    className="rounded border-slate-700 bg-slate-950 text-indigo-500"
                  />
                  <span>Pertahankan Native Audio dari AI Video (MAGI-2 / Seedance 2.5) tanpa mengganti dengan TTS</span>
                </label>
              )}
            </div>
          )}
        </div>

        {/* Submit Actions */}
        <div className="flex flex-col sm:flex-row gap-3 pt-2">
          <button
            type="button"
            disabled={isLoading || !prompt.trim()}
            onClick={() => triggerSubmit(false)}
            className="flex-1 py-3.5 px-5 bg-indigo-600 hover:bg-indigo-500 disabled:opacity-50 text-white rounded-xl text-xs font-bold transition-all cursor-pointer shadow-lg shadow-indigo-600/20"
          >
            {isLoading ? 'Menyusun Storyboard...' : '📝 Buat Storyboard & Review per Scene'}
          </button>
          <button
            type="button"
            disabled={isLoading || !prompt.trim() || engineNeedsKey}
            onClick={() => triggerSubmit(true)}
            className="sm:w-56 py-3.5 px-4 bg-slate-800 hover:bg-slate-700 border border-slate-700 disabled:opacity-50 text-slate-200 rounded-xl text-xs font-bold transition-all cursor-pointer"
          >
            ⚡ Auto-Pilot (1-Klik Render)
          </button>
        </div>
      </div>
    </section>
  )
}
