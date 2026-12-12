import { useState, useEffect } from 'react'
import { useSearchParams, Link } from 'react-router-dom'
import AccountIntegration from './AccountIntegration'
import { useAuth } from '../context/AuthContext'
import {
  getOpenaiKey, setOpenaiKey, testOpenaiKey,
  getDeepseekKey, setDeepseekKey, testDeepseekKey,
  getGroqKey, setGroqKey, testGroqKey,
  getGoogleTtsKey, setGoogleTtsKey, testGoogleTtsKey,
  getCookiesInfo, uploadCookies,
  getVideoEngines,
  getPublisherIntegrations,
  getUsers, createUser, updateUser, resetUserPassword, deleteUser,
  changePassword,
} from '../services/api'

const VALID_TABS = ['keys', 'oauth', 'engines', 'publishers', 'account', 'users']

function ApiKeyCard({
  title,
  subtitle,
  badge,
  value,
  onChange,
  onSave,
  onClear,
  onTest,
  savedFlag,
  testing,
  testStatus,
  placeholder,
  isConfigured,
}) {
  const [showText, setShowText] = useState(false)

  return (
    <div className="rounded-2xl bg-slate-900/65 border border-slate-800 p-5 space-y-4">
      <div className="flex items-start justify-between gap-2">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <h3 className="text-sm font-extrabold text-slate-100">{title}</h3>
            {badge && (
              <span className="px-2 py-0.5 rounded-md text-[10px] font-bold bg-indigo-500/15 text-indigo-300 border border-indigo-500/30">
                {badge}
              </span>
            )}
          </div>
          <p className="text-xs text-slate-400 mt-1">{subtitle}</p>
        </div>

        <span
          className={`px-2 py-0.5 rounded-full text-[10px] font-bold border shrink-0 ${
            isConfigured
              ? 'bg-emerald-500/15 text-emerald-300 border-emerald-500/30'
              : 'bg-slate-800 text-slate-400 border-slate-700'
          }`}
        >
          {isConfigured ? 'Tersimpan' : 'Kosong'}
        </span>
      </div>

      <div className="relative">
        <input
          type={showText ? 'text' : 'password'}
          value={value}
          onChange={(e) => onChange(e.target.value)}
          placeholder={placeholder}
          className="w-full px-3.5 py-2.5 pr-16 bg-slate-950 border border-slate-800 rounded-xl text-xs text-slate-100 placeholder:text-slate-600 focus:outline-none focus:border-indigo-500"
        />
        <button
          type="button"
          onClick={() => setShowText((v) => !v)}
          className="absolute right-2.5 top-1/2 -translate-y-1/2 px-2 py-1 rounded text-[10px] font-semibold text-slate-400 hover:text-slate-200 cursor-pointer"
        >
          {showText ? 'Tutup' : 'Lihat'}
        </button>
      </div>

      <div className="flex flex-wrap items-center gap-2">
        <button
          type="button"
          onClick={onSave}
          disabled={!value.trim()}
          className="px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-500 disabled:opacity-45 text-white text-xs font-bold transition-all cursor-pointer"
        >
          {savedFlag ? '✓ Tersimpan' : 'Simpan Key'}
        </button>

        <button
          type="button"
          onClick={onTest}
          disabled={!value.trim() || testing}
          className="px-3.5 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 disabled:opacity-45 border border-slate-700 text-slate-200 text-xs font-semibold transition-colors cursor-pointer"
        >
          {testing ? 'Menguji...' : 'Test Koneksi'}
        </button>

        {isConfigured && (
          <button
            type="button"
            onClick={onClear}
            className="ml-auto px-3 py-2 rounded-xl text-[11px] font-semibold text-red-400 hover:bg-red-500/10 transition-colors cursor-pointer"
          >
            Hapus
          </button>
        )}
      </div>

      {testStatus && (
        <div
          className={`px-3 py-2 rounded-xl text-xs border ${
            testStatus === 'success'
              ? 'bg-emerald-500/10 border-emerald-500/30 text-emerald-300'
              : 'bg-red-500/10 border-red-500/30 text-red-300'
          }`}
        >
          {testStatus === 'success'
            ? 'Koneksi berhasil & API Key valid.'
            : testStatus === 'invalid'
              ? 'API Key tidak valid atau ditolak server.'
              : 'Gagal menghubungi endpoint provider.'}
        </div>
      )}
    </div>
  )
}

