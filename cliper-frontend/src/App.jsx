import { useEffect } from 'react'
import { Routes, Route, Navigate, useNavigate, useLocation } from 'react-router-dom'
import { ThemeProvider } from './context/ThemeContext'
import { AuthProvider, useAuth } from './context/AuthContext'
import { BrandProvider } from './context/BrandContext'
import Layout from './components/Layout/Layout'
import Home from './pages/Home'
import Dashboard from './pages/Dashboard'
import WorkspaceManager from './pages/WorkspaceManager'
import StyleLibrary from './pages/StyleLibrary'
import AccountIntegration from './pages/AccountIntegration'
import UploadHistory from './pages/UploadHistory'
import PublishCalendar from './pages/PublishCalendar'
import SettingsCenter from './pages/SettingsCenter'
import VoiceStudio from './pages/VoiceStudio'
import Login from './pages/Login'

export default function App() {
  return (
    <ThemeProvider>
      <AuthProvider>
        <Routes>
          <Route path="/login" element={<Login />} />
          <Route
            path="*"
            element={
              <Protected>
                <Routes>
                  <Route path="/" element={<Home />} />
                  <Route path="/clipper" element={<Dashboard key="clipper" forcedModule="clipper" />} />
                  <Route path="/studio" element={<Dashboard key="studio" forcedModule="essay" />} />
                  <Route path="/carousel" element={<Dashboard key="carousel" forcedModule="post" />} />
                  <Route path="/workspace" element={<WorkspaceManager />} />
                  <Route path="/voices" element={<VoiceStudio />} />
                  <Route path="/styles" element={<StyleLibrary />} />
                  <Route path="/kalender" element={<PublishCalendar />} />
                  <Route path="/riwayat-upload" element={<UploadHistory />} />
                  <Route path="/integrasi" element={<AccountIntegration />} />
                  <Route path="/pengaturan" element={<SettingsCenter />} />
                  <Route path="/auth/callback" element={<AuthCallback />} />
                  <Route path="*" element={<Navigate to="/" replace />} />
                </Routes>
              </Protected>
            }
          />
        </Routes>
      </AuthProvider>
    </ThemeProvider>
  )
}

function Protected({ children }) {
  const { user, loading } = useAuth()
  const location = useLocation()

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center text-slate-400 text-sm">
        Memuat sesi...
      </div>
    )
  }

  if (!user) {
    return <Navigate to="/login" replace state={{ from: `${location.pathname}${location.search}` }} />
  }

  return (
    <BrandProvider>
      <Layout>{children}</Layout>
    </BrandProvider>
  )
}

function AuthCallback() {
  const navigate = useNavigate()
  const params = new URLSearchParams(window.location.search)
  const platform = params.get('platform') || ''
  const success = params.get('success')
  const error = params.get('error') || ''
  const brandId = params.get('brandId') || ''

  useEffect(() => {
    const timer = setTimeout(() => {
      if (brandId) {
        const next = new URLSearchParams({
          brandId,
          authSuccess: success || 'false',
          authPlatform: platform,
          ...(error ? { authError: error } : {}),
        })
        navigate(`/workspace?${next.toString()}`, { replace: true })
      } else {
        navigate('/pengaturan?tab=oauth', { replace: true })
      }
    }, 800)
    return () => clearTimeout(timer)
  }, [brandId, success, platform, error, navigate])

  return (
    <div className="flex items-center justify-center min-h-[50vh]">
      <div className="text-center space-y-4">
        <div className={`w-16 h-16 mx-auto rounded-full flex items-center justify-center ${success === 'true' ? 'bg-emerald-500/20' : 'bg-red-500/20'}`}>
          {success === 'true' ? (
            <svg className="w-8 h-8 text-emerald-400" fill="none" stroke="currentColor" viewBox="0 0 24 24" strokeWidth="2.5">
              <path strokeLinecap="round" strokeLinejoin="round" d="M5 13l4 4L19 7" />
            </svg>
          ) : (
            <svg className="w-8 h-8 text-red-400" fill="none" stroke="currentColor" viewBox="0 0 24 24" strokeWidth="2.5">
              <path strokeLinecap="round" strokeLinejoin="round" d="M6 18L18 6M6 6l12 12" />
            </svg>
          )}
        </div>
        <h2 className="text-lg font-semibold text-slate-200">
          {success === 'true' ? 'Akun berhasil ditautkan!' : 'Gagal menautkan akun'}
        </h2>
        {error && <p className="text-xs text-red-400">{error}</p>}
        <p className="text-sm text-slate-400">Mengalihkan...</p>
      </div>
    </div>
  )
}
