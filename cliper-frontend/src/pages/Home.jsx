import { useState, useEffect } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { useBrands } from '../context/BrandContext'
import {
  getJobs,
  getContentPosts,
  getPublishSchedules,
  getVideoEngines,
  getPublisherIntegrations,
  getOpenaiKey,
  getDeepseekKey,
  getGroqKey,
} from '../services/api'

function getGreeting() {
  const hour = new Date().getHours()
  if (hour < 11) return 'Selamat Pagi'
  if (hour < 15) return 'Selamat Siang'
  if (hour < 18) return 'Selamat Sore'
  return 'Selamat Malam'
}

const JOB_STATUS_META = {
  complete: { label: 'Selesai', cls: 'bg-emerald-500/15 text-emerald-300 border-emerald-500/30' },
  draft_storyboard: { label: 'Draft Storyboard', cls: 'bg-amber-500/15 text-amber-300 border-amber-500/30' },
  failed: { label: 'Gagal', cls: 'bg-red-500/15 text-red-300 border-red-500/30' },
}

const QUICK_CREATORS = [
  {
    to: '/clipper',
    badge: 'YouTube & MP4',
    title: 'Video Clipper',
    desc: 'Potong video panjang menjadi beberapa klip pendek viral lengkap dengan subtitle dinamis & thumbnail.',
    accent: 'from-indigo-500/15 to-sky-500/10 border-indigo-500/30 hover:border-indigo-400/60',
    iconBg: 'bg-indigo-500/20 text-indigo-300',
    cta: 'Buka Clipper →',
    icon: (
      <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24" strokeWidth="2">
        <path strokeLinecap="round" strokeLinejoin="round" d="M7.848 8.25l1.536.887M7.848 8.25a3 3 0 11-5.196-3 3 3 0 015.196 3zm1.536.887a2.165 2.165 0 011.083 1.839c.005.351.054.695.14 1.024M9.384 9.137l2.077 1.199M7.848 15.75l1.536-.887m-1.536.887a3 3 0 11-5.196 3 3 0 015.196-3zm1.536-.887a2.165 2.165 0 001.083-1.838c.005-.352.054-.695.14-1.025m-1.223 2.863l2.077-1.199m0-3.328a4.323 4.323 0 012.068-1.379l5.325-1.628a4.5 4.5 0 012.48-.044l.803.215-7.794 4.5m-2.882-1.664A4.331 4.331 0 0010.607 12m3.736 0l7.794 4.5-.802.215a4.5 4.5 0 01-2.48-.043l-5.326-1.629a4.324 4.324 0 01-2.068-1.379M14.343 12l-2.882 1.664" />
      </svg>
    ),
  },
  {
    to: '/studio',
    badge: 'Multi-Engine & FFmpeg',
    title: 'AI Video Studio',
    desc: 'Buat video utuh dari ide topik, dokumen PDF, foto produk, hingga render MAGI-2, Seedance 2.5, Runway & Avatar.',
    accent: 'from-purple-500/15 to-pink-500/10 border-purple-500/30 hover:border-purple-400/60',
    iconBg: 'bg-purple-500/20 text-purple-300',
    cta: 'Buka Studio AI →',
    icon: (
      <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24" strokeWidth="2">
        <path strokeLinecap="round" strokeLinejoin="round" d="M9.813 15.904L9 21l8.982-11.795m0 0L17 5l-8.982 11.795m0 0H14.5" />
      </svg>
    ),
  },
  {
    to: '/carousel',
    badge: 'Feed & Threads',
    title: 'Post & Carousel',
    desc: 'Susun Single Image atau Carousel multi-slide lengkap dengan layout tipografi & caption adaptif siap posting.',
    accent: 'from-emerald-500/15 to-cyan-500/10 border-emerald-500/30 hover:border-emerald-400/60',
    iconBg: 'bg-emerald-500/20 text-emerald-300',
    cta: 'Buat Carousel →',
    icon: (
      <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24" strokeWidth="2">
        <path strokeLinecap="round" strokeLinejoin="round" d="M2.25 15.75l5.159-5.159a2.25 2.25 0 013.182 0l5.159 5.159m-1.5-1.5l1.409-1.409a2.25 2.25 0 013.182 0l2.909 2.909m-18 3.75h16.5a1.5 1.5 0 001.5-1.5V6a1.5 1.5 0 00-1.5-1.5H3.75A1.5 1.5 0 002.25 6v12a1.5 1.5 0 001.5 1.5z" />
      </svg>
    ),
  },
]