export default function SettingsCenter() {
  const [searchParams, setSearchParams] = useSearchParams()
  const { user } = useAuth()
  const rawTab = searchParams.get('tab') || 'keys'
  const activeTab = VALID_TABS.includes(rawTab) ? rawTab : 'keys'

  // Core AI Keys state
  const [dsVal, setDsVal] = useState(() => getDeepseekKey())
  const [dsSaved, setDsSaved] = useState(false)
  const [dsTesting, setDsTesting] = useState(false)
  const [dsStatus, setDsStatus] = useState(null)

  const [openaiVal, setOpenaiVal] = useState(() => getOpenaiKey())
  const [openaiSaved, setOpenaiSaved] = useState(false)
  const [openaiTesting, setOpenaiTesting] = useState(false)
  const [openaiStatus, setOpenaiStatus] = useState(null)

  const [groqVal, setGroqVal] = useState(() => getGroqKey())
  const [groqSaved, setGroqSaved] = useState(false)
  const [groqTesting, setGroqTesting] = useState(false)
  const [groqStatus, setGroqStatus] = useState(null)

  const [googleTtsVal, setGoogleTtsVal] = useState(() => getGoogleTtsKey())
  const [googleTtsSaved, setGoogleTtsSaved] = useState(false)
  const [googleTtsTesting, setGoogleTtsTesting] = useState(false)
  const [googleTtsStatus, setGoogleTtsStatus] = useState(null)

  // Cookies state
  const [cookiesExists, setCookiesExists] = useState(false)
  const [cookiesMsg, setCookiesMsg] = useState(null)
  const [cookiesSaving, setCookiesSaving] = useState(false)

  // Overview states for Engines & Publishers tabs
  const [engines, setEngines] = useState([])
  const [publishers, setPublishers] = useState([])
  const [overviewLoading, setOverviewLoading] = useState(false)

  useEffect(() => {
    let active = true
    getCookiesInfo()
      .then((res) => {
        if (active) setCookiesExists(Boolean(res.data?.exists))
      })
      .catch(() => {})
    return () => { active = false }
  }, [])

  useEffect(() => {
    if (activeTab !== 'engines' && activeTab !== 'publishers') return
    let active = true
    Promise.resolve()
      .then(() => {
        if (!active) return null
        setOverviewLoading(true)
        return Promise.allSettled([getVideoEngines(), getPublisherIntegrations()])
      })
      .then((results) => {
        if (!active || !results) return
        const [engRes, pubRes] = results
        if (engRes.status === 'fulfilled') setEngines(engRes.value.data?.engines || [])
        if (pubRes.status === 'fulfilled') setPublishers(pubRes.value.data?.integrations || [])
      })
      .finally(() => {
        if (active) setOverviewLoading(false)
      })
    return () => { active = false }
  }, [activeTab])

  const selectTab = (tab) => {
    if (tab === 'keys') setSearchParams({}, { replace: true })
    else setSearchParams({ tab }, { replace: true })
  }

  const notifyKeysChanged = () => {
    window.dispatchEvent(new Event('cliper-keys-updated'))
  }

  const makeHandlers = (getter, setter, tester, val, setVal, setSaved, setTesting, setStatus) => ({
    onSave: () => {
      setter(val.trim())
      setSaved(true)
      setStatus(null)
      notifyKeysChanged()
      setTimeout(() => setSaved(false), 2000)
    },
    onClear: () => {
      setter('')
      setVal('')
      setStatus(null)
      notifyKeysChanged()
    },
    onTest: async () => {
      setter(val.trim())
      notifyKeysChanged()
      setTesting(true)
      setStatus(null)
      try {
        const res = await tester()
        setStatus(res.data?.valid ? 'success' : 'invalid')
      } catch {
        setStatus('error')
      } finally {
        setTesting(false)
      }
    },
    isConfigured: Boolean(getter()),
  })

  const dsHandlers = makeHandlers(getDeepseekKey, setDeepseekKey, testDeepseekKey, dsVal, setDsVal, setDsSaved, setDsTesting, setDsStatus)
  const oaHandlers = makeHandlers(getOpenaiKey, setOpenaiKey, testOpenaiKey, openaiVal, setOpenaiVal, setOpenaiSaved, setOpenaiTesting, setOpenaiStatus)
  const grHandlers = makeHandlers(getGroqKey, setGroqKey, testGroqKey, groqVal, setGroqVal, setGroqSaved, setGroqTesting, setGroqStatus)
  const gtHandlers = makeHandlers(getGoogleTtsKey, setGoogleTtsKey, testGoogleTtsKey, googleTtsVal, setGoogleTtsVal, setGoogleTtsSaved, setGoogleTtsTesting, setGoogleTtsStatus)

  const handleCookiesUpload = async (e) => {
    const file = e.target.files?.[0]
    if (!file) return
    setCookiesSaving(true)
    setCookiesMsg(null)
    try {
      const content = await file.text()
      await uploadCookies(content)
      setCookiesExists(true)
      setCookiesMsg({ type: 'success', text: 'File cookies.txt berhasil disimpan ke server!' })
    } catch {
      setCookiesMsg({ type: 'error', text: 'Gagal menyimpan file cookies.txt.' })
    } finally {
      setCookiesSaving(false)
    }
  }

  return (
    <div className="space-y-6">
      {/* Header + Segmented Tabs */}
      <div className="rounded-3xl bg-slate-900/65 border border-slate-800 p-5 sm:p-6 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div>
          <h2 className="text-lg sm:text-xl font-extrabold text-slate-100">
            Pengaturan &amp; Integrasi Sistem
          </h2>
          <p className="text-xs text-slate-400 mt-1">
            Atur semua kunci AI, cookies YouTube, akun OAuth, serta lihat status mesin AI Video &amp; publisher omnichannel di satu tempat.
          </p>
        </div>

        <div className="flex flex-wrap gap-1.5 bg-slate-950/70 p-1.5 rounded-2xl border border-slate-800">
          {[
            { key: 'keys', label: 'API AI & Cookies' },
            { key: 'oauth', label: 'Akun OAuth' },
            { key: 'engines', label: 'Mesin AI Video' },
            { key: 'publishers', label: 'Kanal Publish' },
            { key: 'account', label: 'Akun Saya' },
            ...(user?.role === 'admin' ? [{ key: 'users', label: 'Pengguna' }] : []),
          ].map((tab) => (
            <button
              key={tab.key}
              type="button"
              onClick={() => selectTab(tab.key)}
              className={`px-3.5 py-2 rounded-xl text-xs font-bold transition-all cursor-pointer ${
                activeTab === tab.key
                  ? 'bg-indigo-600 text-white shadow-md shadow-indigo-600/20'
                  : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>
      </div>

      {/* TAB 1: API AI DASAR & COOKIES */}
      {activeTab === 'keys' && (
        <div className="space-y-6">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
            <ApiKeyCard
              title="DeepSeek API"
              badge="Wajib / Disarankan"
              subtitle="Otak AI untuk analisis momen viral, naskah Storyboard, Carousel, & variasi caption Anti-Shadowban."
              value={dsVal}
              onChange={setDsVal}
              savedFlag={dsSaved}
              testing={dsTesting}
              testStatus={dsStatus}
              placeholder="sk-..."
              {...dsHandlers}
            />

            <ApiKeyCard
              title="OpenAI API"
              subtitle="Transkripsi audio Whisper, AI Voice Over (TTS), serta ilustrasi DALL-E / latar scene."
              value={openaiVal}
              onChange={setOpenaiVal}
              savedFlag={openaiSaved}
              testing={openaiTesting}
              testStatus={openaiStatus}
              placeholder="sk-..."
              {...oaHandlers}
            />

            <ApiKeyCard
              title="Groq API"
              badge="Cepat & Hemat"
              subtitle="Transkripsi audio Whisper super cepat alternatif untuk Video Clipper."
              value={groqVal}
              onChange={setGroqVal}
              savedFlag={groqSaved}
              testing={groqTesting}
              testStatus={groqStatus}
              placeholder="gsk_..."
              {...grHandlers}
            />

            <ApiKeyCard
              title="Google Cloud TTS"
              subtitle="Voice Over narasi bahasa Indonesia natural menggunakan Google Cloud Text-to-Speech."
              value={googleTtsVal}
              onChange={setGoogleTtsVal}
              savedFlag={googleTtsSaved}
              testing={googleTtsTesting}
              testStatus={googleTtsStatus}
              placeholder="AIzaSy..."
              {...gtHandlers}
            />
          </div>

          {/* YouTube Cookies Card */}
          <div className="rounded-2xl bg-slate-900/65 border border-slate-800 p-6 flex flex-col lg:flex-row lg:items-center justify-between gap-6">
            <div className="space-y-2 max-w-2xl">
              <div className="flex items-center gap-2">
                <h3 className="text-sm font-extrabold text-slate-100">YouTube Cookies (`cookies.txt`)</h3>
                <span
                  className={`px-2 py-0.5 rounded-full text-[10px] font-bold border ${
                    cookiesExists
                      ? 'bg-emerald-500/15 text-emerald-300 border-emerald-500/30'
                      : 'bg-slate-800 text-slate-400 border-slate-700'
                  }`}
                >
                  {cookiesExists ? 'Tersimpan di Server' : 'Belum Ada'}
                </span>
              </div>
              <p className="text-xs text-slate-400 leading-relaxed">
                Membantu `yt-dlp` mengunduh video YouTube agar tidak terblokir bot-check:
                pasang ekstensi{' '}
                <a
                  href="https://chromewebstore.google.com/detail/get-cookiestxt/bgaddhkoddajcdgocldbbfleckgcbcid"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="text-indigo-400 underline font-semibold"
                >
                  Get cookies.txt
                </a>
                , login ke YouTube di browser, ekspor ke file `.txt`, lalu unggah di sini.
              </p>
              {cookiesMsg && (
                <div
                  className={`inline-block px-3 py-1.5 rounded-lg text-xs border ${
                    cookiesMsg.type === 'success'
                      ? 'bg-emerald-500/10 border-emerald-500/30 text-emerald-300'
                      : 'bg-red-500/10 border-red-500/30 text-red-300'
                  }`}
                >
                  {cookiesMsg.text}
                </div>
              )}
            </div>

            <label className="px-5 py-3 rounded-xl border border-dashed border-indigo-500/40 bg-indigo-500/10 hover:bg-indigo-500/15 text-xs font-bold text-indigo-300 cursor-pointer shrink-0 text-center transition-colors">
              {cookiesSaving ? 'Mengunggah...' : cookiesExists ? '↻ Ganti File cookies.txt' : '+ Upload cookies.txt'}
              <input type="file" accept=".txt" onChange={handleCookiesUpload} className="hidden" />
            </label>
          </div>
        </div>
      )}

      {/* TAB 2: OAUTH AKUN YOUTUBE & TIKTOK */}
      {activeTab === 'oauth' && (
        <AccountIntegration embedded />
      )}

      {/* TAB 3: MESIN AI VIDEO & CLOUD RENDER OVERVIEW */}
      {activeTab === 'engines' && (
        <div className="rounded-2xl bg-slate-900/65 border border-slate-800 p-6 space-y-5">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-slate-800 pb-4">
            <div>
              <h3 className="text-sm sm:text-base font-extrabold text-slate-100">
                Status Mesin AI Video &amp; Cloud Render (7 Provider)
              </h3>
              <p className="text-xs text-slate-400 mt-0.5">
                Semua API Key engine disimpan terenkripsi AES-256-GCM di MySQL backend.
              </p>
            </div>
            <Link
              to="/styles?tab=engines"
              className="px-4 py-2.5 rounded-xl bg-purple-600 hover:bg-purple-500 text-white text-xs font-bold shrink-0 text-center"
            >
              Kelola &amp; Test API Engine →
            </Link>
          </div>

          {overviewLoading ? (
            <div className="py-8 text-center text-xs text-slate-500">Memuat status engine...</div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
              {engines.map((eng) => {
                const isFreeLocal = eng.provider === 'local_ffmpeg'
                const ready = isFreeLocal || Boolean(eng.hasKey)
                return (
                  <div key={eng.provider} className="p-4 rounded-2xl bg-slate-950/60 border border-slate-800 space-y-2">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-extrabold text-slate-100">{eng.name}</span>
                      <span
                        className={`px-2 py-0.5 rounded-full text-[10px] font-bold border ${
                          ready
                            ? 'bg-emerald-500/15 text-emerald-300 border-emerald-500/30'
                            : 'bg-slate-800 text-slate-400 border-slate-700'
                        }`}
                      >
                        {isFreeLocal ? 'Built-in Gratis' : eng.hasKey ? `Aktif (${eng.keyPreview || '••••'})` : 'Belum Diatur'}
                      </span>
                    </div>
                    <p className="text-[11px] text-slate-400 line-clamp-2">{eng.tagline || eng.description}</p>
                  </div>
                )
              })}
            </div>
          )}
        </div>
      )}

      {/* TAB 4: KANAL PUBLISHER OMNICHANNEL */}
      {activeTab === 'publishers' && (
        <div className="rounded-2xl bg-slate-900/65 border border-slate-800 p-6 space-y-5">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-slate-800 pb-4">
            <div>
              <h3 className="text-sm sm:text-base font-extrabold text-slate-100">
                Status Kanal Publikasi Omnichannel &amp; Handoff HP
              </h3>
              <p className="text-xs text-slate-400 mt-0.5">
                Webhook n8n/Make, Aggregator (Ayrshare/Late/Blotato), Meta Graph v21.0 IG/FB, Telegram Bot, &amp; Public HTTPS URL.
              </p>
            </div>
            <Link
              to="/kalender?tab=integrations"
              className="px-4 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold shrink-0 text-center"
            >
              Atur Kanal Publisher →
            </Link>
          </div>

          {overviewLoading ? (
            <div className="py-8 text-center text-xs text-slate-500">Memuat status kanal...</div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
              {publishers.map((pub) => (
                <div key={pub.provider} className="p-4 rounded-2xl bg-slate-950/60 border border-slate-800 space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-extrabold text-slate-100">{pub.name}</span>
                    <span
                      className={`px-2 py-0.5 rounded-full text-[10px] font-bold border ${
                        pub.configured
                          ? 'bg-emerald-500/15 text-emerald-300 border-emerald-500/30'
                          : 'bg-slate-800 text-slate-400 border-slate-700'
                      }`}
                    >
                      {pub.configured ? 'Siap Pakai' : 'Belum Diatur'}
                    </span>
                  </div>
                  <p className="text-[11px] text-slate-400 line-clamp-2">{pub.tagline}</p>
                </div>
              ))}
            </div>
          )}

          <div className="rounded-2xl bg-indigo-500/10 border border-indigo-500/25 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <h4 className="text-xs font-extrabold text-indigo-300 uppercase tracking-wider">
                AI Voice Cloning (1 Saldo dengan Fal.ai Video)
              </h4>
              <p className="text-[11px] text-slate-400 mt-0.5">
                Jika Anda sudah mengisi API Key <strong>Fal.ai</strong>, fitur kloning suara (MiniMax Speech, Qwen3-TTS, F5-TTS) langsung aktif tanpa perlu akun tambahan.
              </p>
            </div>
            <Link
              to="/voices?tab=providers"
              className="px-4 py-2 rounded-xl bg-indigo-600/25 hover:bg-indigo-600/35 border border-indigo-500/40 text-indigo-200 text-xs font-bold shrink-0 text-center"
            >
              Kelola Sampel &amp; Provider Suara →
            </Link>
          </div>
        </div>
      )}

      {/* TAB 5: AKUN SAYA */}
      {activeTab === 'account' && <AccountPanel user={user} />}

      {/* TAB 6: MANAJEMEN PENGGUNA (ADMIN) */}
      {activeTab === 'users' && user?.role === 'admin' && <UsersPanel currentUserId={user?.id} />}
    </div>
  )
}

function AccountPanel({ user }) {
  const [current, setCurrent] = useState('')
  const [next, setNext] = useState('')
  const [confirm, setConfirm] = useState('')
  const [msg, setMsg] = useState(null)
  const [busy, setBusy] = useState(false)

  const submit = async (e) => {
    e.preventDefault()
    setMsg(null)
    if (next !== confirm) return setMsg({ type: 'error', text: 'Konfirmasi password tidak cocok' })
    if (next.length < 8) return setMsg({ type: 'error', text: 'Password baru minimal 8 karakter' })
    setBusy(true)
    try {
      await changePassword(current, next)
      setMsg({ type: 'success', text: 'Password berhasil diganti. Sesi lain telah dikeluarkan.' })
      setCurrent(''); setNext(''); setConfirm('')
    } catch (err) {
      setMsg({ type: 'error', text: err?.response?.data?.error || 'Gagal mengganti password' })
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="rounded-2xl bg-slate-900/65 border border-slate-800 p-6 space-y-5 max-w-xl">
      <div>
        <h3 className="text-sm font-extrabold text-slate-100">Akun Saya</h3>
        <p className="text-xs text-slate-400 mt-1">{user?.name} · {user?.email} · <span className="text-indigo-400 font-bold uppercase">{user?.role}</span></p>
      </div>

      <form onSubmit={submit} className="space-y-3">
        <h4 className="text-xs font-bold text-slate-300 uppercase tracking-wider">Ganti Password</h4>
        <input type="password" required value={current} onChange={(e) => setCurrent(e.target.value)} placeholder="Password saat ini" className="w-full px-3.5 py-2.5 bg-slate-950 border border-slate-800 rounded-xl text-xs text-slate-100 placeholder:text-slate-600 focus:outline-none focus:border-indigo-500" />
        <input type="password" required value={next} onChange={(e) => setNext(e.target.value)} placeholder="Password baru (min. 8 karakter)" className="w-full px-3.5 py-2.5 bg-slate-950 border border-slate-800 rounded-xl text-xs text-slate-100 placeholder:text-slate-600 focus:outline-none focus:border-indigo-500" />
        <input type="password" required value={confirm} onChange={(e) => setConfirm(e.target.value)} placeholder="Ulangi password baru" className="w-full px-3.5 py-2.5 bg-slate-950 border border-slate-800 rounded-xl text-xs text-slate-100 placeholder:text-slate-600 focus:outline-none focus:border-indigo-500" />
        {msg && (
          <div className={`px-3 py-2 rounded-xl text-xs border ${msg.type === 'success' ? 'bg-emerald-500/10 border-emerald-500/30 text-emerald-300' : 'bg-red-500/10 border-red-500/30 text-red-300'}`}>
            {msg.text}
          </div>
        )}
        <button type="submit" disabled={busy} className="px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-500 disabled:opacity-50 text-white text-xs font-bold cursor-pointer">
          {busy ? 'Menyimpan...' : 'Simpan Password'}
        </button>
      </form>
    </div>
  )
}

function UsersPanel({ currentUserId }) {
  const [users, setUsers] = useState([])
  const [loading, setLoading] = useState(true)
  const [msg, setMsg] = useState(null)
  const [form, setForm] = useState({ name: '', email: '', password: '', role: 'user' })
  const [busy, setBusy] = useState(false)

  const load = async () => {
    setLoading(true)
    try {
      const res = await getUsers()
      setUsers(res.data?.users || [])
    } catch (err) {
      setMsg({ type: 'error', text: err?.response?.data?.error || 'Gagal memuat daftar pengguna' })
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    let active = true
    getUsers()
      .then((res) => {
        if (active) setUsers(res.data?.users || [])
      })
      .catch((err) => {
        if (active) setMsg({ type: 'error', text: err?.response?.data?.error || 'Gagal memuat daftar pengguna' })
      })
      .finally(() => {
        if (active) setLoading(false)
      })
    return () => { active = false }
  }, [])

  const handleCreate = async (e) => {
    e.preventDefault()
    setMsg(null)
    setBusy(true)
    try {
      await createUser({ name: form.name.trim(), email: form.email.trim(), password: form.password, role: form.role })
      setForm({ name: '', email: '', password: '', role: 'user' })
      setMsg({ type: 'success', text: 'Pengguna baru berhasil dibuat' })
      await load()
    } catch (err) {
      setMsg({ type: 'error', text: err?.response?.data?.error || 'Gagal membuat pengguna' })
    } finally {
      setBusy(false)
    }
  }

  const toggleStatus = async (u) => {
    try {
      await updateUser(u.id, { status: u.status === 'active' ? 'disabled' : 'active' })
      await load()
    } catch (err) {
      setMsg({ type: 'error', text: err?.response?.data?.error || 'Gagal mengubah status' })
    }
  }

  const toggleRole = async (u) => {
    try {
      await updateUser(u.id, { role: u.role === 'admin' ? 'user' : 'admin' })
      await load()
    } catch (err) {
      setMsg({ type: 'error', text: err?.response?.data?.error || 'Gagal mengubah role' })
    }
  }

  const resetPassword = async (u) => {
    const pw = window.prompt(`Password baru untuk ${u.email} (min. 8 karakter):`)
    if (!pw) return
    try {
      await resetUserPassword(u.id, pw)
      setMsg({ type: 'success', text: `Password ${u.email} berhasil direset` })
    } catch (err) {
      setMsg({ type: 'error', text: err?.response?.data?.error || 'Gagal mereset password' })
    }
  }

  const removeUser = async (u) => {
    if (!window.confirm(`Hapus akun ${u.email}? Tindakan ini permanen.`)) return
    try {
      await deleteUser(u.id)
      setMsg({ type: 'success', text: `Akun ${u.email} dihapus` })
      await load()
    } catch (err) {
      setMsg({ type: 'error', text: err?.response?.data?.error || 'Gagal menghapus pengguna' })
    }
  }

  return (
    <div className="space-y-6">
      <div className="rounded-2xl bg-slate-900/65 border border-slate-800 p-6 space-y-4">
        <div>
          <h3 className="text-sm font-extrabold text-slate-100">Kelola Pengguna</h3>
          <p className="text-xs text-slate-400 mt-1">Tidak ada pendaftaran publik. Buat akun di sini; setiap pengguna memiliki data terpisah.</p>
        </div>

        {msg && (
          <div className={`px-3 py-2 rounded-xl text-xs border ${msg.type === 'success' ? 'bg-emerald-500/10 border-emerald-500/30 text-emerald-300' : 'bg-red-500/10 border-red-500/30 text-red-300'}`}>
            {msg.text}
          </div>
        )}

        <form onSubmit={handleCreate} className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-2.5 items-end">
          <input type="text" required value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} placeholder="Nama" className="w-full px-3 py-2.5 bg-slate-950 border border-slate-800 rounded-xl text-xs text-slate-100 placeholder:text-slate-600 focus:outline-none focus:border-indigo-500" />
          <input type="email" required value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} placeholder="Email" className="w-full px-3 py-2.5 bg-slate-950 border border-slate-800 rounded-xl text-xs text-slate-100 placeholder:text-slate-600 focus:outline-none focus:border-indigo-500" />
          <input type="password" required value={form.password} onChange={(e) => setForm({ ...form, password: e.target.value })} placeholder="Password (min. 8)" className="w-full px-3 py-2.5 bg-slate-950 border border-slate-800 rounded-xl text-xs text-slate-100 placeholder:text-slate-600 focus:outline-none focus:border-indigo-500" />
          <select value={form.role} onChange={(e) => setForm({ ...form, role: e.target.value })} className="w-full px-3 py-2.5 bg-slate-950 border border-slate-800 rounded-xl text-xs text-slate-200 focus:outline-none focus:border-indigo-500">
            <option value="user">User</option>
            <option value="admin">Admin</option>
          </select>
          <button type="submit" disabled={busy} className="px-4 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-500 disabled:opacity-50 text-white text-xs font-bold cursor-pointer">
            {busy ? 'Menyimpan...' : '+ Buat Pengguna'}
          </button>
        </form>
      </div>

      <div className="rounded-2xl bg-slate-900/65 border border-slate-800 overflow-hidden">
        {loading ? (
          <div className="py-8 text-center text-xs text-slate-500">Memuat pengguna...</div>
        ) : (
          <div className="divide-y divide-slate-800">
            {users.map((u) => (
              <div key={u.id} className="p-4 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-xs font-extrabold text-slate-100 truncate">{u.name}</span>
                    <span className={`px-1.5 py-0.5 rounded text-[10px] font-bold border ${u.role === 'admin' ? 'bg-indigo-500/15 text-indigo-300 border-indigo-500/30' : 'bg-slate-800 text-slate-400 border-slate-700'}`}>{u.role}</span>
                    <span className={`px-1.5 py-0.5 rounded text-[10px] font-bold border ${u.status === 'active' ? 'bg-emerald-500/15 text-emerald-300 border-emerald-500/30' : 'bg-red-500/15 text-red-300 border-red-500/30'}`}>{u.status}</span>
                    {u.id === currentUserId && <span className="text-[10px] text-slate-500 font-bold">(Anda)</span>}
                  </div>
                  <div className="text-[11px] text-slate-400 truncate mt-0.5">{u.email}</div>
                  <div className="text-[10px] text-slate-500 mt-0.5">{u.brandCount} workspace · {u.jobCount} job</div>
                </div>

                <div className="flex flex-wrap items-center gap-2 shrink-0">
                  <button type="button" onClick={() => toggleRole(u)} className="px-2.5 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 border border-slate-700 text-[10px] font-bold text-slate-200 cursor-pointer">
                    {u.role === 'admin' ? 'Jadikan User' : 'Jadikan Admin'}
                  </button>
                  <button type="button" onClick={() => resetPassword(u)} className="px-2.5 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 border border-slate-700 text-[10px] font-bold text-slate-200 cursor-pointer">
                    Reset Password
                  </button>
                  <button type="button" onClick={() => toggleStatus(u)} className="px-2.5 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 border border-slate-700 text-[10px] font-bold text-slate-200 cursor-pointer">
                    {u.status === 'active' ? 'Nonaktifkan' : 'Aktifkan'}
                  </button>
                  <button type="button" onClick={() => removeUser(u)} className="px-2.5 py-1.5 rounded-lg text-[10px] font-bold text-red-400 hover:bg-red-500/10 cursor-pointer">
                    Hapus
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  )
}
