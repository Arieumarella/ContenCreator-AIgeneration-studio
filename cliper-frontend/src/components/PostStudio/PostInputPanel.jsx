import { useState, useEffect } from 'react'
import { Link } from 'react-router-dom'
import { useBrands } from '../../context/BrandContext'
import AssetPickerBar from '../Assets/AssetPickerBar'
import { getBrandDetail } from '../../services/api'

const THEME_OPTIONS = [
  { value: 'edu_dark', label: 'Edu Dark (Lentera)', desc: 'Slate biru gelap, elegan untuk sains & edukasi', swatch: 'from-slate-900 to-indigo-950 border-sky-400/50' },
  { value: 'clean_editorial', label: 'Clean Editorial', desc: 'Putih bersih minimalis ala majalah modern', swatch: 'from-slate-100 to-slate-200 border-indigo-500/50' },
  { value: 'shopee_promo', label: 'Shopee / Affiliate Promo', desc: 'Emerald kontras tinggi dengan badge harga promo', swatch: 'from-emerald-950 to-slate-950 border-emerald-400/50' },
  { value: 'bold_highlight', label: 'Bold Viral Highlight', desc: 'Hitam & kuning tegas untuk hook sosial media', swatch: 'from-zinc-900 to-black border-yellow-400/50' },
]

function formatRupiah(val) {
  if (val === null || val === undefined || val === '') return ''
  return new Intl.NumberFormat('id-ID', { style: 'currency', currency: 'IDR', maximumFractionDigits: 0 }).format(val)
}

