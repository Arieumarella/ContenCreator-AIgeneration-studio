import { useState, useRef, useEffect } from 'react'
import { Link, useLocation } from 'react-router-dom'
import { useBrands } from '../../context/BrandContext'
import { useTheme } from '../../context/ThemeContext'

const NAV_GROUPS = [
  {
    label: 'Utama',
    items: [
      {
        to: '/',
        label: 'Home',
        icon: (
          <svg className="w-[18px] h-[18px]" fill="none" stroke="currentColor" viewBox="0 0 24 24" strokeWidth="1.9">
            <path strokeLinecap="round" strokeLinejoin="round" d="M2.25 12l8.954-8.955a1.126 1.126 0 011.591 0L21.75 12M4.5 9.75v10.125c0 .621.504 1.125 1.125 1.125H9.75v-4.875c0-.621.504-1.125 1.125-1.125h2.25c.621 0 1.125.504 1.125 1.125V21h4.125c.621 0 1.125-.504 1.125-1.125V9.75M8.25 21h8.25" />
          </svg>
        ),
      },
    ],
  },
  {
    label: 'Buat Konten',
    items: [
      {
        to: '/clipper',
        label: 'Video Clipper',
        icon: (
          <svg className="w-[18px] h-[18px]" fill="none" stroke="currentColor" viewBox="0 0 24 24" strokeWidth="1.9">
            <path strokeLinecap="round" strokeLinejoin="round" d="M7.848 8.25l1.536.887M7.848 8.25a3 3 0 11-5.196-3 3 3 0 015.196 3zm1.536.887a2.165 2.165 0 011.083 1.839c.005.351.054.695.14 1.024M9.384 9.137l2.077 1.199M7.848 15.75l1.536-.887m-1.536.887a3 3 0 11-5.196 3 3 3 0 015.196-3zm1.536-.887a2.165 2.165 0 001.083-1.838c.005-.352.054-.695.14-1.025m-1.223 2.863l2.077-1.199m0-3.328a4.323 4.323 0 012.068-1.379l5.325-1.628a4.5 4.5 0 012.48-.044l.803.215-7.794 4.5m-2.882-1.664A4.331 4.331 0 0010.607 12m3.736 0l7.794 4.5-.802.215a4.5 4.5 0 01-2.48-.043l-5.326-1.629a4.324 4.324 0 01-2.068-1.379M14.343 12l-2.882 1.664" />
          </svg>
        ),
      },
      {
        to: '/studio',
        label: 'AI Video Studio',
        icon: (
          <svg className="w-[18px] h-[18px]" fill="none" stroke="currentColor" viewBox="0 0 24 24" strokeWidth="1.9">
            <path strokeLinecap="round" strokeLinejoin="round" d="M9.813 15.904L9 21l8.982-11.795m0 0L17 5l-8.982 11.795m0 0H14.5" />
          </svg>
        ),
      },
      {
        to: '/carousel',
        label: 'Post & Carousel',
        icon: (
          <svg className="w-[18px] h-[18px]" fill="none" stroke="currentColor" viewBox="0 0 24 24" strokeWidth="1.9">
            <path strokeLinecap="round" strokeLinejoin="round" d="M2.25 15.75l5.159-5.159a2.25 2.25 0 013.182 0l5.159 5.159m-1.5-1.5l1.409-1.409a2.25 2.25 0 013.182 0l2.909 2.909m-18 3.75h16.5a1.5 1.5 0 001.5-1.5V6a1.5 1.5 0 00-1.5-1.5H3.75A1.5 1.5 0 002.25 6v12a1.5 1.5 0 001.5 1.5z" />
          </svg>
        ),
      },
    ],
  },
  {
    label: 'Brand & Aset',
    items: [
      {
        to: '/workspace',
        label: 'Workspace & Aset',
        icon: (
          <svg className="w-[18px] h-[18px]" fill="none" stroke="currentColor" viewBox="0 0 24 24" strokeWidth="1.9">
            <path strokeLinecap="round" strokeLinejoin="round" d="M3.75 6A2.25 2.25 0 016 3.75h2.25A2.25 2.25 0 0110.5 6v2.25a2.25 2.25 0 01-2.25 2.25H6a2.25 2.25 0 01-2.25-2.25V6zM3.75 15.75A2.25 2.25 0 016 13.5h2.25a2.25 2.25 0 012.25 2.25V18a2.25 2.25 0 01-2.25 2.25H6A2.25 2.25 0 013.75 18v-2.25zM13.5 6a2.25 2.25 0 012.25-2.25H18A2.25 2.25 0 0120.25 6v2.25A2.25 2.25 0 0118 10.5h-2.25a2.25 2.25 0 01-2.25-2.25V6zM13.5 15.75a2.25 2.25 0 012.25-2.25H18a2.25 2.25 0 012.25 2.25V18A2.25 2.25 0 0118 20.25h-2.25A2.25 2.25 0 0113.5 18v-2.25z" />
          </svg>
        ),
      },
      {
        to: '/voices',
        label: 'Suara & Voice Clone',
        icon: (
          <svg className="w-[18px] h-[18px]" fill="none" stroke="currentColor" viewBox="0 0 24 24" strokeWidth="1.9">
            <path strokeLinecap="round" strokeLinejoin="round" d="M12 18.75a6 6 0 006-6v-1.5m-6 7.5a6 6 0 01-6-6v-1.5m6 7.5v3.75m-3.75 0h7.5M12 15.75a3 3 0 01-3-3V4.5a3 3 0 116 0v8.25a3 3 0 01-3 3z" />
          </svg>
        ),
      },
      {
        to: '/styles',
        label: 'Style & AI Engine',
        icon: (
          <svg className="w-[18px] h-[18px]" fill="none" stroke="currentColor" viewBox="0 0 24 24" strokeWidth="1.9">
            <path strokeLinecap="round" strokeLinejoin="round" d="M15.75 10.5l4.72-4.72a.75.75 0 011.28.53v11.38a.75.75 0 01-1.28.53l-4.72-4.72M4.5 18.75h9a2.25 2.25 0 002.25-2.25v-9a2.25 2.25 0 00-2.25-2.25h-9A2.25 2.25 0 002.25 7.5v9a2.25 2.25 0 002.25 2.25z" />
          </svg>
        ),
      },
    ],
  },
  {
    label: 'Publikasi',
    items: [
      {
        to: '/kalender',
        label: 'Kalender Publish',
        badgeType: 'schedule',
        icon: (
          <svg className="w-[18px] h-[18px]" fill="none" stroke="currentColor" viewBox="0 0 24 24" strokeWidth="1.9">
            <path strokeLinecap="round" strokeLinejoin="round" d="M6.75 3v2.25M17.25 3v2.25M3 18.75V7.5a2.25 2.25 0 012.25-2.25h13.5A2.25 2.25 0 0121 7.5v11.25m-18 0A2.25 2.25 0 005.25 21h13.5A2.25 2.25 0 0021 18.75m-18 0v-7.5A2.25 2.25 0 015.25 9h13.5A2.25 2.25 0 0121 11.25v7.5" />
          </svg>
        ),
      },
      {
        to: '/riwayat-upload',
        label: 'Riwayat Upload',
        icon: (
          <svg className="w-[18px] h-[18px]" fill="none" stroke="currentColor" viewBox="0 0 24 24" strokeWidth="1.9">
            <path strokeLinecap="round" strokeLinejoin="round" d="M12 6v6h4.5m4.5 0a9 9 0 11-18 0 9 9 0 0118 0z" />
          </svg>
        ),
      },
    ],
  },
  {
    label: 'Sistem',
    items: [
      {
        to: '/pengaturan',
        label: 'Pengaturan & API',
        badgeType: 'api',
        icon: (
          <svg className="w-[18px] h-[18px]" fill="none" stroke="currentColor" viewBox="0 0 24 24" strokeWidth="1.9">
            <path strokeLinecap="round" strokeLinejoin="round" d="M10.343 3.94c.09-.542.56-.94 1.11-.94h1.093c.55 0 1.02.398 1.11.94l.149.894c.07.424.384.764.78.93.398.164.855.142 1.205-.108l.737-.527a1.125 1.125 0 011.45.12l.773.774c.39.389.44 1.002.12 1.45l-.527.737c-.25.35-.272.806-.107 1.204.165.397.505.71.93.78l.893.15c.543.09.94.56.94 1.109v1.094c0 .55-.397 1.02-.94 1.11l-.893.149c-.425.07-.765.383-.93.78-.165.398-.143.854.107 1.204l.527.738c.32.447.269 1.06-.12 1.45l-.774.773a1.125 1.125 0 01-1.449.12l-.738-.527c-.35-.25-.806-.272-1.203-.107-.397.165-.71.505-.781.929l-.149.894c-.09.542-.56.94-1.11.94h-1.094c-.55 0-1.019-.398-1.11-.94l-.148-.894c-.071-.424-.384-.764-.781-.93-.398-.164-.854-.142-1.204.108l-.738.527c-.447.32-1.06.269-1.45-.12l-.773-.774a1.125 1.125 0 01-.12-1.45l.527-.737c.25-.35.273-.806.108-1.204-.165-.397-.505-.71-.93-.78l-.894-.15c-.542-.09-.94-.56-.94-1.109v-1.094c0-.55.398-1.02.94-1.11l.894-.149c.424-.07.765-.383.93-.78.165-.398.143-.854-.108-1.204l-.526-.738a1.125 1.125 0 01.12-1.45l.773-.773a1.125 1.125 0 011.45-.12l.737.527c.35.25.807.272 1.204.107.397-.165.71-.505.78-.929l.15-.894z" />
            <path strokeLinecap="round" strokeLinejoin="round" d="M15 12a3 3 0 11-6 0 3 3 0 016 0z" />
          </svg>
        ),
      },
    ],
  },
]