export default function Home() {
  const { brands, activeBrand, activeBrandId } = useBrands()
  const navigate = useNavigate()

  const [jobs, setJobs] = useState([])
  const [posts, setPosts] = useState([])
  const [schedules, setSchedules] = useState([])
  const [scheduleStats, setScheduleStats] = useState({})
  const [engines, setEngines] = useState([])
  const [publishers, setPublishers] = useState([])
  const [loading, setLoading] = useState(true)
  const [projectFilter, setProjectFilter] = useState('all')

  useEffect(() => {
    let active = true
    Promise.allSettled([
      getJobs(activeBrandId || null),
      getContentPosts(activeBrandId || null),
      getPublishSchedules({ brandId: activeBrandId || 'all' }),
      getVideoEngines(),
      getPublisherIntegrations(),
    ]).then(([jobsRes, postsRes, schedRes, engRes, pubRes]) => {
      if (!active) return
      if (jobsRes.status === 'fulfilled') setJobs(jobsRes.value.data?.jobs || [])
      if (postsRes.status === 'fulfilled') setPosts(postsRes.value.data?.posts || [])
      if (schedRes.status === 'fulfilled') {
        setSchedules(schedRes.value.data?.schedules || [])
        setScheduleStats(schedRes.value.data?.stats || {})
      }
      if (engRes.status === 'fulfilled') setEngines(engRes.value.data?.engines || [])
      if (pubRes.status === 'fulfilled') setPublishers(pubRes.value.data?.integrations || [])
      setLoading(false)
    })
    return () => { active = false }
  }, [activeBrandId])

  const totalAccountsCount = activeBrand
    ? Number(activeBrand.accountCount || 0)
    : brands.reduce((sum, b) => sum + Number(b.accountCount || 0), 0)

  const hasCoreApiKey = Boolean(getDeepseekKey() || getOpenaiKey() || getGroqKey())
  const thirdPartyEnginesConfigured = engines.filter((e) => e.provider !== 'local_ffmpeg' && e.hasKey).length
  const publisherConfiguredCount = publishers.filter((p) => p.configured).length

  const readinessChecks = [
    {
      label: 'API AI Dasar (DeepSeek / OpenAI / Groq)',
      ready: hasCoreApiKey,
      hint: hasCoreApiKey ? 'Sudah tersimpan di browser' : 'Diperlukan untuk naskah & klip pintar',
      to: '/pengaturan',
    },
    {
      label: 'Workspace / Brand Kit Aktif',
      ready: brands.length > 0,
      hint: brands.length > 0 ? `${brands.length} workspace siap digunakan` : 'Buat minimal 1 Brand / Toko',
      to: '/workspace',
    },
    {
      label: 'Akun Sosmed / Kanal Publisher',
      ready: totalAccountsCount > 0 || publisherConfiguredCount > 0,
      hint: totalAccountsCount > 0 || publisherConfiguredCount > 0
        ? `${totalAccountsCount} akun brand • ${publisherConfiguredCount} kanal`
        : 'Tautkan OAuth, Webhook, Meta, atau Telegram',
      to: '/pengaturan?tab=publishers',
    },
    {
      label: 'AI Video Engine Eksternal (Opsional)',
      ready: thirdPartyEnginesConfigured > 0,
      hint: thirdPartyEnginesConfigured > 0
        ? `${thirdPartyEnginesConfigured}/6 engine berbayar aktif`
        : 'Local FFmpeg siap gratis; aktifkan MAGI-2 / Seedance jika perlu',
      to: '/styles?tab=engines',
    },
  ]

  const readyCount = readinessChecks.filter((c) => c.ready).length

  // Unified recent projects feed (jobs + posts)
  const unifiedProjects = [
    ...jobs.map((j) => {
      const category = j.type === 'essay' || j.type === 'studio' ? 'studio' : 'clipper'
      const title = j.studio_title || j.original_filename || j.source_url || 'Proyek Video'
      const route = category === 'studio' ? `/studio?job=${j.id}` : `/clipper?job=${j.id}`
      return {
        id: j.id,
        kind: category,
        kindLabel: j.type === 'studio' ? 'AI Video Studio' : j.type === 'essay' ? 'Video Esai' : 'Video Clipper',
        title,
        brandName: j.brand_name || '',
        status: j.status,
        createdAt: j.created_at,
        route,
      }
    }),
    ...posts.map((p) => ({
      id: p.id,
      kind: 'carousel',
      kindLabel: p.format === 'single_image' ? 'Single Image' : `Carousel (${p.slideCount || 5} slide)`,
      title: p.title || 'Post & Carousel',
      brandName: '',
      status: p.status,
      createdAt: p.createdAt || p.created_at,
      route: `/carousel?post=${p.id}`,
    })),
  ].sort((a, b) => new Date(b.createdAt || 0).getTime() - new Date(a.createdAt || 0).getTime())

  const filteredProjects = unifiedProjects
    .filter((item) => projectFilter === 'all' || item.kind === projectFilter)
    .slice(0, 8)

  const upcomingSchedules = schedules
    .filter((s) => s.status === 'scheduled' || s.status === 'assisted_ready')
    .slice(0, 4)

  const completedVideoCount = jobs.filter((j) => j.status === 'complete').length
  const completedPostCount = posts.filter((p) => p.status === 'complete').length
  const queuedPublishCount = Number(scheduleStats.scheduled || 0) + Number(scheduleStats.assistedReady || 0)

  return (
    <div className="space-y-6">
      {/* Hero Welcome Command Center */}
      <section className="rounded-3xl bg-slate-900/70 border border-slate-800 p-6 sm:p-7 shadow-xl relative overflow-hidden">
        <div className="absolute -top-24 -right-24 w-64 h-64 rounded-full bg-indigo-500/10 blur-3xl pointer-events-none" />
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-5 relative">
          <div className="space-y-2 max-w-2xl">
            <div className="inline-flex flex-wrap items-center gap-2">
              <span className="px-2.5 py-1 rounded-full text-[11px] font-bold bg-indigo-500/15 border border-indigo-500/30 text-indigo-300">
                {getGreeting()} • Cliper Studio
              </span>
              {activeBrand ? (
                <span className="px-2.5 py-1 rounded-full text-[11px] font-semibold bg-emerald-500/15 border border-emerald-500/30 text-emerald-300">
                  Workspace: {activeBrand.name}
                </span>
              ) : (
                <span className="px-2.5 py-1 rounded-full text-[11px] font-semibold bg-slate-800 border border-slate-700 text-slate-300">
                  Tampilan Semua Workspace
                </span>
              )}
            </div>

            <h2 className="text-xl sm:text-2xl font-extrabold tracking-tight text-slate-100">
              Produksi video pendek, video AI, dan carousel siap publish dari satu layar.
            </h2>
            <p className="text-xs sm:text-sm text-slate-400 leading-relaxed">
              Pilih modul produksi di bawah, lanjutkan proyek terakhir dalam 1 klik, atau pantau jadwal tayang anti-shadowban across semua akun sosial Anda.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5 shrink-0">
            <Link
              to="/studio"
              className="px-4 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-bold shadow-lg shadow-indigo-600/25 transition-all"
            >
              + Buat Video AI Baru
            </Link>
            <Link
              to="/workspace"
              className="px-4 py-2.5 rounded-xl bg-slate-800/80 hover:bg-slate-800 border border-slate-700 text-slate-200 text-xs font-semibold transition-all"
            >
              Kelola Workspace
            </Link>
          </div>
        </div>
      </section>

      {/* 3 Quick Creator Cards */}
      <section className="space-y-3">
        <div className="flex items-center justify-between">
          <h3 className="text-xs font-extrabold uppercase tracking-widest text-slate-400">
            Mau buat konten apa hari ini?
          </h3>
          <Link to="/styles" className="text-xs font-semibold text-indigo-400 hover:underline">
            Lihat Preset Style →
          </Link>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          {QUICK_CREATORS.map((card) => (
            <Link
              key={card.to}
              to={card.to}
              className={`group rounded-2xl bg-gradient-to-br ${card.accent} border p-5 flex flex-col justify-between gap-4 transition-all hover:-translate-y-0.5 shadow-md`}
            >
              <div className="space-y-3">
                <div className="flex items-center justify-between">
                  <div className={`w-10 h-10 rounded-xl flex items-center justify-center ${card.iconBg}`}>
                    {card.icon}
                  </div>
                  <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-slate-900/80 border border-slate-700/80 text-slate-300">
                    {card.badge}
                  </span>
                </div>
                <div>
                  <h4 className="text-base font-extrabold text-slate-100 group-hover:text-indigo-300 transition-colors">
                    {card.title}
                  </h4>
                  <p className="text-xs text-slate-400 mt-1 leading-relaxed">
                    {card.desc}
                  </p>
                </div>
              </div>
              <div className="text-xs font-bold text-indigo-300 group-hover:translate-x-0.5 transition-transform">
                {card.cta}
              </div>
            </Link>
          ))}
        </div>
      </section>

      {/* 4 KPI Summary Cards */}
      <section className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="rounded-2xl bg-slate-900/65 border border-slate-800 p-4 space-y-1">
          <div className="text-[11px] font-semibold text-slate-400">Proyek Video</div>
          <div className="text-2xl font-extrabold text-slate-100">{jobs.length}</div>
          <div className="text-[11px] text-emerald-400 font-medium">{completedVideoCount} selesai dirender</div>
        </div>

        <div className="rounded-2xl bg-slate-900/65 border border-slate-800 p-4 space-y-1">
          <div className="text-[11px] font-semibold text-slate-400">Post &amp; Carousel</div>
          <div className="text-2xl font-extrabold text-slate-100">{posts.length}</div>
          <div className="text-[11px] text-sky-400 font-medium">{completedPostCount} siap publish</div>
        </div>

        <Link
          to="/kalender"
          className="rounded-2xl bg-slate-900/65 border border-slate-800 hover:border-emerald-500/40 p-4 space-y-1 transition-colors"
        >
          <div className="text-[11px] font-semibold text-slate-400">Antrean Publish</div>
          <div className="text-2xl font-extrabold text-emerald-300">{queuedPublishCount}</div>
          <div className="text-[11px] text-slate-400 font-medium">
            {scheduleStats.published || 0} sudah terkirim
          </div>
        </Link>

        <Link
          to="/workspace"
          className="rounded-2xl bg-slate-900/65 border border-slate-800 hover:border-indigo-500/40 p-4 space-y-1 transition-colors"
        >
          <div className="text-[11px] font-semibold text-slate-400">Workspace &amp; Akun</div>
          <div className="text-2xl font-extrabold text-indigo-300">{brands.length}</div>
          <div className="text-[11px] text-slate-400 font-medium">{totalAccountsCount} akun sosmed &amp; toko</div>
        </Link>
      </section>

      {/* Main 2-Column Area: Recent Projects + Upcoming Queue & Readiness */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6 items-start">
        {/* Left: Recent Projects */}
        <section className="lg:col-span-2 rounded-2xl bg-slate-900/65 border border-slate-800 p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-800 pb-3">
            <div>
              <h3 className="text-sm font-extrabold text-slate-100">Proyek Terakhir</h3>
              <p className="text-[11px] text-slate-400">Klik proyek untuk langsung membuka editor, hasil render, atau publikasi.</p>
            </div>

            <div className="flex flex-wrap gap-1.5">
              {[
                { key: 'all', label: 'Semua' },
                { key: 'clipper', label: 'Clipper' },
                { key: 'studio', label: 'Studio AI' },
                { key: 'carousel', label: 'Carousel' },
              ].map((tab) => (
                <button
                  key={tab.key}
                  type="button"
                  onClick={() => setProjectFilter(tab.key)}
                  className={`px-2.5 py-1 rounded-lg text-[11px] font-bold transition-colors cursor-pointer ${
                    projectFilter === tab.key
                      ? 'bg-indigo-600 text-white'
                      : 'bg-slate-800/70 text-slate-400 hover:text-slate-200'
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>
          </div>

          {loading ? (
            <div className="py-10 text-center text-xs text-slate-500">Memuat riwayat proyek...</div>
          ) : filteredProjects.length === 0 ? (
            <div className="py-12 text-center space-y-3 border border-dashed border-slate-800 rounded-2xl">
              <p className="text-sm font-semibold text-slate-300">Belum ada proyek di filter ini.</p>
              <p className="text-xs text-slate-500 max-w-md mx-auto">
                Mulai buat klip dari video YouTube, video AI di Studio, atau desain Carousel pertama Anda.
              </p>
              <div className="pt-1 flex justify-center gap-2">
                <Link to="/clipper" className="px-3.5 py-1.5 rounded-lg bg-slate-800 text-xs font-semibold text-slate-200 hover:bg-slate-700">
                  Mulai Video Clipper
                </Link>
                <Link to="/studio" className="px-3.5 py-1.5 rounded-lg bg-indigo-600 text-xs font-bold text-white hover:bg-indigo-500">
                  Mulai AI Studio
                </Link>
              </div>
            </div>
          ) : (
            <div className="space-y-2.5">
              {filteredProjects.map((item) => {
                const stMeta = JOB_STATUS_META[item.status] || {
                  label: item.status || 'Proses',
                  cls: 'bg-indigo-500/15 text-indigo-300 border-indigo-500/30',
                }
                return (
                  <div
                    key={`${item.kind}-${item.id}`}
                    onClick={() => navigate(item.route)}
                    className="p-3.5 rounded-xl bg-slate-950/55 border border-slate-800/90 hover:border-indigo-500/40 transition-all cursor-pointer flex items-center justify-between gap-3 group"
                  >
                    <div className="min-w-0 space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="px-2 py-0.5 rounded-md text-[10px] font-bold bg-slate-800 text-slate-300">
                          {item.kindLabel}
                        </span>
                        <span className={`px-2 py-0.5 rounded-md text-[10px] font-bold border ${stMeta.cls}`}>
                          {stMeta.label}
                        </span>
                        {item.brandName && (
                          <span className="text-[10px] font-semibold text-indigo-400">
                            • {item.brandName}
                          </span>
                        )}
                      </div>
                      <div className="text-xs sm:text-sm font-bold text-slate-100 truncate group-hover:text-indigo-300 transition-colors">
                        {item.title}
                      </div>
                      <div className="text-[10px] text-slate-500">
                        {item.createdAt
                          ? new Date(item.createdAt).toLocaleString('id-ID', {
                              day: '2-digit',
                              month: 'short',
                              hour: '2-digit',
                              minute: '2-digit',
                            })
                          : '-'}
                      </div>
                    </div>

                    <span className="px-3 py-1.5 rounded-lg bg-slate-800/80 group-hover:bg-indigo-600 text-slate-300 group-hover:text-white text-[11px] font-bold transition-colors shrink-0">
                      Buka →
                    </span>
                  </div>
                )
              })}
            </div>
          )}
        </section>

        {/* Right: Upcoming Schedules + System Readiness */}
        <div className="lg:col-span-1 space-y-6">
          {/* Upcoming Schedules */}
          <section className="rounded-2xl bg-slate-900/65 border border-slate-800 p-5 space-y-4">
            <div className="flex items-center justify-between border-b border-slate-800 pb-3">
              <h3 className="text-sm font-extrabold text-slate-100">Jadwal Terdekat</h3>
              <Link to="/kalender" className="text-[11px] font-bold text-emerald-400 hover:underline">
                Kalender →
              </Link>
            </div>

            {upcomingSchedules.length === 0 ? (
              <div className="py-6 text-center space-y-2">
                <p className="text-xs text-slate-500">Belum ada antrean tayang terjadwal.</p>
                <Link
                  to="/kalender"
                  className="inline-block px-3 py-1.5 rounded-lg bg-emerald-600/20 border border-emerald-500/30 text-[11px] font-bold text-emerald-300"
                >
                  Atur Jadwal Publish
                </Link>
              </div>
            ) : (
              <div className="space-y-2.5">
                {upcomingSchedules.map((sch) => (
                  <Link
                    key={sch.id}
                    to="/kalender"
                    className="block p-3 rounded-xl bg-slate-950/55 border border-slate-800/90 hover:border-emerald-500/40 transition-colors space-y-1"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="px-2 py-0.5 rounded text-[10px] font-bold uppercase bg-indigo-500/15 text-indigo-300">
                        {sch.platform}
                      </span>
                      <span className="text-[10px] text-slate-400">
                        {new Date(sch.scheduledAt).toLocaleString('id-ID', {
                          day: '2-digit',
                          month: 'short',
                          hour: '2-digit',
                          minute: '2-digit',
                        })}
                      </span>
                    </div>
                    <div className="text-xs font-bold text-slate-200 truncate">
                      {sch.title || sch.contentLabel || 'Konten Terjadwal'}
                    </div>
                    <div className="text-[10px] text-slate-500 truncate">
                      {sch.accountName || sch.publisherChannel}
                    </div>
                  </Link>
                ))}
              </div>
            )}
          </section>

          {/* Studio Readiness Checklist */}
          <section className="rounded-2xl bg-slate-900/65 border border-slate-800 p-5 space-y-4">
            <div className="flex items-center justify-between">
              <div>
                <h3 className="text-sm font-extrabold text-slate-100">Kesiapan Studio</h3>
                <p className="text-[11px] text-slate-400">Checklist konfigurasi agar fitur optimal.</p>
              </div>
              <span className="px-2.5 py-1 rounded-full text-[11px] font-extrabold bg-indigo-500/15 text-indigo-300 border border-indigo-500/30">
                {readyCount}/{readinessChecks.length}
              </span>
            </div>

            <div className="w-full h-1.5 bg-slate-800 rounded-full overflow-hidden">
              <div
                className="h-full bg-gradient-to-r from-indigo-500 to-emerald-500 rounded-full transition-all duration-300"
                style={{ width: `${Math.round((readyCount / readinessChecks.length) * 100)}%` }}
              />
            </div>

            <div className="space-y-2">
              {readinessChecks.map((chk) => (
                <Link
                  key={chk.label}
                  to={chk.to}
                  className="flex items-start gap-2.5 p-2.5 rounded-xl bg-slate-950/50 border border-slate-800/80 hover:border-indigo-500/40 transition-colors"
                >
                  <span
                    className={`mt-0.5 w-4 h-4 rounded-full flex items-center justify-center text-[10px] font-bold shrink-0 ${
                      chk.ready
                        ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/40'
                        : 'bg-amber-500/20 text-amber-300 border border-amber-500/40'
                    }`}
                  >
                    {chk.ready ? '✓' : '!'}
                  </span>
                  <div className="min-w-0">
                    <div className="text-xs font-bold text-slate-200 leading-snug">{chk.label}</div>
                    <div className="text-[10px] text-slate-400 mt-0.5">{chk.hint}</div>
                  </div>
                </Link>
              ))}
            </div>
          </section>
        </div>
      </div>
    </div>
  )
}
