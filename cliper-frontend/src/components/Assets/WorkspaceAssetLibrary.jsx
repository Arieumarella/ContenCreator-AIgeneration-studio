import { useState, useEffect, useRef } from 'react'
import {
  getWorkspaceAssets,
  uploadWorkspaceAssets,
  deleteWorkspaceAsset,
  getStockConfig,
  saveStockConfig,
  clearStockConfig,
  searchStockMedia,
  importStockMedia,
} from '../../services/api'

const FILTER_TABS = [
  { key: 'all', label: 'Semua Aset' },
  { key: 'pdf', label: 'PDF' },
  { key: 'text', label: 'Teks / Notes' },
  { key: 'image', label: 'Gambar' },
  { key: 'video', label: 'Video B-Roll' },
]

function formatBytes(bytes) {
  if (!bytes) return '0 KB'
  if (bytes < 1024 * 1024) return `${Math.max(1, Math.round(bytes / 1024))} KB`
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`
}

export default function WorkspaceAssetLibrary({ brandId, brandName, onChanged }) {
  const [assets, setAssets] = useState([])
  const [filterType, setFilterType] = useState('all')
  const [loading, setLoading] = useState(true)
  const [uploading, setUploading] = useState(false)
  const [feedback, setFeedback] = useState(null)

  const [stockConfigured, setStockConfigured] = useState(false)
  const [stockKeyPreview, setStockKeyPreview] = useState(null)
  const [pexelsKeyInput, setPexelsKeyInput] = useState('')
  const [savingKey, setSavingKey] = useState(false)
  const [stockQuery, setStockQuery] = useState('')
  const [stockType, setStockType] = useState('video')
  const [stockItems, setStockItems] = useState([])
  const [searchingStock, setSearchingStock] = useState(false)
  const [importingId, setImportingId] = useState(null)

  const fileInputRef = useRef(null)

  useEffect(() => {
    let active = true
    Promise.all([
      getWorkspaceAssets(brandId, null, false),
      getStockConfig(),
    ])
      .then(([aRes, sRes]) => {
        if (!active) return
        setAssets(aRes.data.assets || [])
        setStockConfigured(Boolean(sRes.data.configured))
        setStockKeyPreview(sRes.data.keyPreview || null)
      })
      .catch((err) => {
        if (active) setFeedback({ type: 'error', message: err.response?.data?.error || 'Gagal memuat pustaka aset' })
      })
      .finally(() => {
        if (active) setLoading(false)
      })
    return () => { active = false }
  }, [brandId])

  const handleUploadFiles = async (e) => {
    const files = Array.from(e.target.files || [])
    e.target.value = ''
    if (files.length === 0) return

    setUploading(true)
    setFeedback(null)
    try {
      const res = await uploadWorkspaceAssets(files, brandId)
      const created = res.data.assets || []
      setAssets((prev) => [...created, ...prev])
      setFeedback({ type: 'success', message: `${created.length} file berhasil diproses ke Pustaka Aset!` })
      if (onChanged) onChanged()
    } catch (err) {
      setFeedback({ type: 'error', message: err.response?.data?.error || 'Gagal mengunggah file aset' })
    } finally {
      setUploading(false)
    }
  }

  const handleDeleteAsset = async (asset) => {
    if (!window.confirm(`Hapus aset "${asset.originalName}" secara permanen?`)) return
    try {
      await deleteWorkspaceAsset(asset.id)
      setAssets((prev) => prev.filter((a) => a.id !== asset.id))
      setFeedback({ type: 'success', message: `Aset "${asset.originalName}" dihapus` })
      if (onChanged) onChanged()
    } catch (err) {
      setFeedback({ type: 'error', message: err.response?.data?.error || 'Gagal menghapus aset' })
    }
  }

  const handleSaveStockKey = async (e) => {
    e.preventDefault()
    if (!pexelsKeyInput.trim()) return
    setSavingKey(true)
    setFeedback(null)
    try {
      const res = await saveStockConfig(pexelsKeyInput.trim())
      setStockConfigured(true)
      setStockKeyPreview(res.data.keyPreview || '••••••')
      setPexelsKeyInput('')
      setFeedback({ type: 'success', message: 'API Key Pexels tersimpan terenkripsi!' })
    } catch (err) {
      setFeedback({ type: 'error', message: err.response?.data?.error || 'Gagal menyimpan key Pexels' })
    } finally {
      setSavingKey(false)
    }
  }

  const handleClearStockKey = async () => {
    try {
      await clearStockConfig()
      setStockConfigured(false)
      setStockKeyPreview(null)
      setStockItems([])
    } catch (err) {
      setFeedback({ type: 'error', message: err.response?.data?.error || 'Gagal menghapus key Pexels' })
    }
  }

  const handleSearchStock = async (e) => {
    e.preventDefault()
    if (!stockQuery.trim()) return
    setSearchingStock(true)
    setFeedback(null)
    try {
      const res = await searchStockMedia({ q: stockQuery.trim(), type: stockType, perPage: 6 })
      setStockItems(res.data.items || [])
    } catch (err) {
      setFeedback({ type: 'error', message: err.response?.data?.error || 'Gagal mencari stock Pexels' })
    } finally {
      setSearchingStock(false)
    }
  }

  const handleImportStock = async (item) => {
    setImportingId(item.id)
    setFeedback(null)
    try {
      const res = await importStockMedia({
        downloadUrl: item.downloadUrl,
        type: item.type,
        title: item.title,
        brandId,
      })
      if (res.data.asset) {
        setAssets((prev) => [res.data.asset, ...prev])
        setFeedback({ type: 'success', message: `"${res.data.asset.originalName}" diimpor ke workspace!` })
        if (onChanged) onChanged()
      }
    } catch (err) {
      setFeedback({ type: 'error', message: err.response?.data?.error || 'Gagal mengimpor stock media' })
    } finally {
      setImportingId(null)
    }
  }

  const filteredAssets = filterType === 'all' ? assets : assets.filter((a) => a.type === filterType)

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h3 className="text-xs font-bold text-slate-200">Pustaka Aset &amp; Bahan Konten ({brandName})</h3>
          <p className="text-[11px] text-slate-500">
            Simpan PDF/E-Book (teks otomatis diekstrak untuk AI), catatan TXT, foto, dan klip B-Roll video untuk Studio &amp; Carousel.
          </p>
        </div>
        <div>
          <input
            ref={fileInputRef}
            type="file"
            multiple
            accept=".jpg,.jpeg,.png,.webp,.pdf,.txt,.md,.mp4,.mov,.mkv,.webm,.mp3,.wav"
            onChange={handleUploadFiles}
            className="hidden"
          />
          <button
            type="button"
            disabled={uploading}
            onClick={() => fileInputRef.current?.click()}
            className="px-4 py-2 bg-indigo-600 hover:bg-indigo-500 disabled:opacity-50 text-white rounded-xl text-xs font-bold cursor-pointer"
          >
            {uploading ? 'Memproses Upload...' : '+ Upload Aset Baru'}
          </button>
        </div>
      </div>

      {feedback && (
        <div className={`p-3 rounded-xl border text-xs flex items-center justify-between ${
          feedback.type === 'success'
            ? 'bg-emerald-500/10 border-emerald-500/30 text-emerald-300'
            : 'bg-red-500/10 border-red-500/30 text-red-300'
        }`}>
          <span>{feedback.message}</span>
          <button type="button" onClick={() => setFeedback(null)} className="ml-3 cursor-pointer">✕</button>
        </div>
      )}

      {/* Pexels Stock Media HD Box */}
      <div className="p-4 rounded-xl bg-slate-950/60 border border-slate-800 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h4 className="text-xs font-bold text-slate-200">Pexels Stock Foto &amp; Video B-Roll HD (Opsional)</h4>
            <p className="text-[11px] text-slate-500">Cari footage B-Roll &amp; foto beresolusi tinggi gratis langsung ke workspace ini.</p>
          </div>
          {stockConfigured && (
            <div className="flex items-center gap-2 text-[11px]">
              <span className="px-2 py-0.5 rounded bg-emerald-500/15 text-emerald-300 border border-emerald-500/30 font-semibold">
                Key Aktif ({stockKeyPreview})
              </span>
              <button type="button" onClick={handleClearStockKey} className="text-red-400 hover:underline cursor-pointer">
                Hapus Key
              </button>
            </div>
          )}
        </div>

        {!stockConfigured ? (
          <form onSubmit={handleSaveStockKey} className="flex flex-wrap items-center gap-2">
            <input
              type="password"
              value={pexelsKeyInput}
              onChange={(e) => setPexelsKeyInput(e.target.value)}
              placeholder="Tempel API Key Pexels gratis dari pexels.com/api..."
              className="flex-1 min-w-[220px] px-3 py-2 bg-slate-900 border border-slate-800 rounded-lg text-xs text-slate-200 focus:outline-none focus:border-indigo-500"
            />
            <button
              type="submit"
              disabled={savingKey || !pexelsKeyInput.trim()}
              className="px-4 py-2 bg-emerald-600 hover:bg-emerald-500 text-white rounded-lg text-xs font-bold cursor-pointer disabled:opacity-50"
            >
              {savingKey ? 'Menyimpan...' : 'Simpan Key Pexels'}
            </button>
          </form>
        ) : (
          <>
            <form onSubmit={handleSearchStock} className="flex flex-wrap items-center gap-2">
              <select
                value={stockType}
                onChange={(e) => setStockType(e.target.value)}
                className="px-3 py-2 bg-slate-900 border border-slate-800 rounded-lg text-xs text-slate-200"
              >
                <option value="video">Video B-Roll</option>
                <option value="photo">Foto HD</option>
              </select>
              <input
                type="text"
                value={stockQuery}
                onChange={(e) => setStockQuery(e.target.value)}
                placeholder="Kata kunci bahasa Inggris (misal: quantum physics, minimalist desk)..."
                className="flex-1 min-w-[200px] px-3 py-2 bg-slate-900 border border-slate-800 rounded-lg text-xs text-slate-200 focus:outline-none focus:border-indigo-500"
              />
              <button
                type="submit"
                disabled={searchingStock || !stockQuery.trim()}
                className="px-4 py-2 bg-indigo-600 hover:bg-indigo-500 text-white rounded-lg text-xs font-bold cursor-pointer disabled:opacity-50"
              >
                {searchingStock ? 'Mencari...' : 'Cari Stock'}
              </button>
            </form>

            {stockItems.length > 0 && (
              <div className="grid grid-cols-2 md:grid-cols-3 gap-3 pt-1">
                {stockItems.map((item) => (
                  <div key={item.id} className="p-2.5 rounded-xl bg-slate-900 border border-slate-800 space-y-2">
                    <img src={item.thumbnailUrl} alt={item.title} className="w-full h-28 object-cover rounded-lg" />
                    <div className="flex items-center justify-between gap-2 text-[11px]">
                      <span className="text-slate-300 truncate">{item.title}</span>
                      {item.duration && <span className="text-slate-500 shrink-0">{item.duration}s</span>}
                    </div>
                    <button
                      type="button"
                      disabled={importingId === item.id}
                      onClick={() => handleImportStock(item)}
                      className="w-full py-1.5 rounded-lg bg-emerald-600/20 hover:bg-emerald-600/35 border border-emerald-500/30 text-emerald-300 text-[11px] font-bold cursor-pointer"
                    >
                      {importingId === item.id ? 'Mengimpor...' : '+ Impor ke Workspace'}
                    </button>
                  </div>
                ))}
              </div>
            )}
          </>
        )}
      </div>

      {/* Filter Pills */}
      <div className="flex flex-wrap gap-2">
        {FILTER_TABS.map((t) => (
          <button
            key={t.key}
            type="button"
            onClick={() => setFilterType(t.key)}
            className={`px-3 py-1.5 rounded-xl text-[11px] font-bold border cursor-pointer ${
              filterType === t.key
                ? 'bg-indigo-600/20 border-indigo-500 text-indigo-300'
                : 'bg-slate-950/60 border-slate-800 text-slate-400 hover:text-slate-200'
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      {/* Asset Cards Grid */}
      {loading ? (
        <div className="py-10 text-center text-xs text-slate-500">Memuat aset workspace...</div>
      ) : filteredAssets.length === 0 ? (
        <div className="py-12 text-center text-xs text-slate-500 border border-dashed border-slate-800 rounded-xl">
          Belum ada aset di kategori ini. Klik <strong>+ Upload Aset Baru</strong> untuk mulai mengisi bahan konten Anda.
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {filteredAssets.map((asset) => (
            <div key={asset.id} className="p-4 rounded-xl bg-slate-950/60 border border-slate-800 flex gap-3 items-start">
              {asset.thumbnailUrl ? (
                <img
                  src={asset.thumbnailUrl}
                  alt={asset.originalName}
                  className="w-20 h-24 rounded-lg object-cover border border-slate-700 shrink-0"
                />
              ) : (
                <div className="w-20 h-24 rounded-lg bg-slate-900 border border-slate-800 flex items-center justify-center text-2xl shrink-0">
                  {asset.type === 'pdf' ? '📄' : asset.type === 'text' ? '📝' : asset.type === 'video' ? '🎬' : '🎵'}
                </div>
              )}

              <div className="min-w-0 flex-1 space-y-1.5">
                <div className="text-xs font-bold text-slate-100 truncate" title={asset.originalName}>
                  {asset.originalName}
                </div>
                <div className="flex flex-wrap items-center gap-1.5 text-[10px]">
                  <span className="px-2 py-0.5 rounded bg-indigo-500/15 text-indigo-300 border border-indigo-500/30 font-bold uppercase">
                    {asset.type}
                  </span>
                  <span className="text-slate-500">{formatBytes(asset.fileSize)}</span>
                  {asset.durationSec !== null && (
                    <span className="text-emerald-400 font-semibold">• {asset.durationSec} detik</span>
                  )}
                  {asset.pageCount > 0 && (
                    <span className="text-amber-300 font-semibold">• {asset.pageCount} halaman</span>
                  )}
                </div>

                {asset.textPreview && (
                  <p className="text-[11px] text-slate-400 line-clamp-2 bg-slate-900/80 p-2 rounded-lg border border-slate-800/80">
                    {asset.textPreview}
                  </p>
                )}

                <div className="flex items-center gap-3 pt-1">
                  {asset.fileUrl && (
                    <a
                      href={asset.fileUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="text-[11px] text-indigo-400 hover:underline font-semibold"
                    >
                      Buka File
                    </a>
                  )}
                  <button
                    type="button"
                    onClick={() => handleDeleteAsset(asset)}
                    className="text-[11px] text-red-400 hover:underline font-semibold cursor-pointer"
                  >
                    Hapus
                  </button>
                </div>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  )
}
