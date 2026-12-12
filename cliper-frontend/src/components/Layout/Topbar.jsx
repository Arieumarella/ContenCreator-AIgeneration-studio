import { useState, useRef, useEffect } from 'react'
import { Link, useLocation, useNavigate } from 'react-router-dom'
import { useBrands } from '../../context/BrandContext'
import { useTheme } from '../../context/ThemeContext'
import { useAuth } from '../../context/AuthContext'

const PAGE_META = {
  '/': {
    title: 'Home Command Center',
    subtitle: 'Ringkasan workspace, buat konten cepat, pantau proyek & jadwal publish.',
  },
  '/clipper': {
    title: 'Video Clipper',
    subtitle: 'Potong video YouTube atau upload MP4 menjadi klip pendek viral siap tayang.',
  },
  '/studio': {
    title: 'AI Video Studio',
    subtitle: 'Produksi video utuh berbasis Storyboard, Dokumen PDF, Produk, & Mesin AI.',
  },
  '/carousel': {
    title: 'Post & Carousel Studio',
    subtitle: 'Desain konten gambar Single/Carousel multi-slide beserta copywriting sosial.',
  },
  '/workspace': {
    title: 'Workspace, Akun & Pustaka Aset',
    subtitle: 'Kelola Brand Kit, akun sosmed & marketplace, katalog produk, serta file aset.',
  },
  '/voices': {
    title: 'Sampel Suara & AI Voice Cloning',
    subtitle: 'Rekam atau unggah contoh suara per Brand/Akun untuk dipakai berulang di banyak video.',
  },
  '/styles': {
    title: 'Style Library & AI Engines',
    subtitle: 'Pilih preset visual video dan atur API Key mesin AI Video pihak ketiga.',
  },
  '/kalender': {
    title: 'Kalender & Antrean Publish',
    subtitle: 'Jadwal otomatis anti-shadowban, paket Handoff HP, serta pengaturan Webhook & Meta.',
  },
  '/riwayat-upload': {
    title: 'Riwayat Upload',
    subtitle: 'Log pengiriman langsung video ke YouTube Shorts dan TikTok.',
  },
  '/pengaturan': {
    title: 'Pengaturan & Integrasi Terpusat',
    subtitle: 'Kelola API Key AI dasar, YouTube Cookies, OAuth akun, AI Video & kanal publish.',
  },
  '/integrasi': {
    title: 'Integrasi Akun OAuth',
    subtitle: 'Tautkan akun Google/YouTube dan TikTok untuk multi-brand.',
  },
}

