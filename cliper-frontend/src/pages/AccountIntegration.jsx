import { useState, useEffect, useCallback } from 'react'
import { Link } from 'react-router-dom'
import { useBrands } from '../context/BrandContext'
import { getAuthStatus, getCredentialsStatus, saveCredentials, initiateAuth, deleteBrandAccount } from '../services/api'

export default function AccountIntegration({ embedded = false }) {
  const { brands, activeBrandId, refreshBrands } = useBrands()
  const [selectedBrandOverride, setSelectedBrandOverride] = useState(null)
  const targetBrandId = selectedBrandOverride !== null ? selectedBrandOverride : (activeBrandId || '')
  const [accountLabel, setAccountLabel] = useState('')
  const [status, setStatus] = useState({ googleLinked: false, tiktokLinked: false, accounts: [] })
  const [credsStatus, setCredsStatus] = useState({ googleConfigured: false, tiktokConfigured: false })
  const [loading, setLoading] = useState(true)

  // Credential form state
  const [googleId, setGoogleId] = useState('')
  const [googleSecret, setGoogleSecret] = useState('')
  const [tiktokKey, setTiktokKey] = useState('')
  const [tiktokSecret, setTiktokSecret] = useState('')
  const [saving, setSaving] = useState(false)
  const [saveMsg, setSaveMsg] = useState(null)
  const [authError, setAuthError] = useState(null)

  const loadStatus = useCallback(async (brandIdToFetch) => {
    try {
      const [authRes, credsRes] = await Promise.all([
        getAuthStatus(undefined, brandIdToFetch || null),
        getCredentialsStatus(),
      ])
      setStatus(authRes.data)
      setCredsStatus(credsRes.data)
    } catch {
      // silent
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    let active = true
    Promise.all([
      getAuthStatus(undefined, targetBrandId || null),
      getCredentialsStatus(),
    ])
      .then(([authRes, credsRes]) => {
        if (!active) return
        setStatus(authRes.data)
        setCredsStatus(credsRes.data)
      })
      .catch(() => {})
      .finally(() => {
        if (active) setLoading(false)
      })
    return () => { active = false }
  }, [targetBrandId])

  const handleSaveGoogle = async () => {
    if (!googleId.trim() || !googleSecret.trim()) return
    setSaving(true)
    setSaveMsg(null)
    try {
      await saveCredentials('google', googleId.trim(), googleSecret.trim())
      setSaveMsg('google-ok')
      setCredsStatus((prev) => ({ ...prev, googleConfigured: true }))
    } catch {
      setSaveMsg('google-err')
    } finally {
      setSaving(false)
    }
  }

  const handleSaveTikTok = async () => {
    if (!tiktokKey.trim() || !tiktokSecret.trim()) return
    setSaving(true)
    setSaveMsg(null)
    try {
      await saveCredentials('tiktok', tiktokKey.trim(), tiktokSecret.trim())
      setSaveMsg('tiktok-ok')
      setCredsStatus((prev) => ({ ...prev, tiktokConfigured: true }))
    } catch {
      setSaveMsg('tiktok-err')
    } finally {
      setSaving(false)
    }
  }

  const handleAuth = async (platform) => {
    setAuthError(null)
    try {
      const result = await initiateAuth(platform, {
        brandId: targetBrandId || undefined,
        accountName: accountLabel.trim() || undefined,
      })
      if (result.error === 'KREDENSIAL_BELUM_DIKONFIGURASI') {
        setAuthError(platform === 'google'
          ? 'Isi Google Client ID & Client Secret terlebih dahulu'
          : 'Isi TikTok Client Key & Client Secret terlebih dahulu')
      }
    } catch {
      setAuthError(`Gagal memulai OAuth ${platform}`)
    }
  }

  const handleDisconnectAccount = async (acc) => {
    if (!window.confirm(`Putuskan koneksi akun "${acc.accountName}"?`)) return
    try {
      await deleteBrandAccount(acc.brandId, acc.id)
      await refreshBrands()
      await loadStatus(targetBrandId)
    } catch {
      setAuthError('Gagal menghapus akun terhubung')
    }
  }

  const ytAccounts = (status.accounts || []).filter((a) => a.platform === 'youtube')
  const ttAccounts = (status.accounts || []).filter((a) => a.platform === 'tiktok')

  return (
    <div className={embedded ? 'space-y-6' : 'max-w-4xl mx-auto space-y-8'}>
      {!embedded && (
        <div className="text-center space-y-2">
          <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight bg-gradient-to-r from-indigo-400 via-purple-300 to-pink-400 bg-clip-text text-transparent">
            Integrasi Akun &amp; OAuth2
          </h1>
          <p className="text-sm text-slate-400 max-w-lg mx-auto leading-relaxed">
            Konfigurasi kredensial OAuth global dan tautkan satu atau beberapa akun YouTube &amp; TikTok ke Workspace Anda.
          </p>
        </div>
      )}

      {/* AI Video Engines Shortcut Banner */}
      <div className="bg-purple-500/10 border border-purple-500/25 rounded-2xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h3 className="text-xs font-bold text-purple-300 uppercase tracking-wider">API Key Mesin AI Video Pihak Ketiga</h3>
          <p className="text-[11px] text-slate-400 mt-0.5">
            Konfigurasi API Key untuk <strong>MAGI-2</strong>, <strong>Seedance 2.5</strong>, <strong>Runway Turbo</strong>, <strong>Fal.ai</strong>, <strong>Replicate</strong>, <strong>HeyGen</strong>, <strong>Creatify</strong>, &amp; <strong>Cloud Render (Creatomate / Shotstack)</strong>.
          </p>
        </div>
        <Link
          to="/styles?tab=engines"
          className="px-4 py-2 rounded-xl text-xs font-bold bg-purple-600/25 hover:bg-purple-600/35 border border-purple-500/40 text-purple-200 shrink-0 text-center"
        >
          Kelola AI Video Engines →
        </Link>
      </div>

      {/* Omnichannel Publishers & Anti-Shadowban Shortcut Banner */}
      <div className="bg-emerald-500/10 border border-emerald-500/25 rounded-2xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h3 className="text-xs font-bold text-emerald-300 uppercase tracking-wider">Publisher Omnichannel, Webhook, Meta IG/FB &amp; Telegram Handoff</h3>
          <p className="text-[11px] text-slate-400 mt-0.5">
            Konfigurasi Webhook n8n/Make, Aggregator (Ayrshare/Late), Meta Graph API v21.0, Public HTTPS Host, dan Bot Telegram untuk Pack Shopee/Tokopedia/TikTok Shop.
          </p>
        </div>
        <Link
          to="/kalender?tab=integrations"
          className="px-4 py-2 rounded-xl text-xs font-bold bg-emerald-600/25 hover:bg-emerald-600/35 border border-emerald-500/40 text-emerald-200 shrink-0 text-center"
        >
          Konfigurasi Publisher →
        </Link>
      </div>

      {/* Workspace Target Selector */}
      <div className="bg-slate-900/40 border border-indigo-500/25 rounded-2xl p-5 space-y-3">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <div>
            <h3 className="text-xs font-bold text-indigo-300 uppercase tracking-wider">Target Workspace untuk Tautan Akun</h3>
            <p className="text-[11px] text-slate-400">Pilih workspace tujuan agar akun YouTube/TikTok tersimpan dalam kelompok brand/toko yang tepat.</p>
          </div>
          <Link to="/workspace" className="text-xs font-semibold text-indigo-400 hover:underline shrink-0">
            Kelola Workspace →
          </Link>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
          <select
            value={targetBrandId}
            onChange={(e) => setSelectedBrandOverride(e.target.value)}
            className="w-full px-3 py-2.5 bg-slate-950 border border-slate-800 rounded-xl text-xs text-slate-200 focus:outline-none focus:border-indigo-500"
          >
            <option value="">Mode Global / Legacy (Tanpa Workspace)</option>
            {brands.map((b) => (
              <option key={b.id} value={b.id}>
                {b.name} ({b.brandType === 'store' ? 'Toko' : b.brandType === 'hybrid' ? 'Hybrid' : 'Konten'})
              </option>
            ))}
          </select>
          <input
            type="text"
            value={accountLabel}
            onChange={(e) => setAccountLabel(e.target.value)}
            placeholder="Label akun baru (opsional, misal: Channel Utama)"
            className="w-full px-3 py-2.5 bg-slate-950 border border-slate-800 rounded-xl text-xs text-slate-200 placeholder:text-slate-600 focus:outline-none focus:border-indigo-500"
          />
        </div>
      </div>

      {authError && (
        <div className="max-w-2xl mx-auto p-4 bg-red-500/10 border border-red-500/30 rounded-xl text-sm text-red-400 text-center">
          {authError}
        </div>
      )}

      {/* ===== GOOGLE / YOUTUBE SECTION ===== */}
      <div className="bg-slate-900/30 border border-slate-800/80 rounded-2xl p-6 md:p-8 backdrop-blur-md shadow-xl relative overflow-hidden">
        <div className="absolute top-0 left-0 w-full h-[2px] bg-gradient-to-r from-transparent via-red-500/35 to-transparent" />

        <div className="flex items-center gap-3 mb-6">
          <div className="w-10 h-10 bg-red-500/10 rounded-xl flex items-center justify-center border border-red-500/20">
            <svg className="w-5 h-5 text-red-400" viewBox="0 0 24 24" fill="currentColor">
              <path d="M23.5 6.19a3.02 3.02 0 00-2.12-2.14C19.5 3.5 12 3.5 12 3.5s-7.5 0-9.38.55A3.02 3.02 0 00.5 6.19 31.6 31.6 0 000 12a31.6 31.6 0 00.5 5.81 3.02 3.02 0 002.12 2.14c1.88.55 9.38.55 9.38.55s7.5 0 9.38-.55a3.02 3.02 0 002.12-2.14A31.6 31.6 0 0024 12a31.6 31.6 0 00-.5-5.81zM9.55 15.57V8.43L15.82 12l-6.27 3.57z" />
            </svg>
          </div>
          <div>
            <h3 className="text-base font-bold text-slate-200">YouTube / Google</h3>
            <p className="text-xs text-slate-500">Unggah video langsung ke satu atau banyak channel YouTube</p>
          </div>
        </div>

        {/* Credential Inputs */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4 mb-5">
          <div className="space-y-1.5">
            <label className="block text-[10px] font-bold text-slate-400 uppercase tracking-wider">Google Client ID</label>
            <input
              type="text"
              value={googleId}
              onChange={(e) => setGoogleId(e.target.value)}
              placeholder="Masukkan Google Client ID"
              className="w-full px-3 py-2.5 bg-slate-950 border border-slate-800 rounded-lg text-xs text-slate-200 placeholder-slate-600 focus:outline-none focus:ring-1 focus:ring-red-500 focus:border-red-500"
            />
          </div>
          <div className="space-y-1.5">
            <label className="block text-[10px] font-bold text-slate-400 uppercase tracking-wider">Google Client Secret</label>
            <input
              type="password"
              value={googleSecret}
              onChange={(e) => setGoogleSecret(e.target.value)}
              placeholder="Masukkan Google Client Secret"
              className="w-full px-3 py-2.5 bg-slate-950 border border-slate-800 rounded-lg text-xs text-slate-200 placeholder-slate-600 focus:outline-none focus:ring-1 focus:ring-red-500 focus:border-red-500"
            />
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <button
            type="button"
            onClick={handleSaveGoogle}
            disabled={saving || !googleId.trim() || !googleSecret.trim()}
            className="px-5 py-2.5 bg-red-500/10 hover:bg-red-500/20 border border-red-500/30 disabled:border-slate-800 disabled:text-slate-600 rounded-xl text-xs font-bold text-red-400 transition-all cursor-pointer disabled:cursor-not-allowed"
          >
            {saveMsg === 'google-ok' ? 'Tersimpan' : 'Simpan Kredensial Google'}
          </button>

          <button
            type="button"
            onClick={() => handleAuth('google')}
            disabled={!credsStatus.googleConfigured}
            className={`inline-flex items-center gap-2 px-5 py-2.5 rounded-xl text-xs font-bold uppercase tracking-wider transition-all cursor-pointer disabled:cursor-not-allowed ${
              status.googleLinked
                ? 'bg-emerald-500/10 border border-emerald-500/30 text-emerald-400'
                : 'bg-red-500/10 border border-red-500/30 text-red-400 hover:bg-red-500/20 disabled:border-slate-800 disabled:text-slate-600'
            }`}
          >
            {targetBrandId ? '+ Tambah Channel YouTube' : (status.googleLinked ? 'Hubungkan Ulang' : 'Hubungkan YouTube')}
          </button>

          <div className="flex items-center gap-2">
            <div className={`w-2 h-2 rounded-full ${status.googleLinked ? 'bg-emerald-500' : 'bg-slate-600'}`} />
            <span className="text-[11px] text-slate-400">
              {loading ? 'Memeriksa...' : status.googleLinked ? `${ytAccounts.length || 1} akun YouTube terhubung` : 'Belum terhubung'}
            </span>
          </div>
        </div>

        {ytAccounts.length > 0 && (
          <div className="mt-4 pt-4 border-t border-slate-800 space-y-2">
            <div className="text-[10px] font-bold uppercase tracking-wider text-slate-500">Channel YouTube Terhubung</div>
            {ytAccounts.map((acc) => (
              <div key={acc.id} className="flex items-center justify-between px-3 py-2 rounded-lg bg-slate-950/60 border border-slate-800 text-xs">
                <div className="flex items-center gap-2 flex-wrap">
                  <span className="w-2 h-2 rounded-full bg-emerald-400" />
                  <span className="font-semibold text-slate-200">{acc.accountName}</span>
                  {acc.accountHandle && <span className="text-slate-500">{acc.accountHandle}</span>}
                  {acc.brandName && <span className="px-1.5 py-0.5 rounded bg-indigo-500/15 text-indigo-300 text-[10px]">{acc.brandName}</span>}
                </div>
                <button
                  type="button"
                  onClick={() => handleDisconnectAccount(acc)}
                  className="text-[11px] text-red-400 hover:underline cursor-pointer"
                >
                  Putuskan
                </button>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* ===== TIKTOK SECTION ===== */}
      <div className="bg-slate-900/30 border border-slate-800/80 rounded-2xl p-6 md:p-8 backdrop-blur-md shadow-xl relative overflow-hidden">
        <div className="absolute top-0 left-0 w-full h-[2px] bg-gradient-to-r from-transparent via-purple-500/35 to-transparent" />

        <div className="flex items-center gap-3 mb-6">
          <div className="w-10 h-10 bg-purple-500/10 rounded-xl flex items-center justify-center border border-purple-500/20">
            <svg className="w-5 h-5 text-purple-400" viewBox="0 0 24 24" fill="currentColor">
              <path d="M19.59 6.69a4.83 4.83 0 01-3.77-4.25V2h-3.45v13.67a2.89 2.89 0 01-2.88 2.9 2.89 2.89 0 01-2.88-2.89 2.89 2.89 0 012.88-2.89c.36 0 .69.06 1.01.18V8.24a6.36 6.36 0 00-1.01-.08 6.33 6.33 0 00-6.34 6.33 6.33 6.33 0 006.34 6.34 6.33 6.33 0 006.34-6.34V9.74c.67.43 1.43.73 2.24.84v-3.9c-.32-.02-.63-.07-.94-.17z" />
            </svg>
          </div>
          <div>
            <h3 className="text-base font-bold text-slate-200">TikTok</h3>
            <p className="text-xs text-slate-500">Unggah video langsung ke satu atau banyak akun TikTok</p>
          </div>
        </div>

        {/* Credential Inputs */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4 mb-5">
          <div className="space-y-1.5">
            <label className="block text-[10px] font-bold text-slate-400 uppercase tracking-wider">TikTok Client Key</label>
            <input
              type="text"
              value={tiktokKey}
              onChange={(e) => setTiktokKey(e.target.value)}
              placeholder="Masukkan TikTok Client Key"
              className="w-full px-3 py-2.5 bg-slate-950 border border-slate-800 rounded-lg text-xs text-slate-200 placeholder-slate-600 focus:outline-none focus:ring-1 focus:ring-purple-500 focus:border-purple-500"
            />
          </div>
          <div className="space-y-1.5">
            <label className="block text-[10px] font-bold text-slate-400 uppercase tracking-wider">TikTok Client Secret</label>
            <input
              type="password"
              value={tiktokSecret}
              onChange={(e) => setTiktokSecret(e.target.value)}
              placeholder="Masukkan TikTok Client Secret"
              className="w-full px-3 py-2.5 bg-slate-950 border border-slate-800 rounded-lg text-xs text-slate-200 placeholder-slate-600 focus:outline-none focus:ring-1 focus:ring-purple-500 focus:border-purple-500"
            />
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <button
            type="button"
            onClick={handleSaveTikTok}
            disabled={saving || !tiktokKey.trim() || !tiktokSecret.trim()}
            className="px-5 py-2.5 bg-purple-500/10 hover:bg-purple-500/20 border border-purple-500/30 disabled:border-slate-800 disabled:text-slate-600 rounded-xl text-xs font-bold text-purple-400 transition-all cursor-pointer disabled:cursor-not-allowed"
          >
            {saveMsg === 'tiktok-ok' ? 'Tersimpan' : 'Simpan Kredensial TikTok'}
          </button>

          <button
            type="button"
            onClick={() => handleAuth('tiktok')}
            disabled={!credsStatus.tiktokConfigured}
            className={`inline-flex items-center gap-2 px-5 py-2.5 rounded-xl text-xs font-bold uppercase tracking-wider transition-all cursor-pointer disabled:cursor-not-allowed ${
              status.tiktokLinked
                ? 'bg-emerald-500/10 border border-emerald-500/30 text-emerald-400'
                : 'bg-purple-500/10 border border-purple-500/30 text-purple-400 hover:bg-purple-500/20 disabled:border-slate-800 disabled:text-slate-600'
            }`}
          >
            {targetBrandId ? '+ Tambah Akun TikTok' : (status.tiktokLinked ? 'Hubungkan Ulang' : 'Hubungkan TikTok')}
          </button>

          <div className="flex items-center gap-2">
            <div className={`w-2 h-2 rounded-full ${status.tiktokLinked ? 'bg-emerald-500' : 'bg-slate-600'}`} />
            <span className="text-[11px] text-slate-400">
              {loading ? 'Memeriksa...' : status.tiktokLinked ? `${ttAccounts.length || 1} akun TikTok terhubung` : 'Belum terhubung'}
            </span>
          </div>
        </div>

        {ttAccounts.length > 0 && (
          <div className="mt-4 pt-4 border-t border-slate-800 space-y-2">
            <div className="text-[10px] font-bold uppercase tracking-wider text-slate-500">Akun TikTok Terhubung</div>
            {ttAccounts.map((acc) => (
              <div key={acc.id} className="flex items-center justify-between px-3 py-2 rounded-lg bg-slate-950/60 border border-slate-800 text-xs">
                <div className="flex items-center gap-2 flex-wrap">
                  <span className="w-2 h-2 rounded-full bg-emerald-400" />
                  <span className="font-semibold text-slate-200">{acc.accountName}</span>
                  {acc.accountHandle && <span className="text-slate-500">{acc.accountHandle}</span>}
                  {acc.brandName && <span className="px-1.5 py-0.5 rounded bg-indigo-500/15 text-indigo-300 text-[10px]">{acc.brandName}</span>}
                </div>
                <button
                  type="button"
                  onClick={() => handleDisconnectAccount(acc)}
                  className="text-[11px] text-red-400 hover:underline cursor-pointer"
                >
                  Putuskan
                </button>
              </div>
            ))}
          </div>
        )}
      </div>

      <div className="bg-slate-900/20 border border-slate-800/60 rounded-xl p-5">
        <h4 className="text-xs font-bold text-slate-400 uppercase tracking-wider mb-2">Catatan</h4>
        <ul className="space-y-1.5 text-xs text-slate-500 leading-relaxed">
          <li>• Kredensial OAuth (Client ID &amp; Secret) disimpan di database server secara aman.</li>
          <li>• Anda dapat menautkan lebih dari satu akun YouTube/TikTok ke tiap Workspace dengan memilih target Workspace di atas.</li>
          <li>• Untuk akun media sosial lain (IG, FB, X, Threads) atau toko marketplace (Shopee, Tokopedia), kelola melalui menu <Link to="/workspace" className="text-indigo-400 underline">Workspace</Link>.</li>
          <li>• Google Callback: <code className="text-indigo-400 bg-slate-950 px-1 py-0.5 rounded text-[10px]">http://localhost:3001/api/auth/google/callback</code></li>
          <li>• TikTok Callback: <code className="text-indigo-400 bg-slate-950 px-1 py-0.5 rounded text-[10px]">http://localhost:3001/api/auth/tiktok/callback</code></li>
        </ul>
      </div>
    </div>
  )
}
