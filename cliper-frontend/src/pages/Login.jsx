import { useState } from 'react'
import { Navigate, useNavigate, useLocation } from 'react-router-dom'
import { useAuth } from '../context/AuthContext'
import { useTheme } from '../context/ThemeContext'

export default function Login() {
  const { user, needsSetup, loading, login, setup } = useAuth()
  const { theme, toggleTheme } = useTheme()
  const navigate = useNavigate()
  const location = useLocation()
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [confirm, setConfirm] = useState('')
  const [name, setName] = useState('')
  const [error, setError] = useState('')
  const [submitting, setSubmitting] = useState(false)

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-slate-950 text-slate-400 text-sm">
        Memuat...
      </div>
    )
  }

  if (user) {
    const to = location.state?.from || '/'
    return <Navigate to={to} replace />
  }

  const isSetup = needsSetup

  const handleSubmit = async (e) => {
    e.preventDefault()
    setError('')
    if (isSetup && password !== confirm) {
      setError('Konfirmasi password tidak cocok')
      return
    }
    if (password.length < 8) {
      setError('Password minimal 8 karakter')
      return
    }

    setSubmitting(true)
    try {
      if (isSetup) {
        await setup(email.trim(), password, name.trim() || 'Admin')
      } else {
        await login(email.trim(), password)
      }
      navigate(location.state?.from || '/', { replace: true })
    } catch (err) {
      setError(err?.response?.data?.error || err.message || 'Gagal memproses permintaan')
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <div className="min-h-screen flex items-center justify-center px-4 relative" style={{ backgroundColor: 'var(--app-bg, #020617)' }}>
      <button
        type="button"
        onClick={toggleTheme}
        className="absolute top-5 right-5 p-2 rounded-xl border border-slate-800 bg-slate-900/70 hover:bg-slate-800 text-slate-300 cursor-pointer"
        title={theme === 'dark' ? 'Mode Terang' : 'Mode Gelap'}
      >
        {theme === 'dark' ? '☀' : '☾'}
      </button>

      <div className="w-full max-w-md rounded-3xl bg-slate-900/70 border border-slate-800 p-7 sm:p-9 shadow-2xl space-y-6">
        <div className="space-y-2 text-center">
          <div className="w-12 h-12 mx-auto rounded-2xl bg-indigo-600/20 border border-indigo-500/30 flex items-center justify-center text-indigo-300 text-xl font-black">
            C
          </div>
          <h1 className="text-xl font-extrabold text-slate-100">
            {isSetup ? 'Setup Admin Pertama' : 'Masuk ke Cliper Studio'}
          </h1>
          <p className="text-xs text-slate-400">
            {isSetup
              ? 'Belum ada akun. Buat akun admin pertama untuk mengamankan sistem.'
              : 'Gunakan akun yang diberikan admin workspace Anda.'}
          </p>
        </div>

        <form onSubmit={handleSubmit} className="space-y-3.5">
          {isSetup && (
            <div className="space-y-1.5">
              <label className="block text-[10px] font-bold text-slate-400 uppercase tracking-wider">Nama</label>
              <input
                type="text"
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="Nama admin"
                className="w-full px-3.5 py-2.5 bg-slate-950 border border-slate-800 rounded-xl text-xs text-slate-100 placeholder:text-slate-600 focus:outline-none focus:border-indigo-500"
              />
            </div>
          )}

          <div className="space-y-1.5">
            <label className="block text-[10px] font-bold text-slate-400 uppercase tracking-wider">Email</label>
            <input
              type="email"
              required
              autoComplete="username"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="admin@example.com"
              className="w-full px-3.5 py-2.5 bg-slate-950 border border-slate-800 rounded-xl text-xs text-slate-100 placeholder:text-slate-600 focus:outline-none focus:border-indigo-500"
            />
          </div>

          <div className="space-y-1.5">
            <label className="block text-[10px] font-bold text-slate-400 uppercase tracking-wider">Password</label>
            <input
              type="password"
              required
              autoComplete={isSetup ? 'new-password' : 'current-password'}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="Minimal 8 karakter"
              className="w-full px-3.5 py-2.5 bg-slate-950 border border-slate-800 rounded-xl text-xs text-slate-100 placeholder:text-slate-600 focus:outline-none focus:border-indigo-500"
            />
          </div>

          {isSetup && (
            <div className="space-y-1.5">
              <label className="block text-[10px] font-bold text-slate-400 uppercase tracking-wider">Konfirmasi Password</label>
              <input
                type="password"
                required
                autoComplete="new-password"
                value={confirm}
                onChange={(e) => setConfirm(e.target.value)}
                placeholder="Ulangi password"
                className="w-full px-3.5 py-2.5 bg-slate-950 border border-slate-800 rounded-xl text-xs text-slate-100 placeholder:text-slate-600 focus:outline-none focus:border-indigo-500"
              />
            </div>
          )}

          {error && (
            <div className="px-3 py-2 rounded-xl text-xs border bg-red-500/10 border-red-500/30 text-red-300">
              {error}
            </div>
          )}

          <button
            type="submit"
            disabled={submitting}
            className="w-full py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-500 disabled:opacity-50 text-white text-xs font-bold transition-colors cursor-pointer"
          >
            {submitting ? 'Memproses...' : isSetup ? 'Buat Akun Admin' : 'Masuk'}
          </button>
        </form>

        <p className="text-[10px] text-center text-slate-500 leading-relaxed">
          Tidak ada pendaftaran publik. Akun tambahan dibuat oleh admin dari menu Pengaturan.
        </p>
        <p className="text-[10px] text-center text-slate-600 uppercase tracking-wider">
          Created by Arie Umarella
        </p>
      </div>
    </div>
  )
}
