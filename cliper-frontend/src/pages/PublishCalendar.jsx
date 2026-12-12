import { useState, useEffect, useCallback } from 'react'
import { useSearchParams, Link } from 'react-router-dom'
import { useBrands } from '../context/BrandContext'
import {
  getPublishSchedules,
  updatePublishSchedule,
  deletePublishSchedule,
  runPublishScheduleNow,
  getAssistedPublishPack,
  sendScheduleToTelegram,
  getPublisherIntegrations,
  savePublisherIntegration,
  clearPublisherIntegrationKey,
  testPublisherIntegration,
} from '../services/api'

const STATUS_BADGES = {
  scheduled: { label: 'Terjadwal', cls: 'bg-sky-500/15 text-sky-300 border-sky-500/30' },
  processing: { label: 'Mengirim...', cls: 'bg-amber-500/15 text-amber-300 border-amber-500/30' },
  published: { label: 'Terkirim', cls: 'bg-emerald-500/15 text-emerald-300 border-emerald-500/30' },
  assisted_ready: { label: 'Siap Handoff HP', cls: 'bg-purple-500/15 text-purple-300 border-purple-500/30' },
  failed: { label: 'Gagal', cls: 'bg-red-500/15 text-red-300 border-red-500/30' },
  cancelled: { label: 'Dibatalkan', cls: 'bg-slate-800 text-slate-400 border-slate-700' },
}

const CHANNEL_TAGS = {
  direct_api: 'Direct OAuth',
  meta_api: 'Meta Graph API',
  aggregator: 'Unified Aggregator',
  webhook: 'Webhook Otomasi',
  assisted_pack: 'Assisted Handoff HP',
}

function formatLocalDateTime(dt) {
  if (!dt) return '-'
  const d = new Date(dt)
  if (Number.isNaN(d.getTime())) return String(dt)
  return d.toLocaleString('id-ID', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  })
}

function getDateGroupKey(dt) {
  const d = new Date(dt)
  if (Number.isNaN(d.getTime())) return 'Tanpa Tanggal'
  return d.toLocaleDateString('id-ID', { weekday: 'long', day: '2-digit', month: 'long', year: 'numeric' })
}

