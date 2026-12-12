import { useState, useEffect } from 'react'
import { useLocation } from 'react-router-dom'
import Sidebar from './Sidebar'
import Topbar from './Topbar'
import { useBrands } from '../../context/BrandContext'
import {
  getPublishSchedules,
  getOpenaiKey,
  getDeepseekKey,
  getGroqKey,
} from '../../services/api'

export default function Layout({ children }) {
  const { activeBrandId } = useBrands()
  const location = useLocation()
  const [collapsed, setCollapsed] = useState(() => {
    try {
      return localStorage.getItem('cliper_sidebar_collapsed') === 'true'
    } catch {
      return false
    }
  })
  const [mobileOpen, setMobileOpen] = useState(false)
  const [pendingScheduleCount, setPendingScheduleCount] = useState(0)
  const [, setKeyTick] = useState(0)

  const hasCoreApiKey = Boolean(getDeepseekKey() || getOpenaiKey() || getGroqKey())

  useEffect(() => {
    const onKeysUpdated = () => setKeyTick((t) => t + 1)
    window.addEventListener('cliper-keys-updated', onKeysUpdated)
    return () => window.removeEventListener('cliper-keys-updated', onKeysUpdated)
  }, [])

  useEffect(() => {
    let active = true
    getPublishSchedules({ brandId: activeBrandId || 'all' })
      .then((res) => {
        if (!active) return
        const stats = res.data?.stats || {}
        setPendingScheduleCount(Number(stats.scheduled || 0) + Number(stats.assistedReady || 0))
      })
      .catch(() => {
        // silent fallback if backend offline
      })
    return () => { active = false }
  }, [activeBrandId, location.pathname])

  const handleToggleCollapse = () => {
    setCollapsed((prev) => {
      const next = !prev
      try {
        localStorage.setItem('cliper_sidebar_collapsed', String(next))
      } catch {
        // ignore storage errors
      }
      return next
    })
  }

  return (
    <div className="min-h-screen flex">
      <Sidebar
        collapsed={collapsed}
        onToggleCollapse={handleToggleCollapse}
        mobileOpen={mobileOpen}
        onCloseMobile={() => setMobileOpen(false)}
        pendingScheduleCount={pendingScheduleCount}
        hasCoreApiKey={hasCoreApiKey}
      />

      <div className="flex-1 min-w-0 flex flex-col min-h-screen">
        <Topbar
          onOpenMobile={() => setMobileOpen(true)}
          hasCoreApiKey={hasCoreApiKey}
        />

        <main className="flex-1 w-full max-w-[1400px] mx-auto px-4 sm:px-6 lg:px-8 py-6">
          {children}
        </main>

        <footer className="border-t border-slate-800/70 py-4 px-6 text-center text-[10px] uppercase tracking-wider text-slate-500">
          &copy; {new Date().getFullYear()} Cliper Studio &middot; DeepSeek, FFmpeg, Multi-Engine AI Video &amp; Omnichannel Scheduler
        </footer>
      </div>
    </div>
  )
}
