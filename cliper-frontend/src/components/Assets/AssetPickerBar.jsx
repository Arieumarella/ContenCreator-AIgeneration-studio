import { useState, useEffect, useRef } from 'react'
import {
  getWorkspaceAssets,
  uploadWorkspaceAssets,
  getStockConfig,
  saveStockConfig,
  searchStockMedia,
  importStockMedia,
} from '../../services/api'

const TYPE_META = {
  pdf: { badge: 'PDF', color: 'bg-amber-500/15 text-amber-300 border-amber-500/30', icon: '📄' },
  text: { badge: 'TXT', color: 'bg-sky-500/15 text-sky-300 border-sky-500/30', icon: '📝' },
  image: { badge: 'IMG', color: 'bg-indigo-500/15 text-indigo-300 border-indigo-500/30', icon: '🖼️' },
  video: { badge: 'B-ROLL', color: 'bg-emerald-500/15 text-emerald-300 border-emerald-500/30', icon: '🎬' },
  audio: { badge: 'AUDIO', color: 'bg-purple-500/15 text-purple-300 border-purple-500/30', icon: '🎵' },
}

export default function AssetPickerBar({
  brandId = null,
  brandName = null,
  selectedIds = [],
  onChange,
  allowedTypes = ['image', 'pdf', 'text', 'video'],
  disabled = false,
}) {
  const [assets, setAssets] = useState([])
  const [loading, setLoading] = useState(true)
  const [uploading, setUploading] = useState(false)
  const [errorMsg, setErrorMsg] = useState(null)

  const [showStockDrawer, setShowStockDrawer] = useState(false)
  const [stockConfigured, setStockConfigured] = useState(false)
  const [stockKeyInput, setStockKeyInput] = useState('')
  const [savingKey, setSavingKey] = useState(false)
  const [stockType, setStockType] = useState(() => (allowedTypes.includes('video') ? 'video' : 'photo'))
  const [stockQuery, setStockQuery] = useState('')
  const [stockResults, setStockResults] = useState([])
  const [searchingStock, setSearchingStock] = useState(false)
  const [importingId, setImportingId] = useState(null)

  const fileInputRef = useRef(null)

  useEffect(() => {
    let active = true
    Promise.all([getWorkspaceAssets(brandId || 'all', null, Boolean(brandId)), getStockConfig()])
      .then(([aRes, sRes]) => {
        if (!active) return
        setAssets(aRes.data.assets || [])
        setStockConfigured(Boolean(sRes.data.configured))
      })
      .catch(() => {
        if (active) setAssets([])
      })
      .finally(() => {
        if (active) setLoading(false)
      })
    return () => { active = false }
  }, [brandId])

  const visibleAssets = assets.filter((a) => allowedTypes.includes(a.type))
  const selectedAssets = visibleAssets.filter((a) => selectedIds.includes(a.id))
  const hasDocSelected = selectedAssets.some((a) => a.type === 'pdf' || a.type === 'text')

  const toggleAsset = (id) => {
    if (disabled) return
    if (selectedIds.includes(id)) {
      onChange(selectedIds.filter((x) => x !== id))
    } else {
      onChange([...selectedIds, id])
    }
  }

  const handleInstantUpload = async (e) => {
    const files = Array.from(e.target.files || [])
    e.target.value = ''
    if (files.length === 0) return

    setUploading(true)
    setErrorMsg(null)
    try {
      const res = await uploadWorkspaceAssets(files, brandId || null)
      const created = res.data.assets || []
      setAssets((prev) => [...created, ...prev])
      const newIds = created.filter((a) => allowedTypes.includes(a.type)).map((a) => a.id)
      if (newIds.length > 0) {
        onChange(Array.from(new Set([...selectedIds, ...newIds])))
      }
    } catch (err) {
      setErrorMsg(err.response?.data?.error || 'Gagal mengunggah file bahan')
    } finally {
      setUploading(false)
    }
  }

  const handleSavePexelsKey = async (e) => {
    e.preventDefault()
    if (!stockKeyInput.trim()) return
    setSavingKey(true)
    setErrorMsg(null)
    try {
      const res = await saveStockConfig(stockKeyInput.trim())
      setStockConfigured(Boolean(res.data.configured))
      setStockKeyInput('')
    } catch (err) {
      setErrorMsg(err.response?.data?.error || 'Gagal menyimpan API Key Pexels')
    } finally {
      setSavingKey(false)
    }
  }

  const handleSearchStock = async (e) => {
    e.preventDefault()
    if (!stockQuery.trim()) return
    setSearchingStock(true)
    setErrorMsg(null)
    try {
      const res = await searchStockMedia({ q: stockQuery.trim(), type: stockType, perPage: 6 })
      setStockResults(res.data.items || [])
    } catch (err) {
      setErrorMsg(err.response?.data?.error || 'Gagal mencari media di Pexels')
    } finally {
      setSearchingStock(false)
    }
  }

  const handleImportStock = async (item) => {
    setImportingId(item.id)
    setErrorMsg(null)
    try {
      const res = await importStockMedia({
        downloadUrl: item.downloadUrl,
        type: item.type,
        title: item.title,
        brandId: brandId || null,
      })
      const created = res.data.asset
      if (created) {
        setAssets((prev) => [created, ...prev])
        if (allowedTypes.includes(created.type)) {
          onChange(Array.from(new Set([...selectedIds, created.id])))
        }
      }
    } catch (err) {
      setErrorMsg(err.response?.data?.error || 'Gagal mengimpor stock media')
    } finally {
      setImportingId(null)
    }
  }

  const acceptString = [
    allowedTypes.includes('image') ? '.jpg,.jpeg,.png,.webp' : '',
    allowedTypes.includes('pdf') ? '.pdf' : '',
    allowedTypes.includes('text') ? '.txt,.md' : '',
    allowedTypes.includes('video') ? '.mp4,.mov,.mkv,.webm' : '',
  ].filter(Boolean).join(',')

  return (
    <div className="p-4 rounded-xl bg-slate-950/55 border border-slate-800 space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <div className="text-[10px] font-bold uppercase tracking-wider text-slate-300">
            Lampirkan Bahan / Aset Referensi (Opsional{brandName ? ` • ${brandName}` : ''})
          </div>
          <p className="text-[11px] text-slate-500">
            Unggah PDF/TXT (dibaca AI sebagai dasar naskah), gambar{allowedTypes.includes('video') ? ', atau B-Roll MP4' : ''}.
          </p>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <input
            ref={fileInputRef}
            type="file"
            multiple
            accept={acceptString}
            onChange={handleInstantUpload}
            className="hidden"
          />
          <button
            type="button"
            disabled={disabled || uploading}
            onClick={() => fileInputRef.current?.click()}
            className="px-3 py-1.5 rounded-lg text-[11px] font-bold bg-indigo-600/20 hover:bg-indigo-600/30 border border-indigo-500/40 text-indigo-300 cursor-pointer disabled:opacity-50"
          >
            {uploading ? 'Mengunggah...' : '+ Upload PDF / Gambar / Klip'}
          </button>
          <button
            type="button"
            disabled={disabled}
            onClick={() => setShowStockDrawer((v) => !v)}
            className="px-3 py-1.5 rounded-lg text-[11px] font-semibold bg-slate-800 hover:bg-slate-700 border border-slate-700 text-slate-300 cursor-pointer"
          >
            🔍 Stock HD Pexels
          </button>
        </div>
      </div>

      {errorMsg && (
        <div className="p-2.5 rounded-lg bg-red-500/10 border border-red-500/30 text-[11px] text-red-300 flex items-center justify-between">
          <span>{errorMsg}</span>
          <button type="button" onClick={() => setErrorMsg(null)} className="ml-2 cursor-pointer">✕</button>
        </div>
      )}

      {/* Optional Stock Media Search Drawer */}
      {showStockDrawer && (
        <div className="p-3 rounded-xl bg-slate-900/70 border border-slate-700 space-y-3">
          {!stockConfigured ? (
            <form onSubmit={handleSavePexelsKey} className="flex flex-wrap items-center gap-2">
              <input
                type="password"
                value={stockKeyInput}
                onChange={(e) => setStockKeyInput(e.target.value)}
                placeholder="Tempel API Key Pexels (gratis di pexels.com/api)"
                className="flex-1 min-w-[200px] px-3 py-1.5 bg-slate-950 border border-slate-800 rounded-lg text-xs text-slate-200 focus:outline-none focus:border-indigo-500"
              />
              <button
                type="submit"
                disabled={savingKey || !stockKeyInput.trim()}
                className="px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold cursor-pointer disabled:opacity-50"
              >
                {savingKey ? 'Menyimpan...' : 'Simpan Key Pexels'}
              </button>
            </form>
          ) : (
            <>
              <form onSubmit={handleSearchStock} className="flex flex-wrap items-center gap-2">
                {allowedTypes.includes('video') && (
                  <select
                    value={stockType}
                    onChange={(e) => setStockType(e.target.value)}
                    className="px-2.5 py-1.5 bg-slate-950 border border-slate-800 rounded-lg text-xs text-slate-200"
                  >
                    <option value="video">Video B-Roll HD</option>
                    <option value="photo">Foto HD</option>
                  </select>
                )}
                <input
                  type="text"
                  value={stockQuery}
                  onChange={(e) => setStockQuery(e.target.value)}
                  placeholder="Cari: physics galaxy, running shoes, laboratory..."
                  className="flex-1 min-w-[180px] px-3 py-1.5 bg-slate-950 border border-slate-800 rounded-lg text-xs text-slate-200 focus:outline-none focus:border-indigo-500"
                />
                <button
                  type="submit"
                  disabled={searchingStock || !stockQuery.trim()}
                  className="px-3 py-1.5 rounded-lg bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-bold cursor-pointer disabled:opacity-50"
                >
                  {searchingStock ? 'Mencari...' : 'Cari'}
                </button>
              </form>

              {stockResults.length > 0 && (
                <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                  {stockResults.map((item) => (
                    <div key={item.id} className="p-2 rounded-lg bg-slate-950 border border-slate-800 space-y-1.5">
                      <img src={item.thumbnailUrl} alt={item.title} className="w-full h-20 object-cover rounded" />
                      <div className="text-[10px] text-slate-300 truncate">{item.title}</div>
                      <button
                        type="button"
                        disabled={importingId === item.id}
                        onClick={() => handleImportStock(item)}
                        className="w-full py-1 rounded bg-emerald-600/20 hover:bg-emerald-600/35 border border-emerald-500/30 text-emerald-300 text-[10px] font-bold cursor-pointer"
                      >
                        {importingId === item.id ? 'Mengimpor...' : '+ Impor & Lampirkan'}
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </>
          )}
        </div>
      )}

      {/* Assets Picker Strip */}
      {loading ? (
        <div className="text-[11px] text-slate-500 py-2">Memuat pustaka aset workspace...</div>
      ) : visibleAssets.length === 0 ? (
        <div className="text-[11px] text-slate-500 py-2">
          Belum ada aset terunggah. Klik <strong>+ Upload PDF / Gambar / Klip</strong> di atas untuk melampirkan bahan.
        </div>
      ) : (
        <div className="flex flex-wrap gap-2 max-h-40 overflow-y-auto pr-1">
          {visibleAssets.map((asset) => {
            const isPicked = selectedIds.includes(asset.id)
            const meta = TYPE_META[asset.type] || TYPE_META.image
            return (
              <button
                key={asset.id}
                type="button"
                disabled={disabled}
                onClick={() => toggleAsset(asset.id)}
                className={`p-1.5 rounded-xl border flex items-center gap-2 text-left transition-all cursor-pointer ${
                  isPicked
                    ? 'bg-indigo-600/20 border-indigo-400 text-indigo-200 shadow-sm'
                    : 'bg-slate-900/80 border-slate-800 text-slate-400 hover:border-slate-700 hover:text-slate-200'
                }`}
              >
                {asset.thumbnailUrl ? (
                  <img src={asset.thumbnailUrl} alt={asset.originalName} className="w-9 h-9 rounded-lg object-cover shrink-0" />
                ) : (
                  <span className="w-9 h-9 rounded-lg bg-slate-800 flex items-center justify-center text-sm shrink-0">
                    {meta.icon}
                  </span>
                )}
                <div className="min-w-0 pr-1.5">
                  <div className="text-[11px] font-semibold max-w-[130px] truncate">{asset.originalName}</div>
                  <div className="flex items-center gap-1 mt-0.5">
                    <span className={`px-1.5 py-0.2 rounded text-[9px] font-bold border ${meta.color}`}>
                      {meta.badge}
                    </span>
                    {asset.type === 'pdf' && asset.pageCount > 0 && (
                      <span className="text-[9px] text-slate-500">{asset.pageCount} hal</span>
                    )}
                    {asset.type === 'video' && asset.durationSec !== null && (
                      <span className="text-[9px] text-slate-500">{asset.durationSec}s</span>
                    )}
                  </div>
                </div>
                {isPicked && <span className="text-indigo-300 text-xs font-bold pr-1">✓</span>}
              </button>
            )
          })}
        </div>
      )}

      {selectedAssets.length > 0 && (
        <div className="flex flex-wrap items-center justify-between gap-2 pt-1 text-[11px]">
          <span className="text-indigo-300 font-medium">
            {selectedAssets.length} bahan dilampirkan
            {hasDocSelected ? ' — isi PDF/TXT otomatis dijadikan dasar fakta naskah AI!' : ''}
          </span>
          <button
            type="button"
            onClick={() => onChange([])}
            className="text-slate-400 hover:text-slate-200 underline cursor-pointer"
          >
            Kosongkan Pilihan
          </button>
        </div>
      )}
    </div>
  )
}
