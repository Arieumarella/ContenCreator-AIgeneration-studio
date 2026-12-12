/* eslint-disable react-refresh/only-export-components */
import { createContext, useContext, useState, useEffect, useCallback } from 'react'
import {
  getSessionBootstrap,
  getCurrentUser,
  login as apiLogin,
  setupAdmin,
  logout as apiLogout,
  setApiUser,
  clearApiUser,
} from '../services/api'

const AuthContext = createContext(null)

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null)
  const [needsSetup, setNeedsSetup] = useState(false)
  const [loading, setLoading] = useState(true)

  const applyUser = useCallback((nextUser) => {
    setUser(nextUser || null)
    if (nextUser?.id) setApiUser(nextUser.id)
    else clearApiUser()
  }, [])

  const refresh = useCallback(async () => {
    try {
      const boot = await getSessionBootstrap()
      if (boot.data?.needsSetup) {
        setNeedsSetup(true)
        applyUser(null)
        return
      }
      setNeedsSetup(false)
      const me = await getCurrentUser()
      applyUser(me.data?.user || null)
    } catch {
      applyUser(null)
    } finally {
      setLoading(false)
    }
  }, [applyUser])

  useEffect(() => {
    let active = true
    ;(async () => {
      try {
        const boot = await getSessionBootstrap()
        if (!active) return
        if (boot.data?.needsSetup) {
          setNeedsSetup(true)
          applyUser(null)
          return
        }
        setNeedsSetup(false)
        const me = await getCurrentUser()
        if (active) applyUser(me.data?.user || null)
      } catch {
        if (active) applyUser(null)
      } finally {
        if (active) setLoading(false)
      }
    })()
    const onUnauthorized = () => applyUser(null)
    window.addEventListener('cliper-unauthorized', onUnauthorized)
    return () => {
      active = false
      window.removeEventListener('cliper-unauthorized', onUnauthorized)
    }
  }, [applyUser])

  const login = useCallback(async (email, password) => {
    const res = await apiLogin(email, password)
    setNeedsSetup(false)
    applyUser(res.data?.user || null)
    return res.data?.user
  }, [applyUser])

  const setup = useCallback(async (email, password, name) => {
    const res = await setupAdmin(email, password, name)
    setNeedsSetup(false)
    applyUser(res.data?.user || null)
    return res.data?.user
  }, [applyUser])

  const logout = useCallback(async () => {
    try {
      await apiLogout()
    } catch {
      // ignore network errors; session may already be gone
    }
    applyUser(null)
  }, [applyUser])

  return (
    <AuthContext.Provider value={{ user, needsSetup, loading, login, setup, logout, refreshUser: refresh }}>
      {children}
    </AuthContext.Provider>
  )
}

export function useAuth() {
  const ctx = useContext(AuthContext)
  if (!ctx) throw new Error('useAuth harus digunakan di dalam AuthProvider')
  return ctx
}
