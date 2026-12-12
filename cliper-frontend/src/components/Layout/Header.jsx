import { useState, useEffect, useRef } from 'react'
import { Link, useLocation } from 'react-router-dom'
import { useBrands } from '../../context/BrandContext'
import {
  getOpenaiKey, setOpenaiKey, testOpenaiKey,
  getDeepseekKey, setDeepseekKey, testDeepseekKey,
  getGroqKey, setGroqKey, testGroqKey,
  getGoogleTtsKey, setGoogleTtsKey, testGoogleTtsKey,
  getCookiesInfo, uploadCookies,
} from '../../services/api'

function KeyInput({ label, value, onChange, onSave, saved, onTest, testing, testStatus, placeholder }) {
  return (
    <div>
      <p className="text-xs text-slate-400 mb-2">{label}</p>
      <input
        type="password"
        value={value}
        onChange={(e) => { onChange(e.target.value); }}
        placeholder={placeholder}
        className="w-full px-3 py-2 bg-slate-800 border border-slate-700 rounded-lg text-xs
                   placeholder:text-slate-600 focus:outline-none focus:ring-2 focus:ring-indigo-500 mb-2"
      />
      <div className="flex gap-2">
        <button
          onClick={onSave}
          disabled={!value.trim()}
          className="flex-1 py-2 bg-indigo-600 hover:bg-indigo-700 disabled:bg-slate-700
                     disabled:text-slate-500 rounded-lg text-xs font-medium transition-colors"
        >
          {saved ? 'Tersimpan' : 'Simpan'}
        </button>
        <button
          onClick={onTest}
          disabled={!value.trim() || testing}
          className="px-4 py-2 bg-slate-800 hover:bg-slate-700 disabled:opacity-50
                     rounded-lg text-xs font-medium transition-colors border border-slate-700
                     flex items-center gap-1.5"
        >
          {testing ? (
            <svg className="animate-spin h-3.5 w-3.5" viewBox="0 0 24 24">
              <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" fill="none" />
              <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z" />
            </svg>
          ) : (
            <svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24" strokeWidth="2">
              <path strokeLinecap="round" strokeLinejoin="round" d="M13 10V3L4 14h7v7l9-11h-7z" />
            </svg>
          )}
          Test
        </button>
      </div>
      {testStatus === 'success' && (
        <div className="mt-2 flex items-center gap-1.5 text-xs text-emerald-400">
          <svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24" strokeWidth="2">
            <path strokeLinecap="round" strokeLinejoin="round" d="M9 12l2 2 4-4m6 2a9 9 0 11-18 0 9 9 0 0118 0z" />
          </svg>
          Koneksi berhasil
        </div>
      )}
      {testStatus === 'invalid' && (
        <div className="mt-2 flex items-center gap-1.5 text-xs text-red-400">
          <svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24" strokeWidth="2">
            <path strokeLinecap="round" strokeLinejoin="round" d="M12 8v4m0 4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
          </svg>
          API key tidak valid
        </div>
      )}
      {testStatus === 'error' && (
        <div className="mt-2 flex items-center gap-1.5 text-xs text-red-400">
          <svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24" strokeWidth="2">
            <path strokeLinecap="round" strokeLinejoin="round" d="M12 8v4m0 4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
          </svg>
          Gagal terhubung
        </div>
      )}
    </div>
  )
}