const BRAND_TYPE_SHORT = {
  content: 'Konten',
  store: 'Toko',
  hybrid: 'Hybrid',
}

export default function Sidebar({
  collapsed = false,
  onToggleCollapse,
  mobileOpen = false,
  onCloseMobile,
  pendingScheduleCount = 0,
  hasCoreApiKey = false,
}) {
  const { brands, activeBrand, activeBrandId, setActiveBrandId } = useBrands()
  const { theme, setTheme, toggleTheme } = useTheme()
  const location = useLocation()
  const [showWsMenu, setShowWsMenu] = useState(false)
  const wsMenuRef = useRef(null)

  useEffect(() => {
    const handleClickOutside = (e) => {
      if (wsMenuRef.current && !wsMenuRef.current.contains(e.target)) {
        setShowWsMenu(false)
      }
    }
    document.addEventListener('mousedown', handleClickOutside)
    return () => document.removeEventListener('mousedown', handleClickOutside)
  }, [])

  const isRouteActive = (to) => {
    if (to === '/') return location.pathname === '/'
    if (to === '/pengaturan' && location.pathname === '/integrasi') return true
    return location.pathname === to || location.pathname.startsWith(`${to}/`)
  }

  const sidebarContent = (isMobileDrawer = false) => {
    const isCompact = collapsed && !isMobileDrawer

    return (
      <div
        className="flex flex-col h-full select-none"
        style={{
          backgroundColor: 'var(--app-sidebar)',
          borderRight: '1px solid var(--app-border)',
        }}
      >
        {/* Top Brand Logo + Collapse */}
        <div className={`flex items-center ${isCompact ? 'justify-center px-2' : 'justify-between px-4'} h-16 border-b border-slate-800/80 shrink-0`}>
          <Link
            to="/"
            onClick={() => isMobileDrawer && onCloseMobile?.()}
            className="flex items-center gap-2.5 group min-w-0"
            title="Cliper Studio — Home"
          >
            <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-indigo-500 to-purple-600 flex items-center justify-center shadow-lg shadow-indigo-500/25 shrink-0">
              <svg className="w-4 h-4 text-white" fill="none" stroke="currentColor" viewBox="0 0 24 24" strokeWidth="2.4">
                <path strokeLinecap="round" strokeLinejoin="round" d="M14.752 11.168l-3.197-2.132A1 1 0 0010 9.87v4.263a1 1 0 001.555.832l3.197-2.132a1 1 0 000-1.664z" />
                <path strokeLinecap="round" strokeLinejoin="round" d="M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
              </svg>
            </div>
            {!isCompact && (
              <div className="min-w-0 leading-tight">
                <div className="text-sm font-extrabold tracking-tight text-slate-100 truncate">
                  Cliper
                </div>
                <div className="text-[10px] font-bold uppercase tracking-widest text-indigo-400">
                  Content Studio
                </div>
              </div>
            )}
          </Link>

          {isMobileDrawer ? (
            <button
              type="button"
              onClick={onCloseMobile}
              className="p-1.5 rounded-lg text-slate-400 hover:text-slate-200 hover:bg-slate-800/60 cursor-pointer"
              aria-label="Tutup menu"
            >
              <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24" strokeWidth="2">
                <path strokeLinecap="round" strokeLinejoin="round" d="M6 18L18 6M6 6l12 12" />
              </svg>
            </button>
          ) : (
            !isCompact && (
              <button
                type="button"
                onClick={onToggleCollapse}
                title="Ciutkan Sidebar"
                className="p-1.5 rounded-lg text-slate-500 hover:text-slate-200 hover:bg-slate-800/60 transition-colors cursor-pointer"
              >
                <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24" strokeWidth="2">
                  <path strokeLinecap="round" strokeLinejoin="round" d="M15.75 19.5L8.25 12l7.5-7.5" />
                </svg>
              </button>
            )
          )}
        </div>

        {/* Expand button when collapsed on desktop */}
        {isCompact && (
          <div className="px-2 pt-2.5 flex justify-center">
            <button
              type="button"
              onClick={onToggleCollapse}
              title="Perlebar Sidebar"
              className="w-full py-1.5 rounded-lg text-slate-500 hover:text-slate-200 hover:bg-slate-800/60 flex items-center justify-center transition-colors cursor-pointer"
            >
              <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24" strokeWidth="2">
                <path strokeLinecap="round" strokeLinejoin="round" d="M8.25 4.5l7.5 7.5-7.5 7.5" />
              </svg>
            </button>
          </div>
        )}

        {/* Active Workspace Switcher */}
        <div className={`relative ${isCompact ? 'px-2 pt-3 pb-2' : 'px-3 pt-4 pb-3'} shrink-0`} ref={wsMenuRef}>
          <button
            type="button"
            onClick={() => setShowWsMenu((v) => !v)}
            title={activeBrand ? `Workspace Aktif: ${activeBrand.name}` : 'Semua Workspace'}
            className={`w-full flex items-center ${isCompact ? 'justify-center p-2' : 'justify-between px-3 py-2.5'} rounded-xl border transition-all cursor-pointer ${
              activeBrand
                ? 'bg-indigo-500/10 border-indigo-500/30 text-indigo-300 hover:bg-indigo-500/15'
                : 'bg-slate-950/60 border-slate-800 text-slate-300 hover:border-slate-700'
            }`}
          >
            <div className="flex items-center gap-2.5 min-w-0">
              {activeBrand?.logoUrl ? (
                <img
                  src={activeBrand.logoUrl}
                  alt={activeBrand.name}
                  className="w-7 h-7 rounded-lg object-cover border border-indigo-400/40 shrink-0"
                />
              ) : (
                <div className="w-7 h-7 rounded-lg bg-indigo-500/20 text-indigo-300 flex items-center justify-center text-xs font-extrabold shrink-0">
                  {activeBrand ? activeBrand.name.slice(0, 1).toUpperCase() : 'W'}
                </div>
              )}
              {!isCompact && (
                <div className="text-left min-w-0">
                  <div className="text-xs font-bold text-slate-100 truncate">
                    {activeBrand ? activeBrand.name : 'Semua Workspace'}
                  </div>
                  <div className="text-[10px] text-slate-500 truncate">
                    {activeBrand
                      ? `${BRAND_TYPE_SHORT[activeBrand.brandType] || 'Brand'} • ${activeBrand.accountCount || 0} akun`
                      : `${brands.length} workspace tersedia`}
                  </div>
                </div>
              )}
            </div>
            {!isCompact && (
              <svg className={`w-3.5 h-3.5 text-slate-400 transition-transform shrink-0 ${showWsMenu ? 'rotate-180' : ''}`} fill="none" stroke="currentColor" viewBox="0 0 24 24" strokeWidth="2.5">
                <path strokeLinecap="round" strokeLinejoin="round" d="M19 9l-7 7-7-7" />
              </svg>
            )}
          </button>

          {showWsMenu && (
            <div className={`absolute ${isCompact ? 'left-16 top-3 w-64' : 'left-3 right-3 top-full mt-1.5'} bg-slate-900 border border-slate-700 rounded-xl p-1.5 shadow-2xl z-50 space-y-1`}>
              <button
                type="button"
                onClick={() => { setActiveBrandId(''); setShowWsMenu(false) }}
                className={`w-full text-left px-3 py-2 rounded-lg text-xs flex items-center justify-between transition-colors cursor-pointer ${
                  !activeBrandId
                    ? 'bg-indigo-600/20 text-indigo-300 font-bold'
                    : 'text-slate-300 hover:bg-slate-800/70'
                }`}
              >
                <span>Semua Workspace (Global)</span>
                {!activeBrandId && <span className="text-[10px]">✓</span>}
              </button>

              {brands.length > 0 && <div className="border-t border-slate-800 my-1" />}

              <div className="max-h-56 overflow-y-auto space-y-0.5">
                {brands.map((b) => (
                  <button
                    key={b.id}
                    type="button"
                    onClick={() => { setActiveBrandId(b.id); setShowWsMenu(false) }}
                    className={`w-full text-left px-3 py-2 rounded-lg text-xs flex items-center justify-between gap-2 transition-colors cursor-pointer ${
                      activeBrandId === b.id
                        ? 'bg-indigo-600/20 text-indigo-300 font-bold'
                        : 'text-slate-300 hover:bg-slate-800/70'
                    }`}
                  >
                    <div className="flex items-center gap-2 min-w-0">
                      {b.logoUrl ? (
                        <img src={b.logoUrl} alt={b.name} className="w-4 h-4 rounded object-cover shrink-0" />
                      ) : (
                        <span className="w-4 h-4 rounded bg-slate-800 flex items-center justify-center text-[9px] font-bold shrink-0">
                          {b.name.slice(0, 1).toUpperCase()}
                        </span>
                      )}
                      <span className="truncate">{b.name}</span>
                    </div>
                    <span className="text-[9px] px-1.5 py-0.5 rounded bg-slate-800 text-slate-400 shrink-0">
                      {BRAND_TYPE_SHORT[b.brandType] || 'Brand'}
                    </span>
                  </button>
                ))}
              </div>

              <div className="border-t border-slate-800 my-1" />
              <Link
                to="/workspace"
                onClick={() => { setShowWsMenu(false); isMobileDrawer && onCloseMobile?.() }}
                className="block w-full text-center px-3 py-1.5 rounded-lg text-[11px] font-bold text-indigo-300 hover:bg-indigo-500/15 transition-colors"
              >
                + Kelola / Tambah Workspace
              </Link>
            </div>
          )}
        </div>

        {/* Grouped Navigation */}
        <nav className="flex-1 overflow-y-auto px-2.5 py-2 space-y-5">
          {NAV_GROUPS.map((group) => (
            <div key={group.label} className="space-y-1">
              {!isCompact && (
                <div className="px-3 pb-1 text-[10px] font-bold uppercase tracking-widest text-slate-500">
                  {group.label}
                </div>
              )}
              {group.items.map((item) => {
                const active = isRouteActive(item.to)
                return (
                  <Link
                    key={item.to}
                    to={item.to}
                    title={isCompact ? item.label : undefined}
                    onClick={() => isMobileDrawer && onCloseMobile?.()}
                    className={`flex items-center ${isCompact ? 'justify-center px-2 py-2.5' : 'justify-between px-3 py-2.5'} rounded-xl text-xs font-semibold transition-all border ${
                      active
                        ? 'bg-indigo-600/15 border-indigo-500/35 text-indigo-300 shadow-sm'
                        : 'border-transparent text-slate-400 hover:text-slate-100 hover:bg-slate-800/50'
                    }`}
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <span className={`shrink-0 ${active ? 'text-indigo-400' : 'text-slate-500'}`}>
                        {item.icon}
                      </span>
                      {!isCompact && <span className="truncate">{item.label}</span>}
                    </div>

                    {!isCompact && item.badgeType === 'schedule' && pendingScheduleCount > 0 && (
                      <span className="px-1.5 py-0.5 rounded-full text-[10px] font-bold bg-emerald-500/15 text-emerald-300 border border-emerald-500/30">
                        {pendingScheduleCount}
                      </span>
                    )}

                    {!isCompact && item.badgeType === 'api' && (
                      <span
                        className={`w-2 h-2 rounded-full shrink-0 ${hasCoreApiKey ? 'bg-emerald-400' : 'bg-amber-400 animate-pulse'}`}
                        title={hasCoreApiKey ? 'API AI Dasar Siap' : 'Perlu Setup API AI Dasar'}
                      />
                    )}
                  </Link>
                )
              })}
            </div>
          ))}
        </nav>

        {/* Bottom Theme Switcher & Attribution */}
        <div className={`p-3 border-t border-slate-800/80 shrink-0 space-y-2.5 ${isCompact ? 'flex flex-col items-center' : ''}`}>
          {isCompact ? (
            <button
              type="button"
              onClick={toggleTheme}
              title={theme === 'dark' ? 'Beralih ke Mode Terang' : 'Beralih ke Mode Gelap'}
              className="w-10 h-10 rounded-xl border border-slate-800 bg-slate-950/60 hover:bg-slate-800/60 text-slate-300 flex items-center justify-center transition-colors cursor-pointer"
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
          ) : (
            <div className="grid grid-cols-2 gap-1 p-1 rounded-xl bg-slate-950/80 border border-slate-800">
              <button
                type="button"
                onClick={() => setTheme('dark')}
                className={`py-1.5 px-2 rounded-lg text-[11px] font-bold flex items-center justify-center gap-1.5 transition-all cursor-pointer ${
                  theme === 'dark'
                    ? 'bg-indigo-600 text-white shadow-sm'
                    : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                <svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24" strokeWidth="2">
                  <path strokeLinecap="round" strokeLinejoin="round" d="M21.752 15.002A9.718 9.718 0 0118 15.75c-5.385 0-9.75-4.365-9.75-9.75 0-1.33.266-2.597.748-3.752A9.753 9.753 0 003 11.25C3 16.635 7.365 21 12.75 21a9.753 9.753 0 009.002-5.998z" />
                </svg>
                Gelap
              </button>
              <button
                type="button"
                onClick={() => setTheme('light')}
                className={`py-1.5 px-2 rounded-lg text-[11px] font-bold flex items-center justify-center gap-1.5 transition-all cursor-pointer ${
                  theme === 'light'
                    ? 'bg-indigo-600 text-white shadow-sm'
                    : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                <svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24" strokeWidth="2">
                  <path strokeLinecap="round" strokeLinejoin="round" d="M12 3v2.25m6.364.386l-1.591 1.591M21 12h-2.25m-.386 6.364l-1.591-1.591M12 18.75V21m-4.773-4.227l-1.591 1.591M5.25 12H3m4.227-4.773L5.636 5.636M15.75 12a3.75 3.75 0 11-7.5 0 3.75 3.75 0 017.5 0z" />
                </svg>
                Terang
              </button>
            </div>
          )}

          {!isCompact && (
            <a
              href="https://github.com/Arieumarella"
              target="_blank"
              rel="noopener noreferrer"
              className="flex items-center justify-between px-2 py-1 text-[10px] font-medium text-slate-500 hover:text-slate-300 transition-colors"
            >
              <span>Cliper Omnichannel Studio</span>
              <span>by Ari Umarella</span>
            </a>
          )}
        </div>
      </div>
    )
  }

  return (
    <>
      {/* Desktop Sticky Sidebar */}
      <aside className={`hidden lg:flex lg:flex-col lg:sticky lg:top-0 lg:h-screen shrink-0 transition-all duration-200 z-30 ${collapsed ? 'w-20' : 'w-64'}`}>
        {sidebarContent(false)}
      </aside>

      {/* Mobile Slide-Over Drawer */}
      {mobileOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div
            className="fixed inset-0 bg-black/60 backdrop-blur-xs"
            onClick={onCloseMobile}
          />
          <aside className="relative w-72 max-w-[85vw] h-full z-10 shadow-2xl">
            {sidebarContent(true)}
          </aside>
        </div>
      )}
    </>
  )
}