function IntegrationConfigCard({ integration, onSaved, onNotify }) {
  const [apiKey, setApiKey] = useState('')
  const [endpointUrl, setEndpointUrl] = useState(integration.endpointUrl || integration.defaultEndpoint || '')
  const [extraValues, setExtraValues] = useState(() => {
    const init = {}
    for (const f of integration.extraFields || []) {
      init[f.key] = integration.extraConfig?.[f.key] || ''
    }
    return init
  })
  const [isEnabled, setIsEnabled] = useState(integration.isEnabled ?? true)
  const [saving, setSaving] = useState(false)
  const [testing, setTesting] = useState(false)
  const [testResult, setTestResult] = useState(null)

  const handleSave = async (e) => {
    e.preventDefault()
    setSaving(true)
    setTestResult(null)
    try {
      await savePublisherIntegration(integration.provider, {
        ...(apiKey.trim() ? { apiKey: apiKey.trim() } : {}),
        ...(integration.supportsEndpoint ? { endpointUrl: endpointUrl.trim() } : {}),
        extraConfig: extraValues,
        isEnabled,
      })
      setApiKey('')
      await onSaved()
      onNotify('success', `Pengaturan ${integration.name} tersimpan`)
    } catch (err) {
      onNotify('error', err.response?.data?.error || 'Gagal menyimpan konfigurasi')
    } finally {
      setSaving(false)
    }
  }

  const handleClearKey = async () => {
    if (!window.confirm(`Hapus kredensial tersimpan untuk ${integration.name}?`)) return
    try {
      await clearPublisherIntegrationKey(integration.provider)
      await onSaved()
      onNotify('success', `Kredensial ${integration.name} dihapus`)
    } catch (err) {
      onNotify('error', err.response?.data?.error || 'Gagal menghapus kredensial')
    }
  }

  const handleTest = async () => {
    setTesting(true)
    setTestResult(null)
    try {
      const res = await testPublisherIntegration(integration.provider, {
        ...(apiKey.trim() ? { apiKey: apiKey.trim() } : {}),
        ...(integration.supportsEndpoint ? { endpointUrl: endpointUrl.trim() } : {}),
        extraConfig: extraValues,
      })
      setTestResult(res.data)
    } catch (err) {
      setTestResult({ valid: false, message: err.response?.data?.message || 'Gagal menguji koneksi' })
    } finally {
      setTesting(false)
    }
  }

  return (
    <form onSubmit={handleSave} className="rounded-2xl border border-slate-800/80 bg-slate-900/45 p-5 space-y-4">
      <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-2">
        <div className="space-y-1">
          <div className="flex items-center gap-2 flex-wrap">
            <h3 className="text-sm font-bold text-slate-100">{integration.name}</h3>
            <span className={`px-2 py-0.5 rounded text-[10px] font-bold border ${
              integration.configured
                ? 'bg-emerald-500/15 text-emerald-300 border-emerald-500/30'
                : 'bg-amber-500/15 text-amber-300 border-amber-500/30'
            }`}>
              {integration.configured
                ? `Siap (${integration.keyPreview || 'Aktif'})`
                : 'Belum Dikonfigurasi'}
            </span>
          </div>
          <p className="text-xs text-slate-400 leading-relaxed">{integration.tagline}</p>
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

      <div className="grid grid-cols-1 md:grid-cols-2 gap-3 pt-2 border-t border-slate-800/70">
        {integration.requiresApiKey && (
          <div className="space-y-1">
            <div className="flex items-center justify-between">
              <label className="text-[10px] font-bold uppercase text-slate-400">
                {integration.keyLabel} {integration.hasKey ? `(${integration.keyPreview})` : ''}
              </label>
              {integration.hasKey && (
                <button type="button" onClick={handleClearKey} className="text-[10px] text-red-400 hover:underline cursor-pointer">
                  Hapus Key
                </button>
              )}
            </div>
            <input
              type="password"
              value={apiKey}
              onChange={(e) => setApiKey(e.target.value)}
              placeholder={integration.hasKey ? 'Biarkan kosong jika tidak mengganti key' : 'Masukkan token / API key...'}
              className="w-full px-3 py-2 bg-slate-950 border border-slate-800 rounded-xl text-xs text-slate-200"
            />
          </div>
        )}

        {integration.supportsEndpoint && (
          <div className="space-y-1">
            <label className="block text-[10px] font-bold uppercase text-slate-400">
              {integration.endpointLabel}
            </label>
            <input
              type="url"
              value={endpointUrl}
              onChange={(e) => setEndpointUrl(e.target.value)}
              placeholder={integration.defaultEndpoint || 'https://...'}
              className="w-full px-3 py-2 bg-slate-950 border border-slate-800 rounded-xl text-xs text-slate-200"
            />
          </div>
        )}

        {(integration.extraFields || []).map((f) => (
          <div key={f.key} className="space-y-1">
            <label className="block text-[10px] font-bold uppercase text-slate-400">{f.label}</label>
            <input
              type="text"
              value={extraValues[f.key] || ''}
              onChange={(e) => setExtraValues((prev) => ({ ...prev, [f.key]: e.target.value }))}
              placeholder={f.placeholder}
              className="w-full px-3 py-2 bg-slate-950 border border-slate-800 rounded-xl text-xs text-slate-200"
            />
          </div>
        ))}
      </div>

      <div className="flex flex-wrap items-center gap-2 pt-1">
        <button
          type="submit"
          disabled={saving}
          className="px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-500 disabled:opacity-50 text-white text-xs font-bold cursor-pointer"
        >
          {saving ? 'Menyimpan...' : 'Simpan Pengaturan'}
        </button>
        <button
          type="button"
          disabled={testing}
          onClick={handleTest}
          className="px-4 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 border border-slate-700 text-slate-200 text-xs font-semibold cursor-pointer"
        >
          {testing ? 'Menguji...' : 'Test Koneksi'}
        </button>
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

export default function PublishCalendar() {
  const { brands, activeBrandId } = useBrands()
  const [searchParams, setSearchParams] = useSearchParams()
  const activeTab = searchParams.get('tab') === 'integrations' ? 'integrations' : 'calendar'

  const [schedules, setSchedules] = useState([])
  const [stats, setStats] = useState({ total: 0, scheduled: 0, published: 0, assistedReady: 0, failed: 0 })
  const [integrations, setIntegrations] = useState([])
  const [loading, setLoading] = useState(true)
  const [viewMode, setViewMode] = useState('list')

  const [brandFilter, setBrandFilter] = useState(activeBrandId || 'all')
  const [statusFilter, setStatusFilter] = useState('all')
  const [platformFilter, setPlatformFilter] = useState('all')
  const [busyId, setBusyId] = useState(null)
  const [feedback, setFeedback] = useState(null)

  const [activePack, setActivePack] = useState(null)
  const [telegramChatOverride, setTelegramChatOverride] = useState('')
  const [sendingTelegram, setSendingTelegram] = useState(false)
  const [copiedField, setCopiedField] = useState(null)

  const notify = useCallback((type, message) => {
    setFeedback({ type, message })
    setTimeout(() => setFeedback((prev) => (prev?.message === message ? null : prev)), 5000)
  }, [])

  const fetchAllData = useCallback(async (bFilter, sFilter, pFilter) => {
    try {
      const [schedRes, intRes] = await Promise.all([
        getPublishSchedules({
          brandId: bFilter || 'all',
          status: sFilter || 'all',
          platform: pFilter || 'all',
        }),
        getPublisherIntegrations(),
      ])
      setSchedules(schedRes.data.schedules || [])
      setStats(schedRes.data.stats || { total: 0, scheduled: 0, published: 0, assistedReady: 0, failed: 0 })
      setIntegrations(intRes.data.integrations || [])
    } catch (err) {
      notify('error', err.response?.data?.error || 'Gagal memuat kalender publish')
    } finally {
      setLoading(false)
    }
  }, [notify])

  useEffect(() => {
    let active = true
    Promise.all([
      getPublishSchedules({ brandId: brandFilter, status: statusFilter, platform: platformFilter }),
      getPublisherIntegrations(),
    ])
      .then(([schedRes, intRes]) => {
        if (!active) return
        setSchedules(schedRes.data.schedules || [])
        setStats(schedRes.data.stats || { total: 0, scheduled: 0, published: 0, assistedReady: 0, failed: 0 })
        setIntegrations(intRes.data.integrations || [])
      })
      .catch((err) => {
        if (active) notify('error', err.response?.data?.error || 'Gagal memuat kalender publish')
      })
      .finally(() => {
        if (active) setLoading(false)
      })
    return () => { active = false }
  }, [brandFilter, statusFilter, platformFilter, notify])

  const setTab = (tab) => {
    const next = new URLSearchParams(searchParams)
    if (tab === 'integrations') next.set('tab', 'integrations')
    else next.delete('tab')
    setSearchParams(next, { replace: true })
  }

  const handleRunNow = async (item) => {
    setBusyId(item.id)
    try {
      await runPublishScheduleNow(item.id)
      notify('success', `Jadwal ${item.platform} berhasil diproses!`)
      await fetchAllData(brandFilter, statusFilter, platformFilter)
    } catch (err) {
      notify('error', err.response?.data?.error || 'Gagal menjalankan jadwal')
      await fetchAllData(brandFilter, statusFilter, platformFilter)
    } finally {
      setBusyId(null)
    }
  }

  const handleCancel = async (item) => {
    setBusyId(item.id)
    try {
      await updatePublishSchedule(item.id, { status: 'cancelled' })
      notify('success', 'Jadwal dibatalkan')
      await fetchAllData(brandFilter, statusFilter, platformFilter)
    } catch (err) {
      notify('error', err.response?.data?.error || 'Gagal membatalkan jadwal')
    } finally {
      setBusyId(null)
    }
  }

  const handleDelete = async (item) => {
    if (!window.confirm(`Hapus antrean publish "${item.accountName || item.platform}"?`)) return
    setBusyId(item.id)
    try {
      await deletePublishSchedule(item.id)
      notify('success', 'Antrean jadwal dihapus')
      await fetchAllData(brandFilter, statusFilter, platformFilter)
    } catch (err) {
      notify('error', err.response?.data?.error || 'Gagal menghapus antrean')
    } finally {
      setBusyId(null)
    }
  }

  const handleOpenPack = async (item) => {
    try {
      const res = await getAssistedPublishPack(item.id)
      setActivePack(res.data.pack)
      setTelegramChatOverride('')
    } catch (err) {
      notify('error', err.response?.data?.error || 'Gagal membuka paket Assisted Publish')
    }
  }

  const handleSendTelegram = async () => {
    if (!activePack) return
    setSendingTelegram(true)
    try {
      const res = await sendScheduleToTelegram(activePack.scheduleId, telegramChatOverride.trim())
      notify('success', `Paket media + caption berhasil dikirim ke Telegram (Chat ID: ${res.data.chatId})!`)
    } catch (err) {
      notify('error', err.response?.data?.error || 'Gagal mengirim ke Telegram Bot')
    } finally {
      setSendingTelegram(false)
    }
  }

  const copyText = async (key, text) => {
    if (!text) return
    try {
      await navigator.clipboard.writeText(text)
      setCopiedField(key)
      setTimeout(() => setCopiedField((prev) => (prev === key ? null : prev)), 2000)
    } catch {
      notify('error', 'Gagal menyalin teks ke clipboard')
    }
  }

  const groupedSchedules = schedules.reduce((acc, item) => {
    const key = getDateGroupKey(item.scheduledAt)
    if (!acc[key]) acc[key] = []
    acc[key].push(item)
    return acc
  }, {})

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight bg-gradient-to-r from-indigo-400 via-sky-300 to-emerald-400 bg-clip-text text-transparent">
            Kalender &amp; Antrean Publish Omnichannel
          </h1>
          <p className="text-xs sm:text-sm text-slate-400 mt-1">
            Pantau jadwal staggered multi-akun, variasi anti-shadowban, pengiriman Telegram/Webhook, &amp; Paket Handoff HP Shopee/Tokopedia.
          </p>
        </div>

        <Link
          to="/studio"
          className="px-4 py-2 rounded-xl text-xs font-bold bg-indigo-600 hover:bg-indigo-500 text-white self-start shrink-0"
        >
          + Buat Konten di Studio
        </Link>
      </div>

      {/* Tabs */}
      <div className="flex bg-slate-900/50 p-1.5 rounded-2xl border border-slate-800 max-w-2xl">
        <button
          type="button"
          onClick={() => setTab('calendar')}
          className={`flex-1 py-2.5 px-4 rounded-xl text-xs font-bold transition-all cursor-pointer ${
            activeTab === 'calendar'
              ? 'bg-indigo-600 text-white shadow-lg shadow-indigo-600/20'
              : 'text-slate-400 hover:text-slate-200'
          }`}
        >
          📅 Kalender &amp; Antrean ({stats.total})
        </button>
        <button
          type="button"
          onClick={() => setTab('integrations')}
          className={`flex-1 py-2.5 px-4 rounded-xl text-xs font-bold transition-all cursor-pointer ${
            activeTab === 'integrations'
              ? 'bg-indigo-600 text-white shadow-lg shadow-indigo-600/20'
              : 'text-slate-400 hover:text-slate-200'
          }`}
        >
          🔌 Pengaturan Kanal Omnichannel ({integrations.filter((i) => i.configured).length}/{integrations.length})
        </button>
      </div>

      {feedback && (
        <div className={`p-3.5 rounded-xl border text-xs flex items-center justify-between ${
          feedback.type === 'success'
            ? 'bg-emerald-500/10 border-emerald-500/30 text-emerald-300'
            : 'bg-red-500/10 border-red-500/30 text-red-300'
        }`}>
          <span>{feedback.message}</span>
          <button type="button" onClick={() => setFeedback(null)} className="ml-3 cursor-pointer">✕</button>
        </div>
      )}

      {/* TAB 1: CALENDAR & QUEUE */}
      {activeTab === 'calendar' && (
        <div className="space-y-5">
          {/* Stats Strip */}
          <div className="grid grid-cols-2 sm:grid-cols-5 gap-3">
            {[
              { label: 'Total Antrean', val: stats.total, cls: 'text-slate-100' },
              { label: 'Terjadwal', val: stats.scheduled, cls: 'text-sky-300' },
              { label: 'Terkirim', val: stats.published, cls: 'text-emerald-300' },
              { label: 'Siap Handoff HP', val: stats.assistedReady, cls: 'text-purple-300' },
              { label: 'Gagal', val: stats.failed, cls: 'text-red-300' },
            ].map((s) => (
              <div key={s.label} className="p-3.5 rounded-xl bg-slate-900/45 border border-slate-800/80">
                <div className="text-[10px] font-bold uppercase text-slate-500">{s.label}</div>
                <div className={`text-xl font-extrabold mt-0.5 ${s.cls}`}>{s.val}</div>
              </div>
            ))}
          </div>

          {/* Filters */}
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap gap-2">
              <select
                value={brandFilter}
                onChange={(e) => setBrandFilter(e.target.value)}
                className="px-3 py-2 bg-slate-950 border border-slate-800 rounded-xl text-xs text-slate-200"
              >
                <option value="all">Semua Workspace</option>
                {brands.map((b) => (
                  <option key={b.id} value={b.id}>{b.name}</option>
                ))}
              </select>

              <select
                value={statusFilter}
                onChange={(e) => setStatusFilter(e.target.value)}
                className="px-3 py-2 bg-slate-950 border border-slate-800 rounded-xl text-xs text-slate-200"
              >
                <option value="all">Semua Status</option>
                <option value="scheduled">Terjadwal</option>
                <option value="published">Terkirim</option>
                <option value="assisted_ready">Siap Handoff HP</option>
                <option value="failed">Gagal</option>
                <option value="cancelled">Dibatalkan</option>
              </select>

              <select
                value={platformFilter}
                onChange={(e) => setPlatformFilter(e.target.value)}
                className="px-3 py-2 bg-slate-950 border border-slate-800 rounded-xl text-xs text-slate-200"
              >
                <option value="all">Semua Platform</option>
                {['youtube', 'tiktok', 'instagram', 'facebook', 'x', 'threads', 'linkedin', 'shopee', 'tokopedia', 'tiktok_shop'].map((p) => (
                  <option key={p} value={p}>{p.toUpperCase()}</option>
                ))}
              </select>
            </div>

            <div className="flex items-center gap-1.5 bg-slate-950 p-1 rounded-xl border border-slate-800">
              <button
                type="button"
                onClick={() => setViewMode('list')}
                className={`px-3 py-1 rounded-lg text-[11px] font-bold cursor-pointer ${
                  viewMode === 'list' ? 'bg-indigo-600 text-white' : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                Daftar Antrean
              </button>
              <button
                type="button"
                onClick={() => setViewMode('calendar')}
                className={`px-3 py-1 rounded-lg text-[11px] font-bold cursor-pointer ${
                  viewMode === 'calendar' ? 'bg-indigo-600 text-white' : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                Kalender Harian
              </button>
            </div>
          </div>

          {/* List / Calendar Render */}
          {loading ? (
            <div className="py-12 text-center text-xs text-slate-500">Memuat antrean kalender publish...</div>
          ) : schedules.length === 0 ? (
            <div className="py-16 text-center space-y-2 border border-dashed border-slate-800 rounded-2xl">
              <p className="text-sm font-medium text-slate-400">Belum ada jadwal publish omnichannel</p>
              <p className="text-xs text-slate-500">
                Buka hasil Video Studio / Clipper atau Post &amp; Carousel lalu klik <strong>Publish Omnichannel</strong> untuk menjadwalkan multi-akun!
              </p>
            </div>
          ) : (
            <div className="space-y-6">
              {(viewMode === 'calendar' ? Object.entries(groupedSchedules) : [['Semua Antrean', schedules]]).map(([groupTitle, list]) => (
                <div key={groupTitle} className="space-y-3">
                  {viewMode === 'calendar' && (
                    <h2 className="text-xs font-bold uppercase tracking-wider text-indigo-300 border-b border-slate-800 pb-1.5">
                      📅 {groupTitle} ({list.length})
                    </h2>
                  )}

                  {list.map((item) => {
                    const st = STATUS_BADGES[item.status] || STATUS_BADGES.scheduled
                    return (
                      <div
                        key={item.id}
                        className="p-4 rounded-2xl bg-slate-900/40 border border-slate-800/80 space-y-2.5"
                      >
                        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className={`px-2 py-0.5 rounded text-[10px] font-bold border ${st.cls}`}>
                              {st.label}
                            </span>
                            <span className="px-2 py-0.5 rounded text-[10px] font-bold uppercase bg-indigo-500/15 text-indigo-300 border border-indigo-500/30">
                              {item.platform}
                            </span>
                            <span className="px-2 py-0.5 rounded text-[10px] bg-slate-950 border border-slate-800 text-slate-400">
                              {CHANNEL_TAGS[item.publisherChannel] || item.publisherChannel}
                            </span>
                            {item.useHashVariation && (
                              <span className="px-2 py-0.5 rounded text-[10px] bg-emerald-500/10 text-emerald-300 border border-emerald-500/25">
                                Hash Unik
                              </span>
                            )}
                            <span className="text-xs font-bold text-slate-100">
                              {item.accountName || 'Tanpa Nama Akun'}
                            </span>
                            {item.brandName && (
                              <span className="text-[11px] text-slate-500">• {item.brandName}</span>
                            )}
                          </div>

                          <div className="text-[11px] font-mono text-slate-400 shrink-0">
                            ⏰ {formatLocalDateTime(item.scheduledAt)}
                          </div>
                        </div>

                        <div className="text-xs font-semibold text-slate-200">{item.title || item.contentLabel}</div>
                        {item.caption && (
                          <p className="text-xs text-slate-400 whitespace-pre-wrap line-clamp-3 bg-slate-950/60 p-2.5 rounded-xl border border-slate-800/80">
                            {item.caption}
                          </p>
                        )}

                        {item.errorLog && (
                          <div className="p-2.5 rounded-xl bg-red-500/10 border border-red-500/25 text-[11px] text-red-300">
                            ⚠️ Retry {item.retryCount}/{item.maxRetries}: {item.errorLog}
                          </div>
                        )}

                        <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                          <div className="flex items-center gap-3 text-[11px]">
                            {item.publishedUrl && (
                              <a
                                href={item.publishedUrl}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="text-emerald-400 hover:underline font-bold"
                              >
                                Buka Postingan Terkirim ↗
                              </a>
                            )}
                            {item.productLink && (
                              <span className="text-slate-500 truncate max-w-[260px]">🔗 {item.productLink}</span>
                            )}
                          </div>

                          <div className="flex flex-wrap items-center gap-1.5">
                            <button
                              type="button"
                              onClick={() => handleOpenPack(item)}
                              className="px-3 py-1.5 rounded-lg text-[11px] font-bold bg-purple-500/15 hover:bg-purple-500/25 border border-purple-500/30 text-purple-300 cursor-pointer"
                            >
                              📦 Paket Handoff HP
                            </button>
                            {item.status !== 'published' && item.status !== 'processing' && (
                              <button
                                type="button"
                                disabled={busyId === item.id}
                                onClick={() => handleRunNow(item)}
                                className="px-3 py-1.5 rounded-lg text-[11px] font-bold bg-indigo-600 hover:bg-indigo-500 disabled:opacity-50 text-white cursor-pointer"
                              >
                                {busyId === item.id ? 'Memproses...' : item.status === 'failed' ? '↻ Coba Lagi' : '⚡ Jalankan Sekarang'}
                              </button>
                            )}
                            {item.status === 'scheduled' && (
                              <button
                                type="button"
                                disabled={busyId === item.id}
                                onClick={() => handleCancel(item)}
                                className="px-2.5 py-1.5 rounded-lg text-[11px] bg-slate-800 hover:bg-slate-700 text-slate-300 cursor-pointer"
                              >
                                Batal
                              </button>
                            )}
                            <button
                              type="button"
                              disabled={busyId === item.id}
                              onClick={() => handleDelete(item)}
                              className="px-2.5 py-1.5 rounded-lg text-[11px] bg-red-500/10 hover:bg-red-500/20 text-red-400 cursor-pointer"
                            >
                              Hapus
                            </button>
                          </div>
                        </div>
                      </div>
                    )
                  })}
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* TAB 2: OMNICHANNEL INTEGRATIONS */}
      {activeTab === 'integrations' && (
        <div className="space-y-4">
          <div className="p-4 rounded-2xl bg-indigo-500/10 border border-indigo-500/25 text-xs text-slate-300 leading-relaxed">
            <strong>Konektivitas Multi-Platform Aman:</strong> Konfigurasikan Webhook (n8n/Make), Unified Social Aggregator (Ayrshare/Late), Meta Graph API (Instagram &amp; Facebook), serta Telegram Bot untuk handoff Shopee Video / Tokopedia langsung ke HP Anda. Untuk YouTube &amp; TikTok OAuth tetap di <Link to="/integrasi" className="text-indigo-400 underline font-semibold">Integrasi Akun</Link>.
          </div>

          <div className="space-y-4">
            {integrations.map((intg) => (
              <IntegrationConfigCard
                key={intg.provider}
                integration={intg}
                onSaved={() => fetchAllData(brandFilter, statusFilter, platformFilter)}
                onNotify={notify}
              />
            ))}
          </div>
        </div>
      )}

      {/* ASSISTED PUBLISH PACK DRAWER / MODAL */}
      {activePack && (
        <div
          className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-center justify-center p-4"
          onClick={() => setActivePack(null)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-2xl bg-slate-900 border border-purple-500/40 rounded-2xl overflow-hidden shadow-2xl max-h-[90vh] flex flex-col"
          >
            <div className="px-5 py-4 border-b border-slate-800 flex items-center justify-between">
              <div>
                <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-purple-500/20 text-purple-300 border border-purple-500/30">
                  ASSISTED PUBLISH PACK • {activePack.platformLabel.toUpperCase()}
                </span>
                <h3 className="text-base font-bold text-slate-100 mt-1">
                  {activePack.title || 'Paket Siap Upload Manual / Marketplace'}
                </h3>
              </div>
              <button type="button" onClick={() => setActivePack(null)} className="text-slate-400 hover:text-slate-100 cursor-pointer">✕</button>
            </div>

            <div className="p-5 overflow-y-auto space-y-4">
              {/* Checklist */}
              <div className="p-3.5 rounded-xl bg-slate-950/70 border border-slate-800 space-y-1.5">
                <div className="text-[10px] font-bold uppercase text-purple-300">Panduan Upload Aman</div>
                <ol className="list-decimal list-inside space-y-1 text-xs text-slate-300">
                  {(activePack.checklist || []).map((step, i) => (
                    <li key={i}>{step}</li>
                  ))}
                </ol>
              </div>

              {/* Download Links */}
              {activePack.downloadUrls?.length > 0 && (
                <div className="space-y-1.5">
                  <div className="text-[10px] font-bold uppercase text-slate-400">
                    Unduh Berkas Media {activePack.hasHashVariant ? '(Hash FFmpeg Unik)' : ''}
                  </div>
                  <div className="flex flex-wrap gap-2">
                    {activePack.downloadUrls.map((url, idx) => (
                      <a
                        key={idx}
                        href={url}
                        download
                        target="_blank"
                        rel="noopener noreferrer"
                        className="px-3.5 py-2 rounded-xl bg-indigo-600/20 hover:bg-indigo-600/35 border border-indigo-500/40 text-indigo-300 text-xs font-bold"
                      >
                        ⬇ {activePack.contentType === 'post' ? `Slide #${idx + 1}` : 'Unduh Video MP4'}
                      </a>
                    ))}
                  </div>
                </div>
              )}

              {/* Caption Copy */}
              <div className="space-y-1.5">
                <div className="flex items-center justify-between">
                  <span className="text-[10px] font-bold uppercase text-slate-400">Caption Unik Siap Tempel</span>
                  <button
                    type="button"
                    onClick={() => copyText('caption', activePack.caption)}
                    className="px-2.5 py-1 rounded-lg bg-slate-800 hover:bg-slate-700 text-xs font-bold text-emerald-300 cursor-pointer"
                  >
                    {copiedField === 'caption' ? '✓ Tersalin!' : '📋 Copy Caption'}
                  </button>
                </div>
                <div className="p-3 rounded-xl bg-slate-950 border border-slate-800 text-xs text-slate-200 whitespace-pre-wrap">
                  {activePack.caption || '-'}
                </div>
              </div>

              {activePack.productLink && (
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between">
                    <span className="text-[10px] font-bold uppercase text-slate-400">Link Produk / Affiliate</span>
                    <button
                      type="button"
                      onClick={() => copyText('link', activePack.productLink)}
                      className="px-2.5 py-1 rounded-lg bg-slate-800 hover:bg-slate-700 text-xs font-bold text-emerald-300 cursor-pointer"
                    >
                      {copiedField === 'link' ? '✓ Tersalin!' : '📋 Copy Link'}
                    </button>
                  </div>
                  <div className="p-2.5 rounded-xl bg-slate-950 border border-slate-800 text-xs text-sky-300 break-all">
                    {activePack.productLink}
                  </div>
                </div>
              )}

              {/* Telegram Push */}
              <div className="p-3.5 rounded-xl bg-sky-500/5 border border-sky-500/25 space-y-2">
                <div className="text-[10px] font-bold uppercase text-sky-300">Kirim Langsung ke Telegram HP</div>
                <div className="flex flex-wrap gap-2">
                  <input
                    type="text"
                    value={telegramChatOverride}
                    onChange={(e) => setTelegramChatOverride(e.target.value)}
                    placeholder="Chat ID (kosongkan jika pakai default)"
                    className="flex-1 min-w-[180px] px-3 py-2 bg-slate-950 border border-slate-800 rounded-xl text-xs text-slate-200"
                  />
                  <button
                    type="button"
                    disabled={sendingTelegram}
                    onClick={handleSendTelegram}
                    className="px-4 py-2 rounded-xl bg-sky-600 hover:bg-sky-500 disabled:opacity-50 text-white text-xs font-bold cursor-pointer"
                  >
                    {sendingTelegram ? 'Mengirim...' : '📲 Kirim ke Telegram'}
                  </button>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
