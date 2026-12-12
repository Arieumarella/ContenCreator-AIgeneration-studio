import { useState, useEffect } from 'react'
import { Link } from 'react-router-dom'
import { useBrands } from '../../context/BrandContext'
import {
  getBrandDetail,
  previewPublishCampaign,
  createPublishCampaign,
} from '../../services/api'

const CHANNEL_LABELS = {
  direct_api: 'Direct OAuth API',
  meta_api: 'Meta Graph API',
  aggregator: 'Unified Aggregator API',
  webhook: 'Automation Webhook',
  assisted_pack: 'Assisted Handoff HP',
}

function toLocalDatetimeInputValue(dateObj) {
  const d = dateObj instanceof Date ? dateObj : new Date(dateObj || Date.now())
  if (Number.isNaN(d.getTime())) return ''
  const pad = (n) => String(n).padStart(2, '0')
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`
}

export default function OmnichannelPublishModal({
  isOpen,
  onClose,
  contentType = 'clip',
  clip = null,
  post = null,
  brandId = null,
  onScheduled,
}) {
  const { brands, activeBrandId } = useBrands()
  const effectiveBrandId = brandId || activeBrandId || ''

  const [selectedBrandFilter, setSelectedBrandFilter] = useState(effectiveBrandId)
  const [accounts, setAccounts] = useState([])
  const [selectedAccountIds, setSelectedAccountIds] = useState([])
  const [loadingAccounts, setLoadingAccounts] = useState(false)

  const [startAt, setStartAt] = useState(() => toLocalDatetimeInputValue(new Date()))
  const [staggerMinutes, setStaggerMinutes] = useState(120)
  const [useJitter, setUseJitter] = useState(true)
  const [useHashVariation, setUseHashVariation] = useState(true)
  const [productLink, setProductLink] = useState('')
  const [privacyStatus, setPrivacyStatus] = useState('public')

  const [previewItems, setPreviewItems] = useState([])
  const [previewing, setPreviewing] = useState(false)
  const [saving, setSaving] = useState(false)
  const [errorMsg, setErrorMsg] = useState(null)
  const [savedSuccess, setSavedSuccess] = useState(false)

  const queryBrandId = selectedBrandFilter || (brands[0]?.id || '')

  useEffect(() => {
    if (!isOpen || !queryBrandId) return
    let active = true
    Promise.resolve()
      .then(() => {
        if (!active) return null
        setLoadingAccounts(true)
        setErrorMsg(null)
        return getBrandDetail(queryBrandId)
      })
      .then((res) => {
        if (!active || !res) return
        const accs = res.data.accounts || []
        setAccounts(accs)
        setSelectedAccountIds(accs.map((a) => a.id))
        setPreviewItems([])
        setSavedSuccess(false)
      })
      .catch(() => {
        if (active) setAccounts([])
      })
      .finally(() => {
        if (active) setLoadingAccounts(false)
      })
    return () => { active = false }
  }, [isOpen, queryBrandId])

  if (!isOpen) return null

  const toggleAccount = (id) => {
    setSelectedAccountIds((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]
    )
    setPreviewItems([])
  }

  const handleGeneratePreview = async () => {
    if (selectedAccountIds.length === 0) {
      setErrorMsg('Pilih minimal 1 akun target terlebih dahulu')
      return
    }
    setPreviewing(true)
    setErrorMsg(null)
    try {
      const payload = {
        brandId: queryBrandId || null,
        contentType,
        clipId: contentType === 'clip' ? (clip?.clipId || clip?.id) : null,
        postId: contentType === 'post' ? post?.id : null,
        accountIds: selectedAccountIds,
        startAt: new Date(startAt).toISOString(),
        staggerMinutes: Number(staggerMinutes) || 0,
        useJitter,
        useHashVariation: contentType === 'clip' ? useHashVariation : false,
        productLink: productLink.trim(),
        privacyStatus,
      }
      const res = await previewPublishCampaign(payload)
      setPreviewItems(res.data.items || [])
      if (res.data.productLink && !productLink) {
        setProductLink(res.data.productLink)
      }
    } catch (err) {
      setErrorMsg(err.response?.data?.error || 'Gagal menyusun preview anti-shadowban')
    } finally {
      setPreviewing(false)
    }
  }

  const updatePreviewField = (idx, field, val) => {
    setPreviewItems((prev) => prev.map((it, i) => (i === idx ? { ...it, [field]: val } : it)))
  }

  const handleSaveCampaign = async () => {
    if (previewItems.length === 0) return
    setSaving(true)
    setErrorMsg(null)
    try {
      const res = await createPublishCampaign({
        brandId: queryBrandId || null,
        contentType,
        clipId: contentType === 'clip' ? (clip?.clipId || clip?.id) : null,
        postId: contentType === 'post' ? post?.id : null,
        items: previewItems,
      })
      setSavedSuccess(true)
      if (onScheduled) onScheduled(res.data.schedules || [])
    } catch (err) {
      setErrorMsg(err.response?.data?.error || 'Gagal menjadwalkan campaign publish')
    } finally {
      setSaving(false)
    }
  }

  const contentTitle = contentType === 'clip'
    ? (clip?.headline || clip?.youtubeTitle || 'Klip Video')
    : (post?.title || 'Post / Carousel')

  return (
    <div
      className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-center justify-center p-4"
      onClick={onClose}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-4xl bg-slate-900 border border-slate-700 rounded-2xl overflow-hidden shadow-2xl max-h-[92vh] flex flex-col"
      >
        {/* Header */}
        <div className="px-5 py-4 border-b border-slate-800 flex items-center justify-between gap-3">
          <div>
            <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-indigo-500/20 text-indigo-300 border border-indigo-500/30">
              OMNICHANNEL ANTI-SHADOWBAN PUBLISHER
            </span>
            <h3 className="text-base font-bold text-slate-100 mt-1 truncate max-w-2xl">
              Jadwalkan &amp; Sebar Konten: {contentTitle}
            </h3>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="text-slate-400 hover:text-slate-100 text-sm cursor-pointer px-2 py-1"
          >
            ✕
          </button>
        </div>

        {/* Body */}
        <div className="p-5 overflow-y-auto space-y-5 flex-1">
          {errorMsg && (
            <div className="p-3 rounded-xl bg-red-500/10 border border-red-500/30 text-xs text-red-300">
              {errorMsg}
            </div>
          )}

          {savedSuccess ? (
            <div className="p-6 rounded-2xl bg-emerald-500/10 border border-emerald-500/30 text-center space-y-3">
              <div className="text-2xl">✅</div>
              <h4 className="text-sm font-bold text-emerald-300">
                {previewItems.length} Jadwal Publish Omnichannel Berhasil Dibuat!
              </h4>
              <p className="text-xs text-slate-300 max-w-lg mx-auto">
                Auto-Scheduler memproses antrean otomatis setiap menit sesuai jeda staggered. Untuk Shopee/Tokopedia atau manual, Anda dapat membuka Paket Handoff HP atau mengirim ke Telegram lewat Kalender.
              </p>
              <div className="flex flex-wrap items-center justify-center gap-3 pt-2">
                <Link
                  to="/kalender"
                  onClick={onClose}
                  className="px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold"
                >
                  Buka Kalender &amp; Antrean Publish →
                </Link>
                <button
                  type="button"
                  onClick={onClose}
                  className="px-4 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-semibold cursor-pointer"
                >
                  Tutup
                </button>
              </div>
            </div>
          ) : (
            <>
              {/* Workspace & Target Accounts */}
              <div className="grid grid-cols-1 md:grid-cols-12 gap-4">
                <div className="md:col-span-4 space-y-2">
                  <label className="block text-[10px] font-bold uppercase text-slate-400">
                    Workspace Kelompok Akun
                  </label>
                  <select
                    value={queryBrandId}
                    onChange={(e) => setSelectedBrandFilter(e.target.value)}
                    className="w-full px-3 py-2 bg-slate-950 border border-slate-800 rounded-xl text-xs text-slate-200 focus:outline-none focus:border-indigo-500"
                  >
                    {brands.length === 0 && <option value="">Belum ada workspace</option>}
                    {brands.map((b) => (
                      <option key={b.id} value={b.id}>
                        {b.name} ({b.brandType})
                      </option>
                    ))}
                  </select>
                  <Link
                    to={queryBrandId ? `/workspace?brandId=${queryBrandId}` : '/workspace'}
                    onClick={onClose}
                    className="inline-block text-[11px] text-indigo-400 hover:underline"
                  >
                    + Tambah / Kelola Akun Workspace →
                  </Link>
                </div>

                <div className="md:col-span-8 space-y-2">
                  <div className="flex items-center justify-between">
                    <label className="block text-[10px] font-bold uppercase text-slate-400">
                      Pilih Akun Target ({selectedAccountIds.length}/{accounts.length})
                    </label>
                    {accounts.length > 0 && (
                      <button
                        type="button"
                        onClick={() => {
                          setSelectedAccountIds(
                            selectedAccountIds.length === accounts.length ? [] : accounts.map((a) => a.id)
                          )
                          setPreviewItems([])
                        }}
                        className="text-[11px] text-indigo-400 hover:underline cursor-pointer"
                      >
                        {selectedAccountIds.length === accounts.length ? 'Lepas Semua' : 'Pilih Semua'}
                      </button>
                    )}
                  </div>

                  {loadingAccounts ? (
                    <div className="text-xs text-slate-500 py-3">Memuat daftar akun...</div>
                  ) : accounts.length === 0 ? (
                    <div className="p-3 rounded-xl bg-slate-950/60 border border-slate-800 text-xs text-slate-400">
                      Workspace ini belum memiliki akun media sosial / toko terdaftar.{' '}
                      <Link to="/workspace" onClick={onClose} className="text-indigo-400 underline">
                        Tambahkan akun dulu →
                      </Link>
                    </div>
                  ) : (
                    <div className="flex flex-wrap gap-2">
                      {accounts.map((acc) => {
                        const checked = selectedAccountIds.includes(acc.id)
                        return (
                          <button
                            key={acc.id}
                            type="button"
                            onClick={() => toggleAccount(acc.id)}
                            className={`px-3 py-2 rounded-xl border text-left transition-all cursor-pointer ${
                              checked
                                ? 'bg-indigo-600/20 border-indigo-400 text-indigo-200'
                                : 'bg-slate-950 border-slate-800 text-slate-400 hover:border-slate-700'
                            }`}
                          >
                            <div className="flex items-center gap-1.5 text-xs font-bold">
                              <span>{checked ? '☑' : '☐'}</span>
                              <span className="uppercase text-[10px] text-indigo-300">{acc.platform}</span>
                              <span className="truncate max-w-[140px]">{acc.accountName}</span>
                            </div>
                            {acc.accountHandle && (
                              <div className="text-[10px] text-slate-500 pl-4">{acc.accountHandle}</div>
                            )}
                          </button>
                        )
                      })}
                    </div>
                  )}
                </div>
              </div>

              {/* Anti-Shadowban Controls */}
              <div className="p-4 rounded-xl bg-slate-950/60 border border-slate-800 space-y-3">
                <div className="text-[10px] font-bold uppercase tracking-wider text-emerald-300">
                  Pengaturan Anti-Shadowban &amp; Jadwal Staggered
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-4 gap-3">
                  <div className="space-y-1">
                    <label className="block text-[10px] font-bold uppercase text-slate-500">Mulai Tayang</label>
                    <input
                      type="datetime-local"
                      value={startAt}
                      onChange={(e) => setStartAt(e.target.value)}
                      className="w-full px-2.5 py-1.5 bg-slate-900 border border-slate-800 rounded-lg text-xs text-slate-200"
                    />
                  </div>
                  <div className="space-y-1">
                    <label className="block text-[10px] font-bold uppercase text-slate-500">Jeda Antar Akun</label>
                    <select
                      value={staggerMinutes}
                      onChange={(e) => setStaggerMinutes(Number(e.target.value))}
                      className="w-full px-2.5 py-1.5 bg-slate-900 border border-slate-800 rounded-lg text-xs text-slate-200"
                    >
                      <option value={0}>Langsung Bersamaan (0 mnt)</option>
                      <option value={60}>Setiap 1 Jam (60 mnt)</option>
                      <option value={120}>Setiap 2 Jam — Aman (120 mnt)</option>
                      <option value={240}>Setiap 4 Jam (240 mnt)</option>
                      <option value={360}>Setiap 6 Jam (360 mnt)</option>
                    </select>
                  </div>
                  <div className="space-y-1">
                    <label className="block text-[10px] font-bold uppercase text-slate-500">Privasi Video</label>
                    <select
                      value={privacyStatus}
                      onChange={(e) => setPrivacyStatus(e.target.value)}
                      className="w-full px-2.5 py-1.5 bg-slate-900 border border-slate-800 rounded-lg text-xs text-slate-200"
                    >
                      <option value="public">Publik</option>
                      <option value="unlisted">Tidak Terdaftar</option>
                      <option value="private">Privat</option>
                    </select>
                  </div>
                  <div className="space-y-1">
                    <label className="block text-[10px] font-bold uppercase text-slate-500">Link Affiliate / Produk</label>
                    <input
                      type="url"
                      value={productLink}
                      onChange={(e) => setProductLink(e.target.value)}
                      placeholder="https://s.shopee.co.id/..."
                      className="w-full px-2.5 py-1.5 bg-slate-900 border border-slate-800 rounded-lg text-xs text-slate-200"
                    />
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-5 pt-1 text-xs text-slate-300">
                  <label className="flex items-center gap-2 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={useJitter}
                      onChange={(e) => setUseJitter(e.target.checked)}
                      className="rounded border-slate-700 bg-slate-900 text-indigo-500"
                    />
                    <span>Acak menit acak organik (+0–15 mnt)</span>
                  </label>
                  {contentType === 'clip' && (
                    <label className="flex items-center gap-2 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={useHashVariation}
                        onChange={(e) => setUseHashVariation(e.target.checked)}
                        className="rounded border-slate-700 bg-slate-900 text-indigo-500"
                      />
                      <span>Buat Hash Video Unik per Akun (Anti-Duplikat FFmpeg)</span>
                    </label>
                  )}
                </div>
              </div>

              <div className="flex justify-end">
                <button
                  type="button"
                  disabled={previewing || selectedAccountIds.length === 0}
                  onClick={handleGeneratePreview}
                  className="px-4 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-500 disabled:opacity-50 text-white text-xs font-bold cursor-pointer"
                >
                  {previewing ? 'Menyusun Variasi Anti-Shadowban...' : '✨ Preview Variasi Unik & Jadwal Staggered'}
                </button>
              </div>

              {/* Editable Preview Cards */}
              {previewItems.length > 0 && (
                <div className="space-y-3 pt-2 border-t border-slate-800">
                  <h4 className="text-xs font-bold uppercase tracking-wider text-slate-300">
                    Review Variasi Caption Unik &amp; Jalur Publish ({previewItems.length} Akun)
                  </h4>

                  {previewItems.map((it, idx) => (
                    <div key={it.brandAccountId} className="p-3.5 rounded-xl bg-slate-950/70 border border-slate-800 space-y-2.5">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex items-center gap-2">
                          <span className="px-2 py-0.5 rounded text-[10px] font-bold uppercase bg-indigo-500/20 text-indigo-300 border border-indigo-500/30">
                            {it.platform}
                          </span>
                          <span className="text-xs font-bold text-slate-100">{it.accountName}</span>
                          {it.accountHandle && <span className="text-[11px] text-slate-500">{it.accountHandle}</span>}
                        </div>

                        <div className="flex items-center gap-2">
                          <select
                            value={it.publisherChannel}
                            onChange={(e) => updatePreviewField(idx, 'publisherChannel', e.target.value)}
                            className="px-2 py-1 rounded-lg bg-slate-900 border border-slate-700 text-[11px] text-slate-200"
                          >
                            {Object.entries(CHANNEL_LABELS).map(([k, lbl]) => (
                              <option key={k} value={k}>{lbl}</option>
                            ))}
                          </select>
                          <input
                            type="datetime-local"
                            value={toLocalDatetimeInputValue(it.scheduledAt)}
                            onChange={(e) => updatePreviewField(idx, 'scheduledAt', new Date(e.target.value).toISOString())}
                            className="px-2 py-1 rounded-lg bg-slate-900 border border-slate-700 text-[11px] text-slate-200"
                          />
                        </div>
                      </div>

                      <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
                        <div className="space-y-1">
                          <label className="block text-[10px] font-bold uppercase text-slate-500">Judul Unik</label>
                          <input
                            type="text"
                            value={it.title || ''}
                            onChange={(e) => updatePreviewField(idx, 'title', e.target.value)}
                            className="w-full px-2.5 py-1.5 bg-slate-900 border border-slate-800 rounded-lg text-xs text-slate-200"
                          />
                        </div>
                        <div className="space-y-1">
                          <label className="block text-[10px] font-bold uppercase text-slate-500">Caption / Deskripsi Unik</label>
                          <textarea
                            rows={2}
                            value={it.caption || ''}
                            onChange={(e) => updatePreviewField(idx, 'caption', e.target.value)}
                            className="w-full px-2.5 py-1.5 bg-slate-900 border border-slate-800 rounded-lg text-xs text-slate-200 resize-y"
                          />
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </>
          )}
        </div>

        {/* Footer */}
        {!savedSuccess && previewItems.length > 0 && (
          <div className="px-5 py-3.5 border-t border-slate-800 flex items-center justify-between bg-slate-950/60">
            <span className="text-[11px] text-slate-400">
              {previewItems.length} target siap masuk ke antrean auto-scheduler.
            </span>
            <button
              type="button"
              disabled={saving}
              onClick={handleSaveCampaign}
              className="px-5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 disabled:opacity-50 text-white text-xs font-bold cursor-pointer"
            >
              {saving ? 'Menyimpan Antrean...' : '📅 Simpan ke Kalender & Antrean'}
            </button>
          </div>
        )}
      </div>
    </div>
  )
}