export default function Header() {
  const { brands, activeBrand, activeBrandId, setActiveBrandId } = useBrands()
  const location = useLocation()
  const [showKeyInput, setShowKeyInput] = useState(false)
  const [showWorkspaceMenu, setShowWorkspaceMenu] = useState(false)
  const wsMenuRef = useRef(null)

  useEffect(() => {
    const handleClickOutside = (e) => {
      if (wsMenuRef.current && !wsMenuRef.current.contains(e.target)) {
        setShowWorkspaceMenu(false)
      }
    }
    document.addEventListener('mousedown', handleClickOutside)
    return () => document.removeEventListener('mousedown', handleClickOutside)
  }, [])

  const [openaiVal, setOpenaiVal] = useState(() => getOpenaiKey())
  const [openaiSaved, setOpenaiSaved] = useState(false)
  const [openaiTesting, setOpenaiTesting] = useState(false)
  const [openaiStatus, setOpenaiStatus] = useState(null)

  const [dsVal, setDsVal] = useState(() => getDeepseekKey())
  const [dsSaved, setDsSaved] = useState(false)
  const [dsTesting, setDsTesting] = useState(false)
  const [dsStatus, setDsStatus] = useState(null)

  const [groqVal, setGroqVal] = useState(() => getGroqKey())
  const [groqSaved, setGroqSaved] = useState(false)
  const [groqTesting, setGroqTesting] = useState(false)
  const [groqStatus, setGroqStatus] = useState(null)

  const [googleTtsVal, setGoogleTtsVal] = useState(() => getGoogleTtsKey())
  const [googleTtsSaved, setGoogleTtsSaved] = useState(false)
  const [googleTtsTesting, setGoogleTtsTesting] = useState(false)
  const [googleTtsStatus, setGoogleTtsStatus] = useState(null)

  const [cookiesStatus, setCookiesStatus] = useState(null)
  const [cookiesSaving, setCookiesSaving] = useState(false)

  useEffect(() => {
    let active = true
    getCookiesInfo().then((r) => {
      if (active && r.data.exists) setCookiesStatus('tersimpan')
    }).catch(() => {})
    return () => { active = false }
  }, [])

  const hasAnyKey = !!getOpenaiKey() || !!getDeepseekKey() || !!getGroqKey() || !!getGoogleTtsKey() || cookiesStatus === 'tersimpan'

  const handleSaveOpenai = () => {
    setOpenaiKey(openaiVal.trim())
    setOpenaiSaved(true)
    setTimeout(() => setOpenaiSaved(false), 2000)
  }

  const handleSaveDs = () => {
    setDeepseekKey(dsVal.trim())
    setDsSaved(true)
    setTimeout(() => setDsSaved(false), 2000)
  }

  const handleSaveGroq = () => {
    setGroqKey(groqVal.trim())
    setGroqSaved(true)
    setTimeout(() => setGroqSaved(false), 2000)
  }

  const handleSaveGoogleTts = () => {
    setGoogleTtsKey(googleTtsVal.trim())
    setGoogleTtsSaved(true)
    setTimeout(() => setGoogleTtsSaved(false), 2000)
  }

  const handleTestOpenai = async () => {
    const key = openaiVal.trim()
    if (!key) return
    setOpenaiTesting(true)
    setOpenaiStatus(null)
    setOpenaiKey(key)
    try {
      const res = await testOpenaiKey()
      setOpenaiStatus(res.data.valid ? 'success' : 'invalid')
    } catch {
      setOpenaiStatus('error')
    } finally {
      setOpenaiTesting(false)
    }
  }

  const handleTestDs = async () => {
    const key = dsVal.trim()
    if (!key) return
    setDsTesting(true)
    setDsStatus(null)
    setDeepseekKey(key)
    try {
      const res = await testDeepseekKey()
      setDsStatus(res.data.valid ? 'success' : 'invalid')
    } catch {
      setDsStatus('error')
    } finally {
      setDsTesting(false)
    }
  }

  const handleTestGroq = async () => {
    const key = groqVal.trim()
    if (!key) return
    setGroqTesting(true)
    setGroqStatus(null)
    setGroqKey(key)
    try {
      const res = await testGroqKey()
      setGroqStatus(res.data.valid ? 'success' : 'invalid')
    } catch {
      setGroqStatus('error')
    } finally {
      setGroqTesting(false)
    }
  }

  const handleTestGoogleTts = async () => {
    const key = googleTtsVal.trim()
    if (!key) return
    setGoogleTtsTesting(true)
    setGoogleTtsStatus(null)
    setGoogleTtsKey(key)
    try {
      const res = await testGoogleTtsKey()
      setGoogleTtsStatus(res.data.valid ? 'success' : 'invalid')
    } catch {
      setGoogleTtsStatus('error')
    } finally {
      setGoogleTtsTesting(false)
    }
  }

  const handleCookiesUpload = async (e) => {
    const file = e.target.files?.[0]
    if (!file) return
    setCookiesSaving(true)
    setCookiesStatus(null)
    try {
      const text = await file.text()
      await uploadCookies(text)
      setCookiesStatus('tersimpan')
    } catch {
      setCookiesStatus('gagal')
    } finally {
      setCookiesSaving(false)
      e.target.value = ''
    }
  }

  return (
    <header className="border-b border-slate-800 bg-slate-950/80 backdrop-blur-sm sticky top-0 z-50">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between gap-3">
        <div className="flex items-center gap-3 min-w-0">
          <Link to="/" className="flex items-center gap-2.5 shrink-0">
            <div className="w-8 h-8 bg-indigo-500 rounded-lg flex items-center justify-center">
              <svg className="w-4 h-4 text-white" fill="currentColor" viewBox="0 0 20 20">
                <polygon points="8,4 8,16 16,10" />
              </svg>
            </div>
            <span className="text-lg font-bold tracking-tight">Cliper</span>
          </Link>

          {/* Workspace / Brand Switcher */}
          <div className="relative" ref={wsMenuRef}>
            <button
              type="button"
              onClick={() => setShowWorkspaceMenu((v) => !v)}
              className="flex items-center gap-2 px-2.5 py-1.5 rounded-xl bg-slate-900/80 border border-slate-800 hover:border-indigo-500/50 text-xs transition-all cursor-pointer max-w-[190px] sm:max-w-[230px]"
              title="Pilih Workspace / Brand Aktif"
            >
              {activeBrand?.logoUrl ? (
                <img src={activeBrand.logoUrl} alt={activeBrand.name} className="w-5 h-5 rounded-md object-cover shrink-0" />
              ) : (
                <div className="w-5 h-5 rounded-md bg-indigo-500/20 border border-indigo-500/30 flex items-center justify-center text-[10px] font-bold text-indigo-300 shrink-0">
                  {activeBrand ? activeBrand.name.slice(0, 1).toUpperCase() : '✦'}
                </div>
              )}
              <span className="font-semibold text-slate-200 truncate">
                {activeBrand ? activeBrand.name : 'Semua Workspace'}
              </span>
              <svg className="w-3.5 h-3.5 text-slate-500 shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24" strokeWidth="2">
                <path strokeLinecap="round" strokeLinejoin="round" d="M19 9l-7 7-7-7" />
              </svg>
            </button>

            {showWorkspaceMenu && (
              <div className="absolute left-0 top-full mt-2 w-64 bg-slate-900 border border-slate-700 rounded-xl p-2 shadow-2xl shadow-black/60 z-50 space-y-1">
                <button
                  type="button"
                  onClick={() => { setActiveBrandId(''); setShowWorkspaceMenu(false) }}
                  className={`w-full flex items-center justify-between px-3 py-2 rounded-lg text-xs transition-colors cursor-pointer ${
                    !activeBrandId ? 'bg-indigo-600/20 text-indigo-300 font-bold' : 'text-slate-300 hover:bg-slate-800'
                  }`}
                >
                  <span>✦ Semua Workspace</span>
                  {!activeBrandId && <span className="text-[10px]">✓</span>}
                </button>

                {brands.length > 0 && <div className="border-t border-slate-800 my-1" />}

                <div className="max-h-56 overflow-y-auto space-y-0.5">
                  {brands.map((b) => {
                    const isCurrent = activeBrandId === b.id
                    const typeTag = b.brandType === 'store' ? 'Toko' : b.brandType === 'hybrid' ? 'Hybrid' : 'Konten'
                    return (
                      <button
                        key={b.id}
                        type="button"
                        onClick={() => { setActiveBrandId(b.id); setShowWorkspaceMenu(false) }}
                        className={`w-full flex items-center justify-between gap-2 px-3 py-2 rounded-lg text-xs transition-colors cursor-pointer ${
                          isCurrent ? 'bg-indigo-600/20 text-indigo-300 font-bold' : 'text-slate-300 hover:bg-slate-800'
                        }`}
                      >
                        <div className="flex items-center gap-2 min-w-0">
                          {b.logoUrl ? (
                            <img src={b.logoUrl} alt={b.name} className="w-5 h-5 rounded object-cover shrink-0" />
                          ) : (
                            <span className="w-5 h-5 rounded bg-slate-800 border border-slate-700 flex items-center justify-center text-[10px] font-bold text-indigo-300 shrink-0">
                              {b.name.slice(0, 1).toUpperCase()}
                            </span>
                          )}
                          <span className="truncate">{b.name}</span>
                        </div>
                        <span className="text-[9px] px-1.5 py-0.5 rounded bg-slate-800 text-slate-400 shrink-0">{typeTag}</span>
                      </button>
                    )
                  })}
                </div>

                <div className="border-t border-slate-800 pt-1">
                  <Link
                    to="/workspace"
                    onClick={() => setShowWorkspaceMenu(false)}
                    className="w-full flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg text-xs font-bold text-indigo-400 hover:bg-indigo-500/10 transition-colors"
                  >
                    <span>+ Kelola Workspace &amp; Brand</span>
                  </Link>
                </div>
              </div>
            )}
          </div>
        </div>

        <nav className="flex items-center gap-2 sm:gap-3 text-sm text-slate-400">
          <Link
            to="/workspace"
            className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-xs font-medium border transition-colors ${
              location.pathname === '/workspace'
                ? 'bg-indigo-500/15 border-indigo-500/40 text-indigo-300'
                : 'border-transparent hover:border-slate-700 hover:text-slate-300'
            }`}
          >
            <svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24" strokeWidth="2">
              <path strokeLinecap="round" strokeLinejoin="round" d="M3.75 6A2.25 2.25 0 016 3.75h2.25A2.25 2.25 0 0110.5 6v2.25a2.25 2.25 0 01-2.25 2.25H6a2.25 2.25 0 01-2.25-2.25V6zM3.75 15.75A2.25 2.25 0 016 13.5h2.25a2.25 2.25 0 012.25 2.25V18a2.25 2.25 0 01-2.25 2.25H6A2.25 2.25 0 013.75 18v-2.25zM13.5 6a2.25 2.25 0 012.25-2.25H18A2.25 2.25 0 0120.25 6v2.25A2.25 2.25 0 0118 10.5h-2.25a2.25 2.25 0 01-2.25-2.25V6zM13.5 15.75a2.25 2.25 0 012.25-2.25H18a2.25 2.25 0 012.25 2.25V18A2.25 2.25 0 0118 20.25h-2.25A2.25 2.25 0 0113.5 18v-2.25z" />
            </svg>
            <span className="hidden md:inline">Workspace</span>
          </Link>

          <Link
            to="/styles"
            className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-xs font-medium border transition-colors ${
              location.pathname === '/styles'
                ? 'bg-indigo-500/15 border-indigo-500/40 text-indigo-300'
                : 'border-transparent hover:border-slate-700 hover:text-slate-300'
            }`}
          >
            <svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24" strokeWidth="2">
              <path strokeLinecap="round" strokeLinejoin="round" d="M15.75 10.5l4.72-4.72a.75.75 0 011.28.53v11.38a.75.75 0 01-1.28.53l-4.72-4.72M4.5 18.75h9a2.25 2.25 0 002.25-2.25v-9a2.25 2.25 0 00-2.25-2.25h-9A2.25 2.25 0 002.25 7.5v9a2.25 2.25 0 002.25 2.25z" />
            </svg>
            <span className="hidden md:inline">Style &amp; AI Video</span>
          </Link>

          <Link
            to="/kalender"
            className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-xs font-medium border transition-colors ${
              location.pathname === '/kalender'
                ? 'bg-emerald-500/15 border-emerald-500/40 text-emerald-300'
                : 'border-transparent hover:border-slate-700 hover:text-slate-300'
            }`}
          >
            <svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24" strokeWidth="2">
              <path strokeLinecap="round" strokeLinejoin="round" d="M6.75 3v2.25M17.25 3v2.25M3 18.75V7.5a2.25 2.25 0 012.25-2.25h13.5A2.25 2.25 0 0121 7.5v11.25m-18 0A2.25 2.25 0 005.25 21h13.5A2.25 2.25 0 0021 18.75m-18 0v-7.5A2.25 2.25 0 015.25 9h13.5A2.25 2.25 0 0121 11.25v7.5" />
            </svg>
            <span className="hidden md:inline">Kalender Publish</span>
          </Link>

          <Link
            to="/riwayat-upload"
            className={`hidden sm:inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-xs font-medium border transition-colors ${
              location.pathname === '/riwayat-upload'
                ? 'bg-indigo-500/15 border-indigo-500/40 text-indigo-300'
                : 'border-transparent hover:border-slate-700 hover:text-slate-300'
            }`}
          >
            <svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24" strokeWidth="2">
              <path strokeLinecap="round" strokeLinejoin="round" d="M9 12h6m-6 4h6m2 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z" />
            </svg>
            Riwayat Upload
          </Link>
          <Link
            to="/integrasi"
            className={`hidden sm:inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-xs font-medium border transition-colors ${
              location.pathname === '/integrasi'
                ? 'bg-indigo-500/15 border-indigo-500/40 text-indigo-300'
                : 'border-transparent hover:border-slate-700 hover:text-slate-300'
            }`}
          >
            <svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24" strokeWidth="2">
              <path strokeLinecap="round" strokeLinejoin="round" d="M13.828 10.172a4 4 0 00-5.656 0l-4 4a4 4 0 105.656 5.656l1.102-1.101m-.758-4.899a4 4 0 005.656 0l4-4a4 4 0 00-5.656-5.656l-1.1 1.1" />
            </svg>
            Integrasi Akun
          </Link>

          <div className="h-4 w-px bg-slate-700 hidden sm:block" />

          {/* Credit: Pembuat */}
          <a
            href="https://github.com/Arieumarella"
            target="_blank"
            rel="noopener noreferrer"
            className="hidden sm:inline-flex items-center gap-1.5 px-2 py-1 rounded-lg text-[10px] font-medium text-slate-500 hover:text-slate-300 hover:bg-slate-800/60 border border-transparent hover:border-slate-700/60 transition-all duration-200 group"
            title="GitHub Ari Umarella"
          >
            <svg className="w-3 h-3 fill-current opacity-70 group-hover:opacity-100 transition-opacity" viewBox="0 0 24 24">
              <path d="M12 0C5.37 0 0 5.37 0 12c0 5.31 3.435 9.795 8.205 11.385.6.105.825-.255.825-.57 0-.285-.015-1.23-.015-2.235-3.015.555-3.795-.735-4.035-1.41-.135-.345-.72-1.41-1.23-1.695-.42-.225-1.02-.78-.015-.795.945-.015 1.62.87 1.845 1.23 1.08 1.815 2.805 1.305 3.495.99.105-.78.42-1.305.765-1.605-2.67-.3-5.46-1.335-5.46-5.925 0-1.305.465-2.385 1.23-3.225-.12-.3-.54-1.53.12-3.18 0 0 1.005-.315 3.3 1.23.96-.27 1.98-.405 3-.405s2.04.135 3 .405c2.295-1.56 3.3-1.23 3.3-1.23.66 1.65.24 2.88.12 3.18.765.84 1.23 1.905 1.23 3.225 0 4.605-2.805 5.625-5.475 5.925.435.375.81 1.095.81 2.22 0 1.605-.015 2.895-.015 3.3 0 .315.225.69.825.57A12.02 12.02 0 0024 12c0-6.63-5.37-12-12-12z" />
            </svg>
            <span>by Ari Umarella</span>
          </a>

          <div className="h-4 w-px bg-slate-700 hidden sm:block" />

          <div className="relative">
            <button
              onClick={() => { setShowKeyInput(!showKeyInput); setOpenaiStatus(null); setDsStatus(null); setGroqStatus(null); setGoogleTtsStatus(null) }}
              className={`px-2.5 py-1 rounded-lg text-xs font-medium border transition-colors
                ${hasAnyKey
                  ? 'bg-indigo-500/10 border-indigo-500/30 text-indigo-400 hover:bg-indigo-500/20'
                  : 'bg-slate-800/50 border-slate-700 text-slate-500 hover:border-slate-500'}`}
              title="Konfigurasi API Key"
            >
              API
            </button>

            {showKeyInput && (
              <div className="absolute right-0 top-full mt-2 w-96 bg-slate-900 border border-slate-700 rounded-xl p-4 shadow-xl shadow-black/50 space-y-5">
                <KeyInput
                  label="OpenAI (Transkripsi & Voice Over)"
                  value={openaiVal}
                  onChange={setOpenaiVal}
                  onSave={handleSaveOpenai}
                  saved={openaiSaved}
                  onTest={handleTestOpenai}
                  testing={openaiTesting}
                  testStatus={openaiStatus}
                  placeholder="sk-..."
                />

                <div className="border-t border-slate-800" />

                <KeyInput
                  label="Groq (Transkripsi Audio Alternatif)"
                  value={groqVal}
                  onChange={setGroqVal}
                  onSave={handleSaveGroq}
                  saved={groqSaved}
                  onTest={handleTestGroq}
                  testing={groqTesting}
                  testStatus={groqStatus}
                  placeholder="gsk_..."
                />

                <div className="border-t border-slate-800" />

                <KeyInput
                  label="DeepSeek (Analisis Konten & Cari Momen Viral)"
                  value={dsVal}
                  onChange={setDsVal}
                  onSave={handleSaveDs}
                  saved={dsSaved}
                  onTest={handleTestDs}
                  testing={dsTesting}
                  testStatus={dsStatus}
                  placeholder="sk-..."
                />

                <div className="border-t border-slate-800" />

                <KeyInput
                  label="Google Cloud (Voice Over TTS)"
                  value={googleTtsVal}
                  onChange={setGoogleTtsVal}
                  onSave={handleSaveGoogleTts}
                  saved={googleTtsSaved}
                  onTest={handleTestGoogleTts}
                  testing={googleTtsTesting}
                  testStatus={googleTtsStatus}
                  placeholder="AIzaSy..."
                />

                <div className="border-t border-slate-800" />

                <div>
                  <p className="text-xs text-slate-400 mb-2">YouTube Cookies</p>
                  <p className="text-[11px] text-slate-500 mb-2 leading-relaxed">
                    YouTube butuh cookies login. Pasang ekstensi{' '}
                    <a href="https://chromewebstore.google.com/detail/get-cookiestxt/bgaddhkoddajcdgocldbbfleckgcbcid"
                       target="_blank" rel="noopener noreferrer"
                       className="text-indigo-400 underline">Get cookies.txt</a>
                    , login ke YouTube, ekspor cookies, lalu upload file .txt-nya.
                  </p>
                  <label className={`flex items-center justify-center gap-2 py-2 rounded-lg text-xs font-medium
                    border border-dashed cursor-pointer transition-colors
                    ${cookiesStatus === 'tersimpan'
                      ? 'bg-emerald-500/10 border-emerald-500/30 text-emerald-400'
                      : 'bg-slate-800/50 border-slate-600 text-slate-400 hover:border-slate-500'}`}>
                    {cookiesSaving ? (
                      <>
                        <svg className="animate-spin h-3.5 w-3.5" viewBox="0 0 24 24">
                          <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" fill="none" />
                          <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z" />
                        </svg>
                        Menyimpan...
                      </>
                    ) : cookiesStatus === 'tersimpan' ? (
                      <>
                        <svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24" strokeWidth="2">
                          <path strokeLinecap="round" strokeLinejoin="round" d="M9 12l2 2 4-4m6 2a9 9 0 11-18 0 9 9 0 0118 0z" />
                        </svg>
                        cookies.txt tersimpan
                      </>
                    ) : (
                      <>
                        <svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24" strokeWidth="2">
                          <path strokeLinecap="round" strokeLinejoin="round" d="M12 4v16m8-8H4" />
                        </svg>
                        Upload cookies.txt
                      </>
                    )}
                    <input type="file" accept=".txt" onChange={handleCookiesUpload} className="hidden" />
                  </label>
                  {cookiesStatus === 'gagal' && (
                    <div className="mt-2 flex items-center gap-1.5 text-xs text-red-400">
                      <svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24" strokeWidth="2">
                        <path strokeLinecap="round" strokeLinejoin="round" d="M12 8v4m0 4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
                      </svg>
                      Gagal menyimpan cookies
                    </div>
                  )}
                </div>
              </div>
            )}
          </div>
        </nav>
      </div>
    </header>
  )
}