export default function PostInputPanel({ onGenerate, isLoading }) {
  const { activeBrand, activeBrandId } = useBrands()
  const [prompt, setPrompt] = useState(() => localStorage.getItem('post_prompt') || '')
  const [format, setFormat] = useState('carousel')
  const [slideCount, setSlideCount] = useState(5)
  const [aspectRatio, setAspectRatio] = useState('4:5')
  const [designTheme, setDesignTheme] = useState(() => (activeBrand?.brandType === 'store' ? 'shopee_promo' : 'edu_dark'))
  const [productId, setProductId] = useState('')
  const [products, setProducts] = useState([])
  const [attachedByBrand, setAttachedByBrand] = useState({})

  useEffect(() => {
    localStorage.setItem('post_prompt', prompt)
  }, [prompt])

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

  const showProductSection = activeBrand && (activeBrand.brandType === 'store' || activeBrand.brandType === 'hybrid')
  const brandBucketKey = activeBrandId || '__global__'
  const attachedAssetIds = attachedByBrand[brandBucketKey] || []

  const triggerSubmit = (autoRender) => {
    if (!prompt.trim() || isLoading) return
    onGenerate({
      prompt: prompt.trim(),
      brandId: activeBrandId || null,
      productId: productId || null,
      attachedAssetIds,
      format,
      slideCount: format === 'single_image' ? 1 : slideCount,
      aspectRatio,
      designTheme,
      autoRender,
    })
  }

  return (
    <section className="space-y-6 max-w-4xl mx-auto">
      <div className="text-center space-y-2 mt-2">
        <h1 className="text-3xl sm:text-4xl font-extrabold tracking-tight bg-gradient-to-r from-sky-400 via-indigo-300 to-emerald-400 bg-clip-text text-transparent">
          Post &amp; Carousel Studio
        </h1>
        <p className="text-xs sm:text-sm text-slate-400 max-w-xl mx-auto leading-relaxed">
          Buat konten gambar tunggal atau Carousel multi-slide lengkap dengan narasi/caption adaptif untuk Instagram, Facebook, X, Threads, dan YouTube Community.
        </p>
      </div>

      <div className="bg-slate-900/35 border border-slate-800/80 rounded-2xl p-6 md:p-7 backdrop-blur-md shadow-2xl space-y-6">
        {/* Format & Slide Count */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
          <div className="space-y-2">
            <label className="block text-[10px] font-bold text-slate-400 uppercase tracking-wider">1. Format Konten</label>
            <div className="grid grid-cols-2 gap-2.5">
              <button
                type="button"
                disabled={isLoading}
                onClick={() => setFormat('carousel')}
                className={`p-3 rounded-xl border text-left transition-all cursor-pointer ${
                  format === 'carousel'
                    ? 'bg-indigo-600/15 border-indigo-500 text-indigo-200'
                    : 'bg-slate-950/45 border-slate-800 text-slate-400 hover:border-slate-700'
                }`}
              >
                <div className="text-xs font-bold">📑 Carousel Slide</div>
                <div className="text-[10px] text-slate-500 mt-0.5">3–7 slide + narasi lengkap</div>
              </button>
              <button
                type="button"
                disabled={isLoading}
                onClick={() => setFormat('single_image')}
                className={`p-3 rounded-xl border text-left transition-all cursor-pointer ${
                  format === 'single_image'
                    ? 'bg-indigo-600/15 border-indigo-500 text-indigo-200'
                    : 'bg-slate-950/45 border-slate-800 text-slate-400 hover:border-slate-700'
                }`}
              >
                <div className="text-xs font-bold">🖼️ Single Image</div>
                <div className="text-[10px] text-slate-500 mt-0.5">1 poster / infografis + caption</div>
              </button>
            </div>
          </div>

          <div className="space-y-2">
            <label className="block text-[10px] font-bold text-slate-400 uppercase tracking-wider">Rasio Aspek</label>
            <div className="grid grid-cols-3 gap-2">
              {[
                { value: '4:5', label: '4:5 IG Feed' },
                { value: '1:1', label: '1:1 Persegi' },
                { value: '16:9', label: '16:9 X / YT' },
              ].map((ar) => (
                <button
                  key={ar.value}
                  type="button"
                  disabled={isLoading}
                  onClick={() => setAspectRatio(ar.value)}
                  className={`py-3 px-2 rounded-xl border text-xs font-bold transition-all cursor-pointer ${
                    aspectRatio === ar.value
                      ? 'bg-indigo-600/15 border-indigo-500 text-indigo-300'
                      : 'bg-slate-950/45 border-slate-800 text-slate-400 hover:border-slate-700'
                  }`}
                >
                  {ar.label}
                </button>
              ))}
            </div>
          </div>
        </div>

        {/* Slide count pills */}
        {format === 'carousel' && (
          <div className="space-y-2">
            <label className="block text-[10px] font-bold text-slate-400 uppercase tracking-wider">Jumlah Slide Carousel</label>
            <div className="flex flex-wrap gap-2">
              {[3, 4, 5, 6, 7].map((cnt) => (
                <button
                  key={cnt}
                  type="button"
                  disabled={isLoading}
                  onClick={() => setSlideCount(cnt)}
                  className={`px-4 py-1.5 rounded-xl border text-xs font-bold transition-all cursor-pointer ${
                    slideCount === cnt
                      ? 'bg-sky-500/20 border-sky-400 text-sky-300'
                      : 'bg-slate-950/45 border-slate-800 text-slate-400 hover:border-slate-700'
                  }`}
                >
                  {cnt} Slide
                </button>
              ))}
            </div>
          </div>
        )}

        {/* Design Theme Selector */}
        <div className="space-y-2">
          <label className="block text-[10px] font-bold text-slate-400 uppercase tracking-wider">2. Tema Desain Grafis</label>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5">
            {THEME_OPTIONS.map((t) => (
              <button
                key={t.value}
                type="button"
                disabled={isLoading}
                onClick={() => setDesignTheme(t.value)}
                className={`p-3 rounded-xl border text-left transition-all cursor-pointer space-y-1.5 ${
                  designTheme === t.value
                    ? 'bg-indigo-600/15 border-indigo-500 text-indigo-200'
                    : 'bg-slate-950/45 border-slate-800 text-slate-400 hover:border-slate-700'
                }`}
              >
                <div className="flex items-center gap-2">
                  <span className={`w-4 h-4 rounded-full bg-gradient-to-br border ${t.swatch} shrink-0`} />
                  <span className="text-xs font-bold truncate">{t.label}</span>
                </div>
                <p className="text-[10px] text-slate-500 leading-snug">{t.desc}</p>
              </button>
            ))}
          </div>
        </div>

        {/* Optional Product Selector */}
        {showProductSection && (
          <div className="space-y-2 p-4 rounded-xl bg-emerald-500/5 border border-emerald-500/20">
            <div className="flex items-center justify-between gap-2">
              <label className="block text-[10px] font-bold text-emerald-300 uppercase tracking-wider">
                Produk Katalog ({activeBrand.name})
              </label>
              <Link to={`/workspace?brandId=${activeBrand.id}`} className="text-[11px] text-emerald-400 hover:underline">
                Kelola Katalog →
              </Link>
            </div>
            <select
              value={productId}
              onChange={(e) => {
                const pid = e.target.value
                setProductId(pid)
                const prod = products.find((p) => p.id === pid)
                if (prod && !prompt.trim()) {
                  setPrompt(`Keunggulan dan promo spesial ${prod.name}`)
                }
              }}
              disabled={isLoading}
              className="w-full px-3 py-2.5 bg-slate-950 border border-slate-800 rounded-xl text-xs text-slate-200 focus:outline-none focus:border-emerald-500"
            >
              <option value="">-- Tanpa Produk Spesifik --</option>
              {products.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name} {p.promoPrice ? `(${formatRupiah(p.promoPrice)})` : p.price ? `(${formatRupiah(p.price)})` : ''}
                </option>
              ))}
            </select>
          </div>
        )}

        {/* Multi-Asset Picker (PDF/TXT Grounding & Images) */}
        <AssetPickerBar
          brandId={activeBrandId || null}
          brandName={activeBrand?.name || null}
          selectedIds={attachedAssetIds}
          onChange={(nextIds) => setAttachedByBrand((prev) => ({ ...prev, [brandBucketKey]: nextIds }))}
          allowedTypes={['image', 'pdf', 'text']}
          disabled={isLoading}
        />

        {/* Topic Input */}
        <div className="space-y-2">
          <label className="block text-[10px] font-bold text-slate-400 uppercase tracking-wider">3. Topik, Konsep, atau Brief Konten *</label>
          <textarea
            rows={3}
            value={prompt}
            onChange={(e) => setPrompt(e.target.value)}
            disabled={isLoading}
            placeholder={
              activeBrand?.brandType === 'store'
                ? 'Contoh: 5 alasan kenapa sepatu lari ini bikin lari makin nyaman + promo spesial minggu ini...'
                : 'Contoh: 5 Hukum Newton dan cara kerjanya dalam kehidupan sehari-hari...'
            }
            className="w-full px-4 py-3 bg-slate-950/60 border border-slate-800 rounded-xl text-xs text-slate-100 placeholder:text-slate-600 focus:outline-none focus:border-indigo-500 resize-none"
          />
        </div>

        {/* Actions */}
        <div className="flex flex-col sm:flex-row gap-3 pt-1">
          <button
            type="button"
            disabled={isLoading || !prompt.trim()}
            onClick={() => triggerSubmit(false)}
            className="flex-1 py-3.5 px-5 bg-indigo-600 hover:bg-indigo-500 disabled:opacity-50 text-white rounded-xl text-xs font-bold transition-all cursor-pointer shadow-lg shadow-indigo-600/20"
          >
            {isLoading ? 'Menyusun Rancangan...' : '📝 Buat Draft Slide & Narasi'}
          </button>
          <button
            type="button"
            disabled={isLoading || !prompt.trim()}
            onClick={() => triggerSubmit(true)}
            className="sm:w-64 py-3.5 px-4 bg-emerald-600/90 hover:bg-emerald-500 disabled:opacity-50 text-white rounded-xl text-xs font-bold transition-all cursor-pointer"
          >
            ⚡ 1-Klik Generate &amp; Render
          </button>
        </div>
      </div>
    </section>
  )
}