export default function Topbar({ onOpenMobile, hasCoreApiKey = false }) {
  const { activeBrand } = useBrands()
  const { theme, toggleTheme } = useTheme()
  const { user, logout } = useAuth()
  const location = useLocation()
  const navigate = useNavigate()
  const [showCreateMenu, setShowCreateMenu] = useState(false)
  const [showUserMenu, setShowUserMenu] = useState(false)
  const createRef = useRef(null)
  const userRef = useRef(null)

  useEffect(() => {
    const handleClickOutside = (e) => {
      if (createRef.current && !createRef.current.contains(e.target)) {
        setShowCreateMenu(false)
      }
      if (userRef.current && !userRef.current.contains(e.target)) {
        setShowUserMenu(false)
      }
    }
    document.addEventListener('mousedown', handleClickOutside)
    return () => document.removeEventListener('mousedown', handleClickOutside)
  }, [])

  const handleLogout = async () => {
    setShowUserMenu(false)
    await logout()
    navigate('/login', { replace: true })
  }

  const meta = PAGE_META[location.pathname] || {
    title: 'Cliper Studio',
    subtitle: 'Platform produksi konten & publikasi omnichannel.',
  }

  return (
    <header
      className="sticky top-0 z-20 backdrop-blur-xl"
      style={{
        backgroundColor: 'var(--app-topbar)',
        borderBottom: '1px solid var(--app-border)',
      }}
    >
      <div className="max-w-[1400px] mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between gap-4">
        {/* Left: Hamburger + Page Context */}
        <div className="flex items-center gap-3 min-w-0">
          <button
            type="button"
            onClick={onOpenMobile}
            className="lg:hidden p-2 rounded-xl border border-slate-800 bg-slate-900/60 text-slate-300 hover:bg-slate-800/70 cursor-pointer shrink-0"
            aria-label="Buka menu navigasi"
          >
            <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24" strokeWidth="2">
              <path strokeLinecap="round" strokeLinejoin="round" d="M3.75 6.75h16.5M3.75 12h16.5m-16.5 5.25h16.5" />
            </svg>
          </button>

          <div className="min-w-0">
            <h1 className="text-sm sm:text-base font-extrabold tracking-tight text-slate-100 truncate">
              {meta.title}
            </h1>
            <p className="hidden sm:block text-[11px] text-slate-400 truncate">
              {meta.subtitle}
            </p>
          </div>
        </div>

        {/* Right: Quick Indicators, Theme & Primary Create CTA */}
        <div className="flex items-center gap-2 shrink-0">
          {activeBrand && (
            <Link
              to={`/workspace?brandId=${activeBrand.id}`}
              className="hidden md:inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl bg-indigo-500/10 border border-indigo-500/25 text-[11px] font-bold text-indigo-300 hover:bg-indigo-500/15 transition-colors max-w-[180px]"
              title={`Workspace Aktif: ${activeBrand.name}`}
            >
              <span className="w-1.5 h-1.5 rounded-full bg-indigo-400 shrink-0" />
              <span className="truncate">{activeBrand.name}</span>
            </Link>
          )}

          <Link
            to="/pengaturan"
            className={`hidden sm:inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl border text-[11px] font-bold transition-colors ${
              hasCoreApiKey
                ? 'bg-emerald-500/10 border-emerald-500/30 text-emerald-300 hover:bg-emerald-500/15'
                : 'bg-amber-500/10 border-amber-500/30 text-amber-300 hover:bg-amber-500/15'
            }`}
            title="Status API Key AI Dasar"
          >
            <span className={`w-1.5 h-1.5 rounded-full ${hasCoreApiKey ? 'bg-emerald-400' : 'bg-amber-400 animate-pulse'}`} />
            <span>{hasCoreApiKey ? 'API Siap' : 'Setup API'}</span>
          </Link>

          <div className="relative" ref={userRef}>
            <button
              type="button"
              onClick={() => setShowUserMenu((v) => !v)}
              className="flex items-center gap-2 pl-1.5 pr-2.5 py-1.5 rounded-xl border border-slate-800 bg-slate-900/70 hover:bg-slate-800 text-slate-300 transition-colors cursor-pointer"
              title={user?.email || 'Akun'}
            >
              <span className="w-7 h-7 rounded-lg bg-indigo-600/25 border border-indigo-500/30 text-indigo-300 text-[11px] font-black flex items-center justify-center shrink-0">
                {(user?.name || user?.email || 'U').slice(0, 1).toUpperCase()}
              </span>
              <span className="hidden sm:block text-[11px] font-bold max-w-[110px] truncate">
                {user?.name || user?.email || 'Pengguna'}
              </span>
            </button>

            {showUserMenu && (
              <div className="absolute right-0 top-full mt-2 w-56 bg-slate-900 border border-slate-700 rounded-2xl p-2 shadow-2xl z-50 space-y-1">
                <div className="px-2.5 py-2 border-b border-slate-800">
                  <div className="text-xs font-bold text-slate-100 truncate">{user?.name || 'Pengguna'}</div>
                  <div className="text-[10px] text-slate-500 truncate">{user?.email}</div>
                  <div className="text-[10px] text-indigo-400 font-bold uppercase tracking-wider mt-0.5">{user?.role || 'user'}</div>
                </div>
                <button
                  type="button"
                  onClick={() => { setShowUserMenu(false); navigate('/pengaturan?tab=account') }}
                  className="w-full text-left px-2.5 py-2 rounded-xl text-[11px] font-semibold text-slate-300 hover:bg-slate-800/80 transition-colors cursor-pointer"
                >
                  Akun &amp; Password
                </button>
                {user?.role === 'admin' && (
                  <button
                    type="button"
                    onClick={() => { setShowUserMenu(false); navigate('/pengaturan?tab=users') }}
                    className="w-full text-left px-2.5 py-2 rounded-xl text-[11px] font-semibold text-slate-300 hover:bg-slate-800/80 transition-colors cursor-pointer"
                  >
                    Kelola Pengguna
                  </button>
                )}
                <button
                  type="button"
                  onClick={handleLogout}
                  className="w-full text-left px-2.5 py-2 rounded-xl text-[11px] font-bold text-red-400 hover:bg-red-500/10 transition-colors cursor-pointer"
                >
                  Keluar
                </button>
              </div>
            )}
          </div>

          <button
            type="button"
            onClick={toggleTheme}
            title={theme === 'dark' ? 'Aktifkan Mode Terang' : 'Aktifkan Mode Gelap'}
            className="p-2 rounded-xl border border-slate-800 bg-slate-900/70 hover:bg-slate-800 text-slate-300 transition-colors cursor-pointer"
          >
            {theme === 'dark' ? (
              <svg className="w-4 h-4 text-amber-400" fill="none" stroke="currentColor" viewBox="0 0 24 24" strokeWidth="2">
                <path strokeLinecap="round" strokeLinejoin="round" d="M12 3v2.25m6.364.386l-1.591 1.591M21 12h-2.25m-.386 6.364l-1.591-1.591M12 18.75V21m-4.773-4.227l-1.591 1.591M5.25 12H3m4.227-4.773L5.636 5.636M15.75 12a3.75 3.75 0 11-7.5 0 3.75 3.75 0 017.5 0z" />
              </svg>
            ) : (
              <svg className="w-4 h-4 text-indigo-400" fill="none" stroke="currentColor" viewBox="0 0 24 24" strokeWidth="2">
                <path strokeLinecap="round" strokeLinejoin="round" d="M21.752 15.002A9.718 9.718 0 0118 15.75c-5.385 0-9.75-4.365-9.75-9.75 0-1.33.266-2.597.748-3.752A9.753 9.753 0 003 11.25C3 16.635 7.365 21 12.75 21a9.753 9.753 0 009.002-5.998z" />
              </svg>
            )}
          </button>

          <div className="relative" ref={createRef}>
            <button
              type="button"
              onClick={() => setShowCreateMenu((v) => !v)}
              className="px-3.5 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-bold shadow-lg shadow-indigo-600/25 flex items-center gap-1.5 transition-all cursor-pointer"
            >
              <svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24" strokeWidth="2.5">
                <path strokeLinecap="round" strokeLinejoin="round" d="M12 4.5v15m7.5-7.5h-15" />
              </svg>
              <span>Buat Konten</span>
            </button>

            {showCreateMenu && (
              <div className="absolute right-0 top-full mt-2 w-64 bg-slate-900 border border-slate-700 rounded-2xl p-2 shadow-2xl z-50 space-y-1">
                <button
                  type="button"
                  onClick={() => { setShowCreateMenu(false); navigate('/clipper') }}
                  className="w-full text-left p-2.5 rounded-xl hover:bg-slate-800/80 transition-colors cursor-pointer"
                >
                  <div className="text-xs font-bold text-slate-100">Video Clipper</div>
                  <div className="text-[11px] text-slate-400">Potong klip pendek dari YouTube / MP4</div>
                </button>
                <button
                  type="button"
                  onClick={() => { setShowCreateMenu(false); navigate('/studio') }}
                  className="w-full text-left p-2.5 rounded-xl hover:bg-slate-800/80 transition-colors cursor-pointer"
                >
                  <div className="text-xs font-bold text-indigo-300">AI Video Studio</div>
                  <div className="text-[11px] text-slate-400">Buat video dari topik, PDF, produk, atau AI Engine</div>
                </button>
                <button
                  type="button"
                  onClick={() => { setShowCreateMenu(false); navigate('/carousel') }}
                  className="w-full text-left p-2.5 rounded-xl hover:bg-slate-800/80 transition-colors cursor-pointer"
                >
                  <div className="text-xs font-bold text-purple-300">Post &amp; Carousel Studio</div>
                  <div className="text-[11px] text-slate-400">Desain gambar slide + caption multi-platform</div>
                </button>
              </div>
            )}
          </div>
        </div>
      </div>
    </header>
  )
}
