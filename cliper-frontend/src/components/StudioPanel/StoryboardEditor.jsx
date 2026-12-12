import { useState, useEffect } from 'react'
import { Link } from 'react-router-dom'
import EngineCostCard from './EngineCostCard'
import { getStudioJob, updateStudioScenes, renderStudioJob, getVideoEngines } from '../../services/api'

const MOTION_PRESETS = [
  { value: 'zoom_in', label: 'Zoom In Halus' },
  { value: 'zoom_out', label: 'Zoom Out' },
  { value: 'pan_left', label: 'Pan ke Kiri' },
  { value: 'pan_right', label: 'Pan ke Kanan' },
]

export default function StoryboardEditor({ jobId, onSaved, onRenderStarted, onConvertToCarousel }) {
  const [data, setData] = useState(null)
  const [engines, setEngines] = useState([])
  const [title, setTitle] = useState('')
  const [engineProvider, setEngineProvider] = useState('local_ffmpeg')
  const [engineModel, setEngineModel] = useState('')
  const [useNativeAudio, setUseNativeAudio] = useState(false)
  const [scenes, setScenes] = useState([])
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [rendering, setRendering] = useState(false)
  const [feedback, setFeedback] = useState(null)

  useEffect(() => {
    let active = true
    Promise.all([getStudioJob(jobId), getVideoEngines()])
      .then(([jobRes, engRes]) => {
        if (!active) return
        const d = jobRes.data
        setData(d)
        setEngines(engRes.data.engines || [])
        setTitle(d.job.studioTitle || d.job.prompt || '')
        setEngineProvider(d.job.engineProvider || 'local_ffmpeg')
        setEngineModel(d.job.engineModel || '')
        setUseNativeAudio(Boolean(d.job.useNativeAudio))
        setScenes(d.scenes || [])
      })
      .catch((err) => {
        if (active) setFeedback({ type: 'error', message: err.response?.data?.error || 'Gagal memuat storyboard' })
      })
      .finally(() => {
        if (active) setLoading(false)
      })
    return () => { active = false }
  }, [jobId])

  const updateSceneField = (idx, field, val) => {
    setScenes((prev) => prev.map((s, i) => (i === idx ? { ...s, [field]: val } : s)))
  }

  const updateSceneFields = (idx, patch) => {
    setScenes((prev) => prev.map((s, i) => (i === idx ? { ...s, ...patch } : s)))
  }

  const moveScene = (idx, dir) => {
    const target = idx + dir
    if (target < 0 || target >= scenes.length) return
    setScenes((prev) => {
      const next = [...prev]
      const tmp = next[idx]
      next[idx] = next[target]
      next[target] = tmp
      return next
    })
  }

  const removeScene = (idx) => {
    if (scenes.length <= 1) return
    setScenes((prev) => prev.filter((_, i) => i !== idx))
  }

  const addScene = () => {
    setScenes((prev) => [
      ...prev,
      {
        id: `new-${Date.now()}`,
        headlineOverlay: '',
        narrationText: 'Tambahan narasi scene baru...',
        mediaType: engineProvider !== 'local_ffmpeg' ? 'video' : 'image',
        visualSource: engineProvider !== 'local_ffmpeg' ? 'ai_video' : 'ai_image',
        visualPrompt: 'Cinematic illustration matching the narration',
        motionPrompt: 'zoom_in',
        productAssetId: null,
        workspaceAssetId: null,
        assetPageIndex: null,
        trimStartSec: 0,
        engineProvider,
        engineModel,
        durationSec: 5,
      },
    ])
  }

  const persistScenes = async () => {
    setSaving(true)
    setFeedback(null)
    try {
      const wsMap = new Map((data?.workspaceAssets || []).map((a) => [a.id, a]))
      const res = await updateStudioScenes(jobId, {
        studioTitle: title.trim() || 'AI Studio Video',
        engineProvider,
        engineModel: engineModel.trim() || null,
        useNativeAudio,
        scenes: scenes.map((s) => {
          const pickedWs = s.workspaceAssetId ? wsMap.get(s.workspaceAssetId) : null
          const computedMediaType = s.visualSource === 'ai_video'
            ? 'video'
            : (s.visualSource === 'workspace_asset' && pickedWs
              ? (pickedWs.type === 'video' ? 'video' : 'image')
              : s.mediaType)
          return {
            headlineOverlay: s.headlineOverlay,
            narrationText: s.narrationText,
            visualSource: s.visualSource,
            mediaType: computedMediaType,
            visualPrompt: s.visualPrompt,
            motionPrompt: s.motionPrompt,
            productAssetId: s.productAssetId,
            workspaceAssetId: s.workspaceAssetId || null,
            assetPageIndex: s.assetPageIndex ?? null,
            trimStartSec: Math.max(0, Number(s.trimStartSec) || 0),
            engineProvider: s.engineProvider || engineProvider,
            engineModel: s.engineModel || engineModel,
            durationSec: Number(s.durationSec) || 5,
          }
        }),
      })
      setScenes(res.data.scenes || [])
      setFeedback({ type: 'success', message: 'Draft storyboard tersimpan' })
      if (onSaved) onSaved()
      return true
    } catch (err) {
      setFeedback({ type: 'error', message: err.response?.data?.error || 'Gagal menyimpan storyboard' })
      return false
    } finally {
      setSaving(false)
    }
  }

  const handleStartRender = async () => {
    const ok = await persistScenes()
    if (!ok) return
    setRendering(true)
    setFeedback(null)
    try {
      await renderStudioJob(jobId)
      if (onRenderStarted) onRenderStarted(jobId)
    } catch (err) {
      setFeedback({ type: 'error', message: err.response?.data?.error || 'Gagal memulai render video' })
    } finally {
      setRendering(false)
    }
  }

  if (loading) {
    return (
      <div className="p-12 text-center text-xs text-slate-400 bg-slate-900/30 border border-slate-800 rounded-2xl">
        Memuat storyboard editor...
      </div>
    )
  }

  const totalEstSec = Math.round(scenes.reduce((acc, s) => acc + (Number(s.durationSec) || 5), 0))
  const productAssets = (data?.product?.assets || []).filter((a) => a.type === 'image' || a.type === 'video')
  const workspaceAssets = data?.workspaceAssets || []
  const attachedDocs = (data?.attachedAssets || []).filter((a) => a.type === 'pdf' || a.type === 'text')
  const selectedEngineMeta = engines.find((e) => e.provider === engineProvider)
  const sceneAiProviders = engines.filter((e) => e.renderMode === 'scene_based' && e.provider !== 'local_ffmpeg')
  const missingSceneProvider = scenes.find((s) => {
    if (s.visualSource !== 'ai_video') return false
    const sp = s.engineProvider || engineProvider
    const meta = engines.find((e) => e.provider === sp)
    return meta?.requiresApiKey && !meta?.configured
  })
  const engineNeedsKey = Boolean(
    (selectedEngineMeta?.requiresApiKey && !selectedEngineMeta?.configured) || missingSceneProvider
  )

  return (
    <div className="space-y-5">
      {/* Top Storyboard Settings Card */}
      <div className="bg-slate-900/45 border border-indigo-500/30 rounded-2xl p-5 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-slate-800 pb-3">
          <div>
            <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-indigo-500/20 text-indigo-300 border border-indigo-500/30">
              STORYBOARD DRAFT • {scenes.length} SCENE • ~{totalEstSec} DETIK
            </span>
            <h2 className="text-base font-bold text-slate-100 mt-1.5">Review &amp; Edit Storyboard Sebelum Render</h2>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {onConvertToCarousel && (
              <button
                type="button"
                onClick={() => onConvertToCarousel({
                  sourceJobId: jobId,
                  prompt: title.trim() || data?.job?.prompt,
                  brandId: data?.job?.brandId || null,
                  productId: data?.job?.productId || null,
                })}
                disabled={saving || rendering}
                className="px-3.5 py-2 rounded-xl text-xs font-semibold bg-sky-500/15 hover:bg-sky-500/25 border border-sky-500/35 text-sky-300 cursor-pointer"
              >
                🖼️ Buat Versi Carousel &amp; Narasi
              </button>
            )}
            <button
              type="button"
              onClick={persistScenes}
              disabled={saving || rendering}
              className="px-4 py-2 rounded-xl text-xs font-semibold bg-slate-800 hover:bg-slate-700 border border-slate-700 text-slate-200 cursor-pointer"
            >
              {saving ? 'Menyimpan...' : 'Simpan Draft'}
            </button>
            <button
              type="button"
              onClick={handleStartRender}
              disabled={saving || rendering || engineNeedsKey}
              className="px-5 py-2 rounded-xl text-xs font-bold bg-indigo-600 hover:bg-indigo-500 disabled:opacity-50 text-white cursor-pointer shadow-lg shadow-indigo-600/20"
            >
              {rendering ? 'Memulai Render...' : '🎬 Mulai Render Video'}
            </button>
          </div>
        </div>

        {feedback && (
          <div className={`p-3 rounded-xl text-xs border ${
            feedback.type === 'success'
              ? 'bg-emerald-500/10 border-emerald-500/30 text-emerald-300'
              : 'bg-red-500/10 border-red-500/30 text-red-300'
          }`}>
            {feedback.message}
          </div>
        )}

        {engineNeedsKey && (
          <div className="p-3 rounded-xl bg-amber-500/10 border border-amber-500/30 text-xs text-amber-300 flex flex-wrap items-center justify-between gap-2">
            <span>
              API Key untuk{' '}
              <strong>
                {missingSceneProvider
                  ? (engines.find((e) => e.provider === (missingSceneProvider.engineProvider || engineProvider))?.name || 'AI Video Scene')
                  : selectedEngineMeta?.name}
              </strong>{' '}
              belum dikonfigurasi.
            </span>
            <div className="flex items-center gap-2">
              <Link to="/styles?tab=engines" className="underline font-bold">Isi API Key</Link>
              <button
                type="button"
                onClick={() => {
                  setEngineProvider('local_ffmpeg')
                  setEngineModel('ffmpeg-kenburns')
                  setScenes((prev) => prev.map((sc) => (
                    sc.visualSource === 'ai_video'
                      ? { ...sc, visualSource: 'ai_image', mediaType: 'image', engineProvider: 'local_ffmpeg', engineModel: 'ffmpeg-kenburns' }
                      : sc
                  )))
                }}
                className="px-2.5 py-1 rounded-lg bg-slate-800 text-slate-200 font-semibold cursor-pointer"
              >
                Ganti ke Lokal FFmpeg
              </button>
            </div>
          </div>
        )}

        <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
          <div className="space-y-1">
            <label className="block text-[10px] font-bold uppercase text-slate-400">Judul Video</label>
            <input
              type="text"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              className="w-full px-3 py-2 bg-slate-950 border border-slate-800 rounded-xl text-xs text-slate-100 focus:outline-none focus:border-indigo-500"
            />
          </div>

          <div className="space-y-1">
            <label className="block text-[10px] font-bold uppercase text-slate-400">Engine Render Utama</label>
            <select
              value={engineProvider}
              onChange={(e) => {
                const next = e.target.value
                setEngineProvider(next)
                const eng = engines.find((x) => x.provider === next)
                if (eng) setEngineModel(eng.defaultModel || eng.models?.[0]?.id || '')
              }}
              className="w-full px-3 py-2 bg-slate-950 border border-slate-800 rounded-xl text-xs text-slate-100 focus:outline-none focus:border-indigo-500"
            >
              {engines.map((eng) => (
                <option key={eng.provider} value={eng.provider}>{eng.name}</option>
              ))}
            </select>
          </div>

          <div className="space-y-1">
            <label className="block text-[10px] font-bold uppercase text-slate-400">Model ID</label>
            <input
              type="text"
              value={engineModel}
              onChange={(e) => setEngineModel(e.target.value)}
              placeholder="ffmpeg-kenburns / magi-2 / seedance-2.5"
              className="w-full px-3 py-2 bg-slate-950 border border-slate-800 rounded-xl text-xs text-slate-100 focus:outline-none focus:border-indigo-500"
            />
          </div>
        </div>

        {attachedDocs.length > 0 && (
          <div className="flex flex-wrap items-center gap-2 pt-1 text-[11px] text-amber-300">
            <span className="font-bold">Dokumen Referensi Naskah:</span>
            {attachedDocs.map((doc) => (
              <span key={doc.id} className="px-2 py-0.5 rounded bg-amber-500/15 border border-amber-500/30">
                📄 {doc.originalName}{doc.pageCount > 0 ? ` (${doc.pageCount} hal)` : ''}
              </span>
            ))}
          </div>
        )}

        <EngineCostCard
          renderMode={selectedEngineMeta?.renderMode || data?.job?.renderMode || 'scene_based'}
          engineProvider={engineProvider}
          engineModel={engineModel}
          durationPreset={data?.job?.durationPreset || '30-60s'}
          scenes={scenes}
          ttsEngine={data?.job?.ttsEngine || 'edge'}
          useNativeAudio={useNativeAudio}
          showBreakdown={true}
        />
      </div>

      {/* Scene List */}
      <div className="space-y-3">
        {scenes.map((scene, idx) => {
          const wordCount = String(scene.narrationText || '').trim().split(/\s+/).filter(Boolean).length
          return (
            <div key={scene.id || idx} className="p-4 rounded-2xl bg-slate-900/35 border border-slate-800/80 space-y-3">
              <div className="flex items-center justify-between gap-2 pb-2 border-b border-slate-800/80">
                <div className="flex items-center gap-2">
                  <span className="px-2.5 py-1 rounded-lg text-xs font-bold bg-indigo-500/20 text-indigo-300 border border-indigo-500/30">
                    Scene #{idx + 1}
                  </span>
                  <span className="text-[11px] text-slate-500">{wordCount} kata</span>
                </div>

                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => moveScene(idx, -1)}
                    disabled={idx === 0}
                    className="px-2 py-1 rounded-lg text-[11px] bg-slate-800 hover:bg-slate-700 disabled:opacity-30 text-slate-300 cursor-pointer"
                  >
                    ↑
                  </button>
                  <button
                    type="button"
                    onClick={() => moveScene(idx, 1)}
                    disabled={idx === scenes.length - 1}
                    className="px-2 py-1 rounded-lg text-[11px] bg-slate-800 hover:bg-slate-700 disabled:opacity-30 text-slate-300 cursor-pointer"
                  >
                    ↓
                  </button>
                  <button
                    type="button"
                    onClick={() => removeScene(idx)}
                    disabled={scenes.length <= 1}
                    className="px-2.5 py-1 rounded-lg text-[11px] bg-red-500/10 hover:bg-red-500/20 disabled:opacity-30 text-red-400 cursor-pointer"
                  >
                    Hapus
                  </button>
                </div>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                <div className="space-y-1">
                  <label className="block text-[10px] font-bold uppercase text-slate-500">Judul Layar (Opsional)</label>
                  <input
                    type="text"
                    value={scene.headlineOverlay || ''}
                    onChange={(e) => updateSceneField(idx, 'headlineOverlay', e.target.value)}
                    placeholder="Contoh: Rahasia Sol Empuk"
                    className="w-full px-3 py-2 bg-slate-950 border border-slate-800 rounded-xl text-xs text-slate-200 focus:outline-none focus:border-indigo-500"
                  />
                </div>

                <div className="space-y-1">
                  <label className="block text-[10px] font-bold uppercase text-slate-500">Sumber Visual</label>
                  <select
                    value={scene.visualSource || 'ai_image'}
                    onChange={(e) => {
                      const vs = e.target.value
                      if (vs === 'workspace_asset' && !scene.workspaceAssetId && workspaceAssets.length > 0) {
                        const first = workspaceAssets[0]
                        updateSceneFields(idx, {
                          visualSource: 'workspace_asset',
                          workspaceAssetId: first.id,
                          mediaType: first.type === 'video' ? 'video' : 'image',
                          assetPageIndex: first.type === 'pdf' ? 0 : null,
                          trimStartSec: 0,
                        })
                      } else if (vs === 'ai_video') {
                        const currentSp = scene.engineProvider || engineProvider
                        const validSceneEng = sceneAiProviders.find((p) => p.provider === currentSp)
                          || sceneAiProviders.find((p) => p.configured)
                          || sceneAiProviders[0]
                        updateSceneFields(idx, {
                          visualSource: 'ai_video',
                          mediaType: 'video',
                          engineProvider: validSceneEng ? validSceneEng.provider : currentSp,
                          engineModel: validSceneEng ? (validSceneEng.defaultModel || validSceneEng.models?.[0]?.id || '') : (scene.engineModel || engineModel),
                        })
                      } else {
                        updateSceneFields(idx, {
                          visualSource: vs,
                          ...(vs === 'ai_image' ? { mediaType: 'image' } : {}),
                        })
                      }
                    }}
                    className="w-full px-3 py-2 bg-slate-950 border border-slate-800 rounded-xl text-xs text-slate-200 focus:outline-none focus:border-indigo-500"
                  >
                    <option value="ai_image">AI Image (Lokal / DALL-E)</option>
                    <option value="ai_video">AI Video Clip (Seedance 2.5 / MAGI-2 / Fal)</option>
                    {(workspaceAssets.length > 0 || scene.visualSource === 'workspace_asset') && (
                      <option value="workspace_asset">Aset Workspace / B-Roll / Slide PDF</option>
                    )}
                    {productAssets.length > 0 && <option value="product_asset">Aset Produk Katalog</option>}
                  </select>
                </div>

                <div className="space-y-1">
                  <label className="block text-[10px] font-bold uppercase text-slate-500">Gerak Kamera / Motion</label>
                  <select
                    value={MOTION_PRESETS.some((m) => m.value === scene.motionPrompt) ? scene.motionPrompt : 'zoom_in'}
                    onChange={(e) => updateSceneField(idx, 'motionPrompt', e.target.value)}
                    className="w-full px-3 py-2 bg-slate-950 border border-slate-800 rounded-xl text-xs text-slate-200 focus:outline-none focus:border-indigo-500"
                  >
                    {MOTION_PRESETS.map((m) => (
                      <option key={m.value} value={m.value}>{m.label}</option>
                    ))}
                  </select>
                </div>
              </div>

              {/* Per-Scene AI Video Engine & Model Override */}
              {scene.visualSource === 'ai_video' && (
                <div className="p-3 rounded-xl bg-purple-500/5 border border-purple-500/25 space-y-2">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="text-[10px] font-bold uppercase text-purple-300">
                      Override Engine &amp; Model AI Video — Scene #{idx + 1}
                    </span>
                    <span className="text-[10px] text-slate-400">Campur engine bebas per scene</span>
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                    <select
                      value={scene.engineProvider || engineProvider}
                      onChange={(e) => {
                        const nextSp = e.target.value
                        const meta = engines.find((x) => x.provider === nextSp)
                        updateSceneFields(idx, {
                          engineProvider: nextSp,
                          engineModel: meta?.defaultModel || meta?.models?.[0]?.id || '',
                        })
                      }}
                      className="px-3 py-2 bg-slate-950 border border-slate-800 rounded-lg text-xs text-slate-200 focus:outline-none focus:border-purple-500"
                    >
                      {sceneAiProviders.map((sp) => (
                        <option key={sp.provider} value={sp.provider}>
                          {sp.name} {sp.configured ? '(Siap)' : '(Butuh Key)'}
                        </option>
                      ))}
                    </select>

                    <select
                      value={scene.engineModel || ''}
                      onChange={(e) => updateSceneField(idx, 'engineModel', e.target.value)}
                      className="px-3 py-2 bg-slate-950 border border-slate-800 rounded-lg text-xs text-slate-200 focus:outline-none focus:border-purple-500"
                    >
                      {(engines.find((x) => x.provider === (scene.engineProvider || engineProvider))?.models || []).map((m) => (
                        <option key={m.id} value={m.id}>
                          {m.name} {m.pricing?.unit === 'per_sec' ? `(~$${m.pricing.usdPerUnit}/dtk)` : ''}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>
              )}

              {/* Product Asset Picker if visualSource === 'product_asset' */}
              {scene.visualSource === 'product_asset' && productAssets.length > 0 && (
                <div className="p-3 rounded-xl bg-emerald-500/5 border border-emerald-500/20 space-y-2">
                  <div className="text-[10px] font-bold uppercase text-emerald-300">Pilih Aset Produk untuk Scene #{idx + 1}</div>
                  <div className="flex flex-wrap gap-2">
                    {productAssets.map((a) => {
                      const isAssetPicked = scene.productAssetId === a.id
                      return (
                        <button
                          key={a.id}
                          type="button"
                          onClick={() => updateSceneFields(idx, {
                            productAssetId: a.id,
                            mediaType: a.type === 'video' ? 'video' : 'image',
                          })}
                          className={`p-1.5 rounded-xl border flex items-center gap-2 cursor-pointer transition-all ${
                            isAssetPicked
                              ? 'bg-emerald-500/20 border-emerald-400 text-emerald-200'
                              : 'bg-slate-950 border-slate-800 text-slate-400 hover:border-slate-700'
                          }`}
                        >
                          {a.type === 'image' ? (
                            <img src={a.url} alt={a.originalName} className="w-9 h-9 rounded-lg object-cover" />
                          ) : (
                            <span className="w-9 h-9 rounded-lg bg-slate-800 flex items-center justify-center text-xs">🎬</span>
                          )}
                          <span className="text-[11px] max-w-[110px] truncate pr-1">{a.originalName}</span>
                        </button>
                      )
                    })}
                  </div>
                </div>
              )}

              {/* Workspace Asset / B-Roll / PDF Slide Picker */}
              {scene.visualSource === 'workspace_asset' && (
                <div className="p-3 rounded-xl bg-indigo-500/5 border border-indigo-500/25 space-y-3">
                  <div className="text-[10px] font-bold uppercase text-indigo-300">
                    Pilih Gambar, B-Roll Video, atau Slide PDF untuk Scene #{idx + 1}
                  </div>
                  {workspaceAssets.length === 0 ? (
                    <div className="text-[11px] text-slate-500">
                      Belum ada aset visual di workspace. Unggah terlebih dahulu lewat menu Workspace -&gt; Pustaka Aset.
                    </div>
                  ) : (
                    <>
                      <div className="flex flex-wrap gap-2">
                        {workspaceAssets.map((a) => {
                          const picked = scene.workspaceAssetId === a.id
                          return (
                            <button
                              key={a.id}
                              type="button"
                              onClick={() => updateSceneFields(idx, {
                                workspaceAssetId: a.id,
                                mediaType: a.type === 'video' ? 'video' : 'image',
                                assetPageIndex: a.type === 'pdf' ? 0 : null,
                                trimStartSec: 0,
                              })}
                              className={`p-1.5 rounded-xl border flex items-center gap-2 cursor-pointer transition-all ${
                                picked
                                  ? 'bg-indigo-600/25 border-indigo-400 text-indigo-200'
                                  : 'bg-slate-950 border-slate-800 text-slate-400 hover:border-slate-700'
                              }`}
                            >
                              {a.thumbnailUrl ? (
                                <img src={a.thumbnailUrl} alt={a.originalName} className="w-9 h-9 rounded-lg object-cover" />
                              ) : (
                                <span className="w-9 h-9 rounded-lg bg-slate-800 flex items-center justify-center text-xs">
                                  {a.type === 'video' ? '🎬' : a.type === 'pdf' ? '📄' : '🖼️'}
                                </span>
                              )}
                              <div className="text-left pr-1">
                                <div className="text-[11px] max-w-[120px] truncate">{a.originalName}</div>
                                <div className="text-[9px] text-slate-400">
                                  {a.type === 'video' ? `B-Roll ${a.durationSec || 0}s` : a.type === 'pdf' ? `PDF ${a.pageCount || 1} Hal` : 'Gambar'}
                                </div>
                              </div>
                            </button>
                          )
                        })}
                      </div>

                      {(() => {
                        const selectedWs = workspaceAssets.find((a) => a.id === scene.workspaceAssetId)
                        if (!selectedWs) return null

                        if (selectedWs.type === 'video') {
                          const maxTrim = Math.max(0, Math.floor((selectedWs.durationSec || 60) - 1))
                          return (
                            <div className="flex flex-wrap items-center gap-3 pt-1 border-t border-slate-800/70">
                              <label className="text-[11px] font-semibold text-emerald-300">
                                ✂️ Trim Start B-Roll (detik):
                              </label>
                              <input
                                type="number"
                                min={0}
                                max={maxTrim}
                                step={0.5}
                                value={scene.trimStartSec ?? 0}
                                onChange={(e) => updateSceneField(idx, 'trimStartSec', Math.max(0, Number(e.target.value) || 0))}
                                className="w-24 px-2.5 py-1 bg-slate-950 border border-slate-700 rounded-lg text-xs text-slate-100 focus:outline-none focus:border-emerald-400"
                              />
                              <span className="text-[10px] text-slate-400">
                                Mulai putar B-Roll dari detik ke-{scene.trimStartSec || 0} (total klip {selectedWs.durationSec || '-'}s)
                              </span>
                            </div>
                          )
                        }

                        if (selectedWs.type === 'pdf' && selectedWs.pages?.length > 0) {
                          return (
                            <div className="space-y-1.5 pt-1 border-t border-slate-800/70">
                              <div className="text-[10px] font-bold uppercase text-amber-300">
                                Pilih Halaman Slide PDF ({selectedWs.pages.length} halaman tersedia):
                              </div>
                              <div className="flex flex-wrap gap-1.5">
                                {selectedWs.pages.filter((p) => p.hasImage).map((pg, pIdx) => {
                                  const activePg = (scene.assetPageIndex ?? 0) === pIdx
                                  return (
                                    <button
                                      key={pg.page}
                                      type="button"
                                      onClick={() => updateSceneField(idx, 'assetPageIndex', pIdx)}
                                      className={`px-2.5 py-1 rounded-lg text-[11px] font-bold border cursor-pointer ${
                                        activePg
                                          ? 'bg-amber-500/25 border-amber-400 text-amber-200'
                                          : 'bg-slate-950 border-slate-800 text-slate-400 hover:text-slate-200'
                                      }`}
                                    >
                                      Hal {pg.page}
                                    </button>
                                  )
                                })}
                              </div>
                            </div>
                          )
                        }

                        return null
                      })()}
                    </>
                  )}
                </div>
              )}

              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                <div className="space-y-1">
                  <label className="block text-[10px] font-bold uppercase text-slate-500">Teks Narasi (Voice Over)</label>
                  <textarea
                    rows={3}
                    value={scene.narrationText || ''}
                    onChange={(e) => updateSceneField(idx, 'narrationText', e.target.value)}
                    className="w-full px-3 py-2 bg-slate-950 border border-slate-800 rounded-xl text-xs text-slate-100 focus:outline-none focus:border-indigo-500 resize-none"
                  />
                </div>

                <div className="space-y-1">
                  <label className="block text-[10px] font-bold uppercase text-slate-500">Visual Prompt (Deskripsi Adegan)</label>
                  <textarea
                    rows={3}
                    value={scene.visualPrompt || ''}
                    onChange={(e) => updateSceneField(idx, 'visualPrompt', e.target.value)}
                    className="w-full px-3 py-2 bg-slate-950 border border-slate-800 rounded-xl text-xs text-slate-300 focus:outline-none focus:border-indigo-500 resize-none"
                  />
                </div>
              </div>
            </div>
          )
        })}
      </div>

      <button
        type="button"
        onClick={addScene}
        className="w-full py-3 rounded-2xl border border-dashed border-slate-700 hover:border-indigo-500 text-xs font-bold text-slate-400 hover:text-indigo-300 transition-all cursor-pointer"
      >
        + Tambah Scene Baru
      </button>
    </div>
  )
}
