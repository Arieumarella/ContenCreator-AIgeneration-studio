/* eslint-disable react-refresh/only-export-components */
import { createContext, useContext, useState, useEffect, useCallback } from 'react'
import { getBrands } from '../services/api'

const BrandContext = createContext(null)

export function BrandProvider({ children }) {
  const [brands, setBrands] = useState([])
  const [activeBrandId, setActiveBrandIdState] = useState(() => localStorage.getItem('cliper_activeBrandId') || '')
  const [loading, setLoading] = useState(true)

  const refreshBrands = useCallback(async () => {
    try {
      const res = await getBrands()
      const list = res.data.brands || []
      setBrands(list)
      setActiveBrandIdState((currentId) => {
        if (currentId && !list.some((b) => b.id === currentId)) {
          localStorage.removeItem('cliper_activeBrandId')
          return ''
        }
        return currentId
      })
    } catch (err) {
      console.error('Gagal mengambil daftar workspace:', err)
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    let active = true
    getBrands()
      .then((res) => {
        if (!active) return
        const list = res.data.brands || []
        setBrands(list)
        setActiveBrandIdState((currentId) => {
          if (currentId && !list.some((b) => b.id === currentId)) {
            localStorage.removeItem('cliper_activeBrandId')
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
  }, [])

  const setActiveBrandId = useCallback((id) => {
    const val = id || ''
    setActiveBrandIdState(val)
    if (val) {
      localStorage.setItem('cliper_activeBrandId', val)
    } else {
      localStorage.removeItem('cliper_activeBrandId')
    }
  }, [])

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
