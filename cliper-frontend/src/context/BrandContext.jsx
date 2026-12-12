/* eslint-disable react-refresh/only-export-components */
import { createContext, useContext, useState, useEffect, useCallback } from 'react'
import { getBrands } from '../services/api'
import { useAuth } from './AuthContext'

const BrandContext = createContext(null)

export function BrandProvider({ children }) {
  const { user } = useAuth()
  const brandStorageKey = user?.id ? `cliper:${user.id}:activeBrandId` : 'cliper_activeBrandId'
  const [brands, setBrands] = useState([])
  const [activeBrandId, setActiveBrandIdState] = useState(() => localStorage.getItem(brandStorageKey) || '')
  const [loading, setLoading] = useState(true)

  const refreshBrands = useCallback(async () => {
    if (!user) {
      setBrands([])
      setLoading(false)
      return
    }
    try {
      const res = await getBrands()
      const list = res.data.brands || []
      setBrands(list)
      setActiveBrandIdState((currentId) => {
        if (currentId && !list.some((b) => b.id === currentId)) {
          localStorage.removeItem(brandStorageKey)
          return ''
        }
        return currentId
      })
    } catch (err) {
      console.error('Gagal mengambil daftar workspace:', err)
    } finally {
      setLoading(false)
    }
  }, [user, brandStorageKey])

  useEffect(() => {
    if (!user) return undefined
    let active = true
    const storedId = localStorage.getItem(brandStorageKey) || ''
    Promise.resolve()
      .then(() => {
        if (!active) return null
        setActiveBrandIdState(storedId)
        return getBrands()
      })
      .then((res) => {
        if (!active || !res) return
        const list = res.data.brands || []
        setBrands(list)
        setActiveBrandIdState((currentId) => {
          if (currentId && !list.some((b) => b.id === currentId)) {
            localStorage.removeItem(brandStorageKey)
            return ''
          }
          return currentId
        })
      })
      .catch((err) => {
        console.error('Gagal mengambil daftar workspace:', err)
      })
      .finally(() => {
        if (active) setLoading(false)
      })
    return () => { active = false }
  }, [user, brandStorageKey])

  const setActiveBrandId = useCallback((id) => {
    const val = id || ''
    setActiveBrandIdState(val)
    if (val) {
      localStorage.setItem(brandStorageKey, val)
    } else {
      localStorage.removeItem(brandStorageKey)
    }
  }, [brandStorageKey])

  const activeBrand = brands.find((b) => b.id === activeBrandId) || null

  return (
    <BrandContext.Provider
      value={{
        brands,
        activeBrand,
        activeBrandId: activeBrand ? activeBrand.id : '',
        setActiveBrandId,
        refreshBrands,
        loading,
      }}
    >
      {children}
    </BrandContext.Provider>
  )
}

export function useBrands() {
  const ctx = useContext(BrandContext)
  if (!ctx) throw new Error('useBrands harus digunakan di dalam BrandProvider')
  return ctx
}
