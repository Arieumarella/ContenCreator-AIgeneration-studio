import { useState, useEffect } from 'react'
import { getContentPost, updateContentPost, renderContentPost } from '../../services/api'
import OmnichannelPublishModal from '../Publish/OmnichannelPublishModal'

const THEME_LABELS = [
  { value: 'edu_dark', label: 'Edu Dark (Lentera)' },
  { value: 'clean_editorial', label: 'Clean Editorial' },
  { value: 'shopee_promo', label: 'Shopee / Affiliate Promo' },
  { value: 'bold_highlight', label: 'Bold Viral Highlight' },
]

const PLATFORM_TABS = [
  { key: 'instagram_facebook', label: 'Instagram & Facebook' },
  { key: 'x_threads', label: 'X & Threads' },
  { key: 'youtube_linkedin', label: 'YouTube Community & LinkedIn' },
]

export default function PostEditorView({ postId, onUpdated }) {
  const [post, setPost] = useState(null)
  const [product, setProduct] = useState(null)
  const [workspaceAssets, setWorkspaceAssets] = useState([])
  const [title, setTitle] = useState('')
  const [designTheme, setDesignTheme] = useState('edu_dark')
  const [aspectRatio, setAspectRatio] = useState('4:5')
  const [slides, setSlides] = useState([])
  const [captions, setCaptions] = useState({ instagram_facebook: '', x_threads: '', youtube_linkedin: '' })

  const [activeSlideIdx, setActiveSlideIdx] = useState(0)
  const [activeCaptionTab, setActiveCaptionTab] = useState('instagram_facebook')
  const [renderTick, setRenderTick] = useState(1)
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [rendering, setRendering] = useState(false)
  const [copiedKey, setCopiedKey] = useState(null)
  const [feedback, setFeedback] = useState(null)
  const [showOmnichannelModal, setShowOmnichannelModal] = useState(false)

  const applyPostData = (data) => {
    const p = data.post
    setPost(p)
    setProduct(data.product || null)
    setWorkspaceAssets(data.workspaceAssets || [])
    setTitle(p.title || '')
    setDesignTheme(p.designTheme || 'edu_dark')
    setAspectRatio(p.aspectRatio || '4:5')
    setSlides(p.slides || [])
    setCaptions(p.captions || { instagram_facebook: '', x_threads: '', youtube_linkedin: '' })
    setActiveSlideIdx((idx) => Math.min(idx, Math.max(0, (p.slides || []).length - 1)))
  }

  useEffect(() => {
    let active = true
    getContentPost(postId)
      .then((res) => {
        if (!active) return
        applyPostData(res.data)
      })
      .catch((err) => {
        if (active) setFeedback({ type: 'error', message: err.response?.data?.error || 'Gagal memuat post' })
      })
      .finally(() => {
        if (active) setLoading(false)
      })
    return () => { active = false }
  }, [postId])

  const updateSlideField = (idx, field, val) => {
    setSlides((prev) => prev.map((s, i) => (i === idx ? { ...s, [field]: val } : s)))
  }

  const updateSlideFields = (idx, patch) => {
    setSlides((prev) => prev.map((s, i) => (i === idx ? { ...s, ...patch } : s)))
  }

  const moveSlide = (idx, dir) => {
    const target = idx + dir
    if (target < 0 || target >= slides.length) return
    setSlides((prev) => {
      const next = [...prev]
      const tmp = next[idx]
      next[idx] = next[target]
      next[target] = tmp
      return next
    })
    setActiveSlideIdx(target)
  }

  const removeSlide = (idx) => {
    if (slides.length <= 1) return
    setSlides((prev) => prev.filter((_, i) => i !== idx))
    setActiveSlideIdx((curr) => Math.max(0, curr >= idx ? curr - 1 : curr))
  }

  const addSlide = () => {
    setSlides((prev) => [
      ...prev,
      {
        tag: `POIN ${prev.length}`,
        heading: 'Poin Baru',
        body: 'Isi penjelasan singkat yang tajam dan informatif...',
        visualSource: 'solid_theme',
        visualPrompt: title || 'Clean illustration',
        productAssetId: null,
        workspaceAssetId: null,
        assetPageIndex: null,
        imageUrl: null,
      },
    ])
  }

  const persistPost = async () => {
    setSaving(true)
    setFeedback(null)
    try {
      const res = await updateContentPost(postId, {
        title: title.trim() || 'Konten Studio',
        designTheme,
        aspectRatio,
        slides: slides.map((s) => ({
          tag: s.tag,
          heading: s.heading,
          body: s.body,
          visualSource: s.visualSource,
          visualPrompt: s.visualPrompt,
          productAssetId: s.productAssetId,
          workspaceAssetId: s.workspaceAssetId || null,
          assetPageIndex: s.assetPageIndex ?? null,
        })),
        captions,
      })
      setPost(res.data.post)
      setSlides(res.data.post.slides || [])
      setFeedback({ type: 'success', message: 'Perubahan draft & narasi tersimpan' })
      if (onUpdated) onUpdated()
      return true
    } catch (err) {
      setFeedback({ type: 'error', message: err.response?.data?.error || 'Gagal menyimpan post' })
      return false
    } finally {
      setSaving(false)
    }
  }

  const handleRenderSlides = async () => {
    const ok = await persistPost()
    if (!ok) return
    setRendering(true)
    setFeedback(null)
    try {
      const res = await renderContentPost(postId)
      setPost(res.data.post)
      setSlides(res.data.post.slides || [])
      setRenderTick((t) => t + 1)
      setFeedback({ type: 'success', message: 'Semua gambar slide berhasil dirender!' })
      if (onUpdated) onUpdated()
    } catch (err) {
      setFeedback({ type: 'error', message: err.response?.data?.error || 'Gagal merender slide' })
    } finally {
      setRendering(false)
    }
  }

  const handleDownloadSlide = async (idx) => {
    const sl = slides[idx]
    if (!sl?.imageUrl) return
    const res = await fetch(`${sl.imageUrl}?v=${renderTick}`)
    const blob = await res.blob()
    const url = window.URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url
    a.download = `post-${postId.slice(0, 8)}-slide-${idx + 1}.jpg`
    a.click()
    window.URL.revokeObjectURL(url)
  }

  const handleDownloadAll = async () => {
    for (let i = 0; i < slides.length; i++) {
      if (slides[i]?.imageUrl) {
        await handleDownloadSlide(i)
      }
    }
  }

  const handleCopyCaption = async (key) => {
    const text = captions[key] || ''
    if (!text) return
    try {
      await navigator.clipboard.writeText(text)
      setCopiedKey(key)
      setTimeout(() => setCopiedKey((prev) => (prev === key ? null : prev)), 2000)
    } catch {
      setFeedback({ type: 'error', message: 'Gagal menyalin ke clipboard' })
    }
  }

  if (loading) {
    return (
      <div className="p-12 text-center text-xs text-slate-400 bg-slate-900/30 border border-slate-800 rounded-2xl">
        Memuat editor Post &amp; Carousel...
      </div>
    )
  }

  const activeSlide = slides[activeSlideIdx] || null
  const productImages = (product?.assets || []).filter((a) => a.type === 'image')
  const workspaceVisuals = workspaceAssets.filter((a) => a.type === 'image' || a.type === 'pdf')
  const anyRendered = slides.some((s) => Boolean(s.imageUrl))

  return (
    <div className="space-y-6">
      {/* Top Bar */}
      <div className="bg-slate-900/45 border border-indigo-500/30 rounded-2xl p-5 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-slate-800 pb-3">
          <div>
            <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-sky-500/20 text-sky-300 border border-sky-500/30">
              {post?.format === 'single_image' ? 'SINGLE IMAGE' : `CAROUSEL ${slides.length} SLIDE`} • {aspectRatio}
            </span>
            <h2 className="text-base font-bold text-slate-100 mt-1.5">{title || 'Editor Post & Carousel'}</h2>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={persistPost}
              disabled={saving || rendering}
              className="px-4 py-2 rounded-xl text-xs font-semibold bg-slate-800 hover:bg-slate-700 border border-slate-700 text-slate-200 cursor-pointer"
            >
              {saving ? 'Menyimpan...' : 'Simpan Draft'}
            </button>
            <button
              type="button"
              onClick={handleRenderSlides}
              disabled={saving || rendering}
              className="px-4 py-2 rounded-xl text-xs font-bold bg-indigo-600 hover:bg-indigo-500 disabled:opacity-50 text-white cursor-pointer shadow-lg shadow-indigo-600/20"
            >
              {rendering ? 'Merender Gambar...' : anyRendered ? '↻ Render Ulang Slide' : '🎨 Render Semua Slide'}
            </button>
            <button
              type="button"
              onClick={() => setShowOmnichannelModal(true)}
              disabled={saving || rendering || !post}
              className="px-4 py-2 rounded-xl text-xs font-bold bg-emerald-600/25 hover:bg-emerald-600/35 disabled:opacity-50 border border-emerald-500/40 text-emerald-200 cursor-pointer"
            >
              🚀 Publish Omnichannel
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

        <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
          <div className="space-y-1">
            <label className="block text-[10px] font-bold uppercase text-slate-400">Judul Proyek</label>
            <input
              type="text"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              className="w-full px-3 py-2 bg-slate-950 border border-slate-800 rounded-xl text-xs text-slate-100 focus:outline-none focus:border-indigo-500"
            />
          </div>
          <div className="space-y-1">
            <label className="block text-[10px] font-bold uppercase text-slate-400">Tema Desain</label>
            <select
              value={designTheme}
              onChange={(e) => setDesignTheme(e.target.value)}
              className="w-full px-3 py-2 bg-slate-950 border border-slate-800 rounded-xl text-xs text-slate-100 focus:outline-none focus:border-indigo-500"
            >
              {THEME_LABELS.map((t) => (
                <option key={t.value} value={t.value}>{t.label}</option>
              ))}
            </select>
          </div>
          <div className="space-y-1">
            <label className="block text-[10px] font-bold uppercase text-slate-400">Rasio Gambar</label>
            <select
              value={aspectRatio}
              onChange={(e) => setAspectRatio(e.target.value)}
              className="w-full px-3 py-2 bg-slate-950 border border-slate-800 rounded-xl text-xs text-slate-100 focus:outline-none focus:border-indigo-500"
            >
              <option value="4:5">4:5 (IG Feed / Carousel)</option>
              <option value="1:1">1:1 (Persegi Universal)</option>
              <option value="16:9">16:9 (X / YouTube Community)</option>
            </select>
          </div>
        </div>
      </div>

      {/* Interactive Carousel Previewer + Multi-Platform Captions */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        {/* Left: Carousel Previewer */}
        <div className="lg:col-span-6 bg-slate-900/35 border border-slate-800 rounded-2xl p-4 space-y-3">
          <div className="flex items-center justify-between">
            <h3 className="text-xs font-bold uppercase tracking-wider text-slate-400">
              Preview Slide ({activeSlideIdx + 1}/{slides.length})
            </h3>
            {anyRendered && (
              <button
                type="button"
                onClick={handleDownloadAll}
                className="text-[11px] font-bold text-emerald-400 hover:underline cursor-pointer"
              >
                ⬇ Unduh Semua ({slides.filter((s) => s.imageUrl).length})
              </button>
            )}
          </div>

          <div className="relative bg-slate-950 border border-slate-800 rounded-xl overflow-hidden flex items-center justify-center min-h-[340px]">
            {activeSlide?.imageUrl ? (
              <img
                src={`${activeSlide.imageUrl}?v=${renderTick}`}
                alt={activeSlide.heading}
                className="max-h-[440px] w-full object-contain"
              />
            ) : (
              <div className="p-8 text-center space-y-3 max-w-xs">
                <div className="text-xs font-bold text-indigo-300">{activeSlide?.tag || `Slide ${activeSlideIdx + 1}`}</div>
                <div className="text-base font-bold text-slate-100">{activeSlide?.heading}</div>
                <div className="text-xs text-slate-400">{activeSlide?.body}</div>
                <button
                  type="button"
                  onClick={handleRenderSlides}
                  disabled={rendering}
                  className="px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-bold cursor-pointer"
                >
                  {rendering ? 'Merender...' : '🎨 Render Gambar Slide'}
                </button>
              </div>
            )}

            {slides.length > 1 && (
              <>
                <button
                  type="button"
                  onClick={() => setActiveSlideIdx((i) => Math.max(0, i - 1))}
                  disabled={activeSlideIdx === 0}
                  className="absolute left-2 top-1/2 -translate-y-1/2 w-8 h-8 rounded-full bg-slate-950/80 border border-slate-700 text-white disabled:opacity-30 flex items-center justify-center cursor-pointer"
                >
                  ‹
                </button>
                <button
                  type="button"
                  onClick={() => setActiveSlideIdx((i) => Math.min(slides.length - 1, i + 1))}
                  disabled={activeSlideIdx === slides.length - 1}
                  className="absolute right-2 top-1/2 -translate-y-1/2 w-8 h-8 rounded-full bg-slate-950/80 border border-slate-700 text-white disabled:opacity-30 flex items-center justify-center cursor-pointer"
                >
                  ›
                </button>
              </>
            )}
          </div>

          <div className="flex items-center justify-between gap-2">
            <div className="flex flex-wrap gap-1.5">
              {slides.map((s, idx) => (
                <button
                  key={idx}
                  type="button"
                  onClick={() => setActiveSlideIdx(idx)}
                  className={`px-2.5 py-1 rounded-lg text-[11px] font-bold border cursor-pointer ${
                    idx === activeSlideIdx
                      ? 'bg-indigo-600 border-indigo-500 text-white'
                      : 'bg-slate-950 border-slate-800 text-slate-400 hover:text-slate-200'
                  }`}
                >
                  {idx + 1}
                </button>
              ))}
            </div>

            {activeSlide?.imageUrl && (
              <button
                type="button"
                onClick={() => handleDownloadSlide(activeSlideIdx)}
                className="px-3 py-1.5 rounded-lg text-[11px] font-bold bg-slate-800 hover:bg-slate-700 text-slate-200 cursor-pointer shrink-0"
              >
                ⬇ Unduh Slide #{activeSlideIdx + 1}
              </button>
            )}
          </div>
        </div>

        {/* Right: Multi-Platform Narrative / Captions */}
        <div className="lg:col-span-6 bg-slate-900/35 border border-slate-800 rounded-2xl p-4 space-y-3">
          <div className="flex items-center justify-between">
            <h3 className="text-xs font-bold uppercase tracking-wider text-slate-400">Narasi &amp; Caption Multi-Platform</h3>
            <button
              type="button"
              onClick={() => handleCopyCaption(activeCaptionTab)}
              className="px-3 py-1 rounded-lg text-[11px] font-bold bg-indigo-500/20 hover:bg-indigo-500/30 border border-indigo-500/30 text-indigo-300 cursor-pointer"
            >
              {copiedKey === activeCaptionTab ? '✓ Tersalin!' : '📋 Copy Narasi'}
            </button>
          </div>

          <div className="flex flex-wrap gap-1.5">
            {PLATFORM_TABS.map((pt) => (
              <button
                key={pt.key}
                type="button"
                onClick={() => setActiveCaptionTab(pt.key)}
                className={`px-3 py-1.5 rounded-xl text-[11px] font-bold border cursor-pointer ${
                  activeCaptionTab === pt.key
                    ? 'bg-indigo-600/20 border-indigo-500 text-indigo-300'
                    : 'bg-slate-950/60 border-slate-800 text-slate-400 hover:text-slate-200'
                }`}
              >
                {pt.label}
              </button>
            ))}
          </div>

          <textarea
            rows={12}
            value={captions[activeCaptionTab] || ''}
            onChange={(e) => setCaptions((prev) => ({ ...prev, [activeCaptionTab]: e.target.value }))}
            className="w-full px-3.5 py-3 bg-slate-950 border border-slate-800 rounded-xl text-xs text-slate-100 leading-relaxed focus:outline-none focus:border-indigo-500 resize-y"
          />
          <p className="text-[11px] text-slate-500">
            Anda bisa mengedit caption di atas sebelum klik <strong>Simpan Draft</strong> atau <strong>Copy Narasi</strong>.
          </p>
        </div>
      </div>

      {/* Slide Content Editor Cards */}
      <div className="space-y-3">
        <div className="flex items-center justify-between">
          <h3 className="text-xs font-bold uppercase tracking-wider text-slate-400">Editor Teks &amp; Visual Per Slide</h3>
          <button
            type="button"
            onClick={addSlide}
            className="px-3 py-1.5 rounded-xl text-xs font-bold bg-slate-800 hover:bg-slate-700 border border-slate-700 text-slate-200 cursor-pointer"
          >
            + Tambah Slide
          </button>
        </div>

        {slides.map((sl, idx) => (
          <div
            key={idx}
            onClick={() => setActiveSlideIdx(idx)}
            className={`p-4 rounded-2xl border space-y-3 transition-all ${
              idx === activeSlideIdx
                ? 'bg-slate-900/55 border-indigo-500/60'
                : 'bg-slate-900/30 border-slate-800/80'
            }`}
          >
            <div className="flex items-center justify-between gap-2 pb-2 border-b border-slate-800/70">
              <span className="px-2.5 py-1 rounded-lg text-xs font-bold bg-sky-500/15 text-sky-300 border border-sky-500/30">
                Slide #{idx + 1}
              </span>
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={(e) => { e.stopPropagation(); moveSlide(idx, -1) }}
                  disabled={idx === 0}
                  className="px-2 py-1 rounded-lg text-[11px] bg-slate-800 disabled:opacity-30 text-slate-300 cursor-pointer"
                >
                  ↑
                </button>
                <button
                  type="button"
                  onClick={(e) => { e.stopPropagation(); moveSlide(idx, 1) }}
                  disabled={idx === slides.length - 1}
                  className="px-2 py-1 rounded-lg text-[11px] bg-slate-800 disabled:opacity-30 text-slate-300 cursor-pointer"
                >
                  ↓
                </button>
                <button
                  type="button"
                  onClick={(e) => { e.stopPropagation(); removeSlide(idx) }}
                  disabled={slides.length <= 1}
                  className="px-2.5 py-1 rounded-lg text-[11px] bg-red-500/10 disabled:opacity-30 text-red-400 cursor-pointer"
                >
                  Hapus
                </button>
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
              <div className="space-y-1">
                <label className="block text-[10px] font-bold uppercase text-slate-500">Tag Pill</label>
                <input
                  type="text"
                  value={sl.tag || ''}
                  onChange={(e) => updateSlideField(idx, 'tag', e.target.value)}
                  className="w-full px-3 py-2 bg-slate-950 border border-slate-800 rounded-xl text-xs text-slate-200 focus:outline-none focus:border-indigo-500"
                />
              </div>

              <div className="space-y-1">
                <label className="block text-[10px] font-bold uppercase text-slate-500">Sumber Latar Slide</label>
                <select
                  value={sl.visualSource || 'solid_theme'}
                  onChange={(e) => {
                    const vs = e.target.value
                    if (vs === 'workspace_asset' && !sl.workspaceAssetId && workspaceVisuals.length > 0) {
                      const first = workspaceVisuals[0]
                      updateSlideFields(idx, {
                        visualSource: 'workspace_asset',
                        workspaceAssetId: first.id,
                        assetPageIndex: first.type === 'pdf' ? 0 : null,
                      })
                    } else {
                      updateSlideField(idx, 'visualSource', vs)
                    }
                  }}
                  className="w-full px-3 py-2 bg-slate-950 border border-slate-800 rounded-xl text-xs text-slate-200 focus:outline-none focus:border-indigo-500"
                >
                  <option value="solid_theme">Desain Grafis Tema (Cepat &amp; Tajam)</option>
                  <option value="ai_image">AI Image Background (DALL-E / Fallback)</option>
                  {(workspaceVisuals.length > 0 || sl.visualSource === 'workspace_asset') && (
                    <option value="workspace_asset">Aset Workspace (Gambar / Slide PDF)</option>
                  )}
                  {productImages.length > 0 && <option value="product_asset">Foto Produk Katalog</option>}
                </select>
              </div>

              <div className="space-y-1">
                <label className="block text-[10px] font-bold uppercase text-slate-500">Heading Slide</label>
                <input
                  type="text"
                  value={sl.heading || ''}
                  onChange={(e) => updateSlideField(idx, 'heading', e.target.value)}
                  className="w-full px-3 py-2 bg-slate-950 border border-slate-800 rounded-xl text-xs text-slate-100 focus:outline-none focus:border-indigo-500"
                />
              </div>
            </div>

            {sl.visualSource === 'product_asset' && productImages.length > 0 && (
              <div className="flex flex-wrap gap-2 p-2.5 rounded-xl bg-emerald-500/5 border border-emerald-500/20">
                {productImages.map((a) => (
                  <button
                    key={a.id}
                    type="button"
                    onClick={() => updateSlideField(idx, 'productAssetId', a.id)}
                    className={`p-1.5 rounded-xl border flex items-center gap-2 cursor-pointer ${
                      sl.productAssetId === a.id
                        ? 'bg-emerald-500/20 border-emerald-400 text-emerald-200'
                        : 'bg-slate-950 border-slate-800 text-slate-400'
                    }`}
                  >
                    <img src={a.url} alt={a.originalName} className="w-8 h-8 rounded object-cover" />
                    <span className="text-[11px] max-w-[100px] truncate pr-1">{a.originalName}</span>
                  </button>
                ))}
              </div>
            )}

            {sl.visualSource === 'workspace_asset' && (
              <div className="p-2.5 rounded-xl bg-indigo-500/5 border border-indigo-500/25 space-y-2">
                {workspaceVisuals.length === 0 ? (
                  <p className="text-[11px] text-slate-500">Belum ada gambar/PDF di Pustaka Aset workspace.</p>
                ) : (
                  <>
                    <div className="flex flex-wrap gap-2">
                      {workspaceVisuals.map((a) => (
                        <button
                          key={a.id}
                          type="button"
                          onClick={() => updateSlideFields(idx, {
                            workspaceAssetId: a.id,
                            assetPageIndex: a.type === 'pdf' ? 0 : null,
                          })}
                          className={`p-1.5 rounded-xl border flex items-center gap-2 cursor-pointer ${
                            sl.workspaceAssetId === a.id
                              ? 'bg-indigo-600/25 border-indigo-400 text-indigo-200'
                              : 'bg-slate-950 border-slate-800 text-slate-400'
                          }`}
                        >
                          {a.thumbnailUrl ? (
                            <img src={a.thumbnailUrl} alt={a.originalName} className="w-8 h-8 rounded object-cover" />
                          ) : (
                            <span className="w-8 h-8 rounded bg-slate-800 flex items-center justify-center text-xs">
                              {a.type === 'pdf' ? '📄' : '🖼️'}
                            </span>
                          )}
                          <span className="text-[11px] max-w-[110px] truncate pr-1">{a.originalName}</span>
                        </button>
                      ))}
                    </div>

                    {(() => {
                      const pickedWs = workspaceVisuals.find((a) => a.id === sl.workspaceAssetId)
                      if (!pickedWs || pickedWs.type !== 'pdf' || !pickedWs.pages?.length) return null
                      return (
                        <div className="flex flex-wrap items-center gap-1.5 pt-1 border-t border-slate-800/70">
                          <span className="text-[10px] font-bold uppercase text-amber-300 mr-1">Halaman PDF:</span>
                          {pickedWs.pages.filter((p) => p.hasImage).map((pg, pIdx) => (
                            <button
                              key={pg.page}
                              type="button"
                              onClick={() => updateSlideField(idx, 'assetPageIndex', pIdx)}
                              className={`px-2 py-0.5 rounded text-[10px] font-bold border cursor-pointer ${
                                (sl.assetPageIndex ?? 0) === pIdx
                                  ? 'bg-amber-500/25 border-amber-400 text-amber-200'
                                  : 'bg-slate-950 border-slate-800 text-slate-400'
                              }`}
                            >
                              Hal {pg.page}
                            </button>
                          ))}
                        </div>
                      )
                    })()}
                  </>
                )}
              </div>
            )}

            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              <div className="space-y-1">
                <label className="block text-[10px] font-bold uppercase text-slate-500">Isi Teks Slide</label>
                <textarea
                  rows={2}
                  value={sl.body || ''}
                  onChange={(e) => updateSlideField(idx, 'body', e.target.value)}
                  className="w-full px-3 py-2 bg-slate-950 border border-slate-800 rounded-xl text-xs text-slate-200 focus:outline-none focus:border-indigo-500 resize-none"
                />
              </div>

              {sl.visualSource === 'ai_image' && (
                <div className="space-y-1">
                  <label className="block text-[10px] font-bold uppercase text-slate-500">Visual Prompt Latar AI</label>
                  <textarea
                    rows={2}
                    value={sl.visualPrompt || ''}
                    onChange={(e) => updateSlideField(idx, 'visualPrompt', e.target.value)}
                    className="w-full px-3 py-2 bg-slate-950 border border-slate-800 rounded-xl text-xs text-slate-400 focus:outline-none focus:border-indigo-500 resize-none"
                  />
                </div>
              )}
            </div>
          </div>
        ))}
      </div>

      {showOmnichannelModal && (
        <OmnichannelPublishModal
          isOpen={showOmnichannelModal}
          onClose={() => setShowOmnichannelModal(false)}
          contentType="post"
          post={post}
          brandId={post?.brandId}
        />
      )}
    </div>
  )
}
