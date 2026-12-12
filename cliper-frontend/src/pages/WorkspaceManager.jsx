import { useState, useEffect, useCallback } from 'react'
import { useSearchParams, Link } from 'react-router-dom'
import { useBrands } from '../context/BrandContext'
import WorkspaceAssetLibrary from '../components/Assets/WorkspaceAssetLibrary'
import {
  getBrandDetail,
  createBrand,
  updateBrand,
  deleteBrand,
  addBrandAccount,
  updateBrandAccount,
  deleteBrandAccount,
  createBrandProduct,
  updateBrandProduct,
  deleteBrandProduct,
  initiateAuth,
  getCredentialsStatus,
} from '../services/api'

const BRAND_TYPE_META = {
  content: {
    label: 'Konten / Persona',
    desc: 'Channel edukasi, media, atau sosok persona tanpa katalog jualan',
    badgeClass: 'bg-sky-500/15 text-sky-300 border-sky-500/30',
  },
  store: {
    label: 'Toko / Affiliate',
    desc: 'Toko online / affiliate dengan katalog produk & akun marketplace',
    badgeClass: 'bg-emerald-500/15 text-emerald-300 border-emerald-500/30',
  },
  hybrid: {
    label: 'Hybrid',
    desc: 'Kombinasi konten edukasi/hiburan sekaligus katalog promosi/affiliate',
    badgeClass: 'bg-purple-500/15 text-purple-300 border-purple-500/30',
  },
}

const SUBTITLE_STYLES = [
  { value: 'tiktok-yellow', label: 'TikTok Yellow' },
  { value: 'neon-green', label: 'Neon Green' },
  { value: 'cyberpunk', label: 'Cyberpunk' },
  { value: 'hormozi-box', label: 'Hormozi Box' },
  { value: 'classic-white', label: 'Classic White' },
  { value: 'hot-pink', label: 'Hot Pink' },
]

const SOCIAL_PLATFORMS = [
  { value: 'youtube', label: 'YouTube' },
  { value: 'tiktok', label: 'TikTok' },
  { value: 'instagram', label: 'Instagram' },
  { value: 'facebook', label: 'Facebook' },
  { value: 'x', label: 'X (Twitter)' },
  { value: 'threads', label: 'Threads' },
  { value: 'linkedin', label: 'LinkedIn' },
]

const MARKETPLACE_PLATFORMS = [
  { value: 'shopee', label: 'Shopee' },
  { value: 'tokopedia', label: 'Tokopedia' },
  { value: 'tiktok_shop', label: 'TikTok Shop' },
  { value: 'other', label: 'Marketplace Lainnya' },
]

const PLATFORM_LABELS = {
  youtube: 'YouTube',
  tiktok: 'TikTok',
  instagram: 'Instagram',
  facebook: 'Facebook',
  x: 'X (Twitter)',
  threads: 'Threads',
  linkedin: 'LinkedIn',
  shopee: 'Shopee',
  tokopedia: 'Tokopedia',
  tiktok_shop: 'TikTok Shop',
  other: 'Lainnya',
}

function formatRupiah(val) {
  if (val === null || val === undefined || val === '') return '-'
  return new Intl.NumberFormat('id-ID', { style: 'currency', currency: 'IDR', maximumFractionDigits: 0 }).format(val)
}

export default function WorkspaceManager() {
  const { brands, activeBrandId, setActiveBrandId, refreshBrands, loading: brandsLoading } = useBrands()
  const [searchParams, setSearchParams] = useSearchParams()

  const paramBrandId = searchParams.get('brandId') || ''
  const [manualSelectedId, setManualSelectedId] = useState(() => paramBrandId || '')
  const [detail, setDetail] = useState(null)
  const [detailLoading, setDetailLoading] = useState(false)
  const [activeTab, setActiveTab] = useState(() => (searchParams.get('authSuccess') ? 'accounts' : 'profile'))
  const [credsStatus, setCredsStatus] = useState({ googleConfigured: false, tiktokConfigured: false })

  const [feedback, setFeedback] = useState(() => {
    const authStatus = searchParams.get('authSuccess')
    const authPlatform = searchParams.get('authPlatform')
    const authError = searchParams.get('authError')
    if (authStatus === 'true') {
      return { type: 'success', message: `Akun ${authPlatform || ''} berhasil ditautkan ke workspace!` }
    }
    if (authStatus === 'false') {
      return { type: 'error', message: authError || `Gagal menautkan akun ${authPlatform || ''}` }
    }
    return null
  })
  const [showCreateForm, setShowCreateForm] = useState(false)

  // Compute effective selected workspace without sync setState in useEffect
  const candidateId = manualSelectedId || paramBrandId || activeBrandId || brands[0]?.id || ''
  const selectedId = brands.some((b) => b.id === candidateId) ? candidateId : (brands[0]?.id || '')
  const setSelectedId = (id) => setManualSelectedId(id)

  // Create Workspace Form
  const [newName, setNewName] = useState('')
  const [newType, setNewType] = useState('content')
  const [newNiche, setNewNiche] = useState('')
  const [newPersona, setNewPersona] = useState('')
  const [newTone, setNewTone] = useState('informatif')
  const [newCta, setNewCta] = useState('')
  const [newLogoFile, setNewLogoFile] = useState(null)
  const [creating, setCreating] = useState(false)

  // Edit Brand Kit Form
  const [editName, setEditName] = useState('')
  const [editType, setEditType] = useState('content')
  const [editNiche, setEditNiche] = useState('')
  const [editPersona, setEditPersona] = useState('')
  const [editTone, setEditTone] = useState('informatif')
  const [editCta, setEditCta] = useState('')
  const [editSubtitleStyle, setEditSubtitleStyle] = useState('tiktok-yellow')
  const [editLogoFile, setEditLogoFile] = useState(null)
  const [savingBrand, setSavingBrand] = useState(false)

  // Account Forms
  const [oauthLabel, setOauthLabel] = useState('')
  const [oauthHandle, setOauthHandle] = useState('')
  const [accCategory, setAccCategory] = useState('social')
  const [accPlatform, setAccPlatform] = useState('instagram')
  const [accName, setAccName] = useState('')
  const [accHandle, setAccHandle] = useState('')
  const [accStoreUrl, setAccStoreUrl] = useState('')
  const [savingAcc, setSavingAcc] = useState(false)
  const [editingAccountId, setEditingAccountId] = useState(null)
  const [editAccName, setEditAccName] = useState('')
  const [editAccHandle, setEditAccHandle] = useState('')

  // Product Form
  const [showProductForm, setShowProductForm] = useState(false)
  const [editingProduct, setEditingProduct] = useState(null)
  const [prodName, setProdName] = useState('')
  const [prodDesc, setProdDesc] = useState('')
  const [prodPrice, setProdPrice] = useState('')
  const [prodPromoPrice, setProdPromoPrice] = useState('')
  const [prodMarketplace, setProdMarketplace] = useState('shopee')
  const [prodUrl, setProdUrl] = useState('')
  const [prodAffUrl, setProdAffUrl] = useState('')
  const [prodAssetFiles, setProdAssetFiles] = useState([])
  const [removeAssetIds, setRemoveAssetIds] = useState([])
  const [savingProd, setSavingProd] = useState(false)

  const notify = useCallback((type, message) => {
    setFeedback({ type, message })
    setTimeout(() => setFeedback((prev) => (prev?.message === message ? null : prev)), 5000)
  }, [])

  useEffect(() => {
    getCredentialsStatus().then((r) => setCredsStatus(r.data)).catch(() => {})
  }, [])

  // Clean one-time OAuth query params from URL after initial render
  useEffect(() => {
    if (searchParams.has('authSuccess') || searchParams.has('authPlatform') || searchParams.has('authError')) {
      const next = new URLSearchParams(searchParams)
      next.delete('authSuccess')
      next.delete('authPlatform')
      next.delete('authError')
      setSearchParams(next, { replace: true })
    }
  }, [searchParams, setSearchParams])

  const applyBrandDetail = useCallback((data) => {
    setDetail(data)
    const b = data.brand
    setEditName(b.name || '')
    setEditType(b.brandType || 'content')
    setEditNiche(b.niche || '')
    setEditPersona(b.personaDescription || '')
    setEditTone(b.toneOfVoice || 'informatif')
    setEditCta(b.defaultCta || '')
    setEditSubtitleStyle(b.defaultSubtitleStyle || 'tiktok-yellow')
    setEditLogoFile(null)
    if (b.brandType === 'content') {
      setActiveTab((prev) => (prev === 'products' ? 'profile' : prev))
    }
  }, [])

  const loadDetail = useCallback(async (id) => {
    if (!id) {
      setDetail(null)
      return
    }
    try {
      setDetailLoading(true)
      const res = await getBrandDetail(id)
      applyBrandDetail(res.data)
    } catch (err) {
      notify('error', err.response?.data?.error || 'Gagal memuat detail workspace')
    } finally {
      setDetailLoading(false)
    }
  }, [applyBrandDetail, notify])

  useEffect(() => {
    if (!selectedId) return
    let active = true
    getBrandDetail(selectedId)
      .then((res) => {
        if (!active) return
        applyBrandDetail(res.data)
      })
      .catch((err) => {
        if (active) notify('error', err.response?.data?.error || 'Gagal memuat detail workspace')
      })
      .finally(() => {
        if (active) setDetailLoading(false)
      })
    return () => { active = false }
  }, [selectedId, applyBrandDetail, notify])

  // ========================
  // WORKSPACE CRUD HANDLERS
  // ========================

  const handleCreateBrand = async (e) => {
    e.preventDefault()
    if (!newName.trim()) return
    setCreating(true)
    try {
      const form = new FormData()
      form.append('name', newName.trim())
      form.append('brandType', newType)
      if (newNiche.trim()) form.append('niche', newNiche.trim())
      if (newPersona.trim()) form.append('personaDescription', newPersona.trim())
      if (newTone.trim()) form.append('toneOfVoice', newTone.trim())
      if (newCta.trim()) form.append('defaultCta', newCta.trim())
      if (newLogoFile) form.append('logo', newLogoFile)

      const res = await createBrand(form)
      const created = res.data.brand
      await refreshBrands()
      setSelectedId(created.id)
      setActiveBrandId(created.id)
      setShowCreateForm(false)
      setNewName('')
      setNewType('content')
      setNewNiche('')
      setNewPersona('')
      setNewTone('informatif')
      setNewCta('')
      setNewLogoFile(null)
      notify('success', `Workspace "${created.name}" berhasil dibuat & diaktifkan!`)
    } catch (err) {
      notify('error', err.response?.data?.error || 'Gagal membuat workspace')
    } finally {
      setCreating(false)
    }
  }

  const handleUpdateBrand = async (e) => {
    e.preventDefault()
    if (!selectedId || !editName.trim()) return
    setSavingBrand(true)
    try {
      const form = new FormData()
      form.append('name', editName.trim())
      form.append('brandType', editType)
      form.append('niche', editNiche.trim())
      form.append('personaDescription', editPersona.trim())
      form.append('toneOfVoice', editTone.trim() || 'informatif')
      form.append('defaultCta', editCta.trim())
      form.append('defaultSubtitleStyle', editSubtitleStyle)
      if (editLogoFile) form.append('logo', editLogoFile)

      await updateBrand(selectedId, form)
      await refreshBrands()
      await loadDetail(selectedId)
      notify('success', 'Profil & Brand Kit berhasil diperbarui')
    } catch (err) {
      notify('error', err.response?.data?.error || 'Gagal memperbarui workspace')
    } finally {
      setSavingBrand(false)
    }
  }

  const handleRemoveLogo = async () => {
    if (!selectedId) return
    setSavingBrand(true)
    try {
      await updateBrand(selectedId, { removeLogo: true })
      await refreshBrands()
      await loadDetail(selectedId)
      notify('success', 'Logo workspace dihapus')
    } catch (err) {
      notify('error', err.response?.data?.error || 'Gagal menghapus logo')
    } finally {
      setSavingBrand(false)
    }
  }

  const handleDeleteBrand = async () => {
    if (!detail?.brand) return
    if (!window.confirm(`Hapus workspace "${detail.brand.name}" beserta semua akun & produk di dalamnya? Riwayat video/klip yang sudah dibuat tetap aman.`)) {
      return
    }
    try {
      await deleteBrand(selectedId)
      if (activeBrandId === selectedId) setActiveBrandId('')
      setSelectedId('')
      setDetail(null)
      await refreshBrands()
      notify('success', 'Workspace berhasil dihapus')
    } catch (err) {
      notify('error', err.response?.data?.error || 'Gagal menghapus workspace')
    }
  }

  // ========================
  // ACCOUNT HANDLERS
  // ========================

  const handleConnectOAuth = async (platform) => {
    if (!selectedId) return
    try {
      const res = await initiateAuth(platform, {
        brandId: selectedId,
        accountName: oauthLabel.trim() || undefined,
        accountHandle: oauthHandle.trim() || undefined,
      })
      if (res.error === 'KREDENSIAL_BELUM_DIKONFIGURASI') {
        notify('error', res.message || 'Kredensial OAuth belum dikonfigurasi di menu Integrasi Akun')
      }
    } catch {
      notify('error', `Gagal memulai OAuth ${platform}`)
    }
  }

  const handleAddManualAccount = async (e) => {
    e.preventDefault()
    if (!selectedId || !accName.trim()) return
    setSavingAcc(true)
    try {
      await addBrandAccount(selectedId, {
        platform: accPlatform,
        accountType: accCategory,
        accountName: accName.trim(),
        accountHandle: accHandle.trim(),
        metadata: accStoreUrl.trim() ? { storeUrl: accStoreUrl.trim() } : {},
      })
      setAccName('')
      setAccHandle('')
      setAccStoreUrl('')
      await refreshBrands()
      await loadDetail(selectedId)
      notify('success', 'Akun berhasil ditambahkan ke workspace')
    } catch (err) {
      notify('error', err.response?.data?.error || 'Gagal menambahkan akun')
    } finally {
      setSavingAcc(false)
    }
  }

  const handleSaveEditAccount = async (accountId) => {
    if (!editAccName.trim()) return
    try {
      await updateBrandAccount(selectedId, accountId, {
        accountName: editAccName.trim(),
        accountHandle: editAccHandle.trim(),
      })
      setEditingAccountId(null)
      await loadDetail(selectedId)
      notify('success', 'Informasi akun diperbarui')
    } catch (err) {
      notify('error', err.response?.data?.error || 'Gagal memperbarui akun')
    }
  }

  const handleDeleteAccount = async (accountId, name) => {
    if (!window.confirm(`Hapus akun "${name}" dari workspace ini?`)) return
    try {
      await deleteBrandAccount(selectedId, accountId)
      await refreshBrands()
      await loadDetail(selectedId)
      notify('success', 'Akun dihapus dari workspace')
    } catch (err) {
      notify('error', err.response?.data?.error || 'Gagal menghapus akun')
    }
  }

  // ========================
  // PRODUCT HANDLERS
  // ========================

  const openCreateProduct = () => {
    setEditingProduct(null)
    setProdName('')
    setProdDesc('')
    setProdPrice('')
    setProdPromoPrice('')
    setProdMarketplace('shopee')
    setProdUrl('')
    setProdAffUrl('')
    setProdAssetFiles([])
    setRemoveAssetIds([])
    setShowProductForm(true)
  }

  const openEditProduct = (prod) => {
    setEditingProduct(prod)
    setProdName(prod.name || '')
    setProdDesc(prod.description || '')
    setProdPrice(prod.price !== null ? String(prod.price) : '')
    setProdPromoPrice(prod.promoPrice !== null ? String(prod.promoPrice) : '')
    setProdMarketplace(prod.marketplace || 'shopee')
    setProdUrl(prod.productUrl || '')
    setProdAffUrl(prod.affiliateUrl || '')
    setProdAssetFiles([])
    setRemoveAssetIds([])
    setShowProductForm(true)
  }

  const handleSaveProduct = async (e) => {
    e.preventDefault()
    if (!selectedId || !prodName.trim()) return
    setSavingProd(true)
    try {
      const form = new FormData()
      form.append('name', prodName.trim())
      form.append('description', prodDesc.trim())
      if (prodPrice !== '') form.append('price', prodPrice)
      if (prodPromoPrice !== '') form.append('promoPrice', prodPromoPrice)
      form.append('marketplace', prodMarketplace)
      form.append('productUrl', prodUrl.trim())
      form.append('affiliateUrl', prodAffUrl.trim())
      if (removeAssetIds.length > 0) {
        form.append('removeAssetIds', JSON.stringify(removeAssetIds))
      }
      for (const file of prodAssetFiles) {
        form.append('assets', file)
      }

      if (editingProduct) {
        await updateBrandProduct(selectedId, editingProduct.id, form)
        notify('success', 'Produk berhasil diperbarui')
      } else {
        await createBrandProduct(selectedId, form)
        notify('success', 'Produk berhasil ditambahkan ke katalog')
      }
      setShowProductForm(false)
      setEditingProduct(null)
      await refreshBrands()
      await loadDetail(selectedId)
    } catch (err) {
      notify('error', err.response?.data?.error || 'Gagal menyimpan produk')
    } finally {
      setSavingProd(false)
    }
  }

  const handleDeleteProduct = async (prod) => {
    if (!window.confirm(`Hapus produk "${prod.name}" beserta semua foto/PDF asetnya?`)) return
    try {
      await deleteBrandProduct(selectedId, prod.id)
      await refreshBrands()
      await loadDetail(selectedId)
      notify('success', 'Produk berhasil dihapus')
    } catch (err) {
      notify('error', err.response?.data?.error || 'Gagal menghapus produk')
    }
  }

  const currentBrand = detail?.brand || null
  const isStoreOrHybrid = currentBrand && (currentBrand.brandType === 'store' || currentBrand.brandType === 'hybrid')
  const socialAccounts = (detail?.accounts || []).filter((a) => a.accountType === 'social')
  const marketplaceAccounts = (detail?.accounts || []).filter((a) => a.accountType === 'marketplace')

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight bg-gradient-to-r from-indigo-400 via-purple-300 to-pink-400 bg-clip-text text-transparent">
            Workspace &amp; Brand Ecosystem
          </h1>
          <p className="text-xs sm:text-sm text-slate-400 mt-1">
            Kelompokkan identitas persona/konten, toko online, multi-akun media sosial, dan katalog produk dalam satu tempat.
          </p>
        </div>
        <button
          type="button"
          onClick={() => setShowCreateForm((v) => !v)}
          className="px-4 py-2.5 bg-indigo-600 hover:bg-indigo-500 text-white rounded-xl text-xs font-bold transition-all inline-flex items-center gap-2 cursor-pointer shadow-lg shadow-indigo-600/20 self-start"
        >
          <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24" strokeWidth="2.5">
            <path strokeLinecap="round" strokeLinejoin="round" d="M12 4.5v15m7.5-7.5h-15" />
          </svg>
          {showCreateForm ? 'Tutup Form' : 'Buat Workspace Baru'}
        </button>
      </div>

      {/* Feedback Banner */}
      {feedback && (
        <div className={`p-3.5 rounded-xl border text-xs font-medium flex items-center justify-between ${
          feedback.type === 'success'
            ? 'bg-emerald-500/10 border-emerald-500/30 text-emerald-300'
            : 'bg-red-500/10 border-red-500/30 text-red-300'
        }`}>
          <span>{feedback.message}</span>
          <button type="button" onClick={() => setFeedback(null)} className="opacity-70 hover:opacity-100 ml-4 cursor-pointer">✕</button>
        </div>
      )}

      {/* Create Workspace Modal/Card */}
      {showCreateForm && (
        <form onSubmit={handleCreateBrand} className="bg-slate-900/60 border border-indigo-500/30 rounded-2xl p-6 space-y-5 shadow-2xl">
          <div className="flex items-center justify-between border-b border-slate-800 pb-3">
            <h2 className="text-sm font-bold text-slate-100">Buat Workspace / Brand / Persona Baru</h2>
            <button type="button" onClick={() => setShowCreateForm(false)} className="text-xs text-slate-400 hover:text-slate-200 cursor-pointer">Batal</button>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
            {Object.entries(BRAND_TYPE_META).map(([key, meta]) => (
              <button
                key={key}
                type="button"
                onClick={() => setNewType(key)}
                className={`p-3.5 rounded-xl border text-left transition-all cursor-pointer ${
                  newType === key
                    ? 'bg-indigo-600/15 border-indigo-500 text-indigo-200'
                    : 'bg-slate-950/50 border-slate-800 text-slate-400 hover:border-slate-700'
                }`}
              >
                <div className="text-xs font-bold">{meta.label}</div>
                <div className="text-[11px] text-slate-400 mt-1 leading-snug">{meta.desc}</div>
              </button>
            ))}
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div className="space-y-1.5">
              <label className="block text-[10px] font-bold text-slate-400 uppercase tracking-wider">Nama Workspace / Persona / Toko *</label>
              <input
                type="text"
                required
                value={newName}
                onChange={(e) => setNewName(e.target.value)}
                placeholder={newType === 'content' ? 'Contoh: Lentera Fisika' : 'Contoh: Toko Sepatu Keren'}
                className="w-full px-3.5 py-2.5 bg-slate-950 border border-slate-800 rounded-xl text-xs text-slate-100 placeholder:text-slate-600 focus:outline-none focus:border-indigo-500"
              />
            </div>
            <div className="space-y-1.5">
              <label className="block text-[10px] font-bold text-slate-400 uppercase tracking-wider">Niche / Topik Utama</label>
              <input
                type="text"
                value={newNiche}
                onChange={(e) => setNewNiche(e.target.value)}
                placeholder={newType === 'content' ? 'Contoh: Hukum Fisika & Sains Populer' : 'Contoh: Fashion Sepatu Sneakers & Running'}
                className="w-full px-3.5 py-2.5 bg-slate-950 border border-slate-800 rounded-xl text-xs text-slate-100 placeholder:text-slate-600 focus:outline-none focus:border-indigo-500"
              />
            </div>
          </div>

          <div className="space-y-1.5">
            <label className="block text-[10px] font-bold text-slate-400 uppercase tracking-wider">Deskripsi Persona / Karakter AI</label>
            <textarea
              rows={2}
              value={newPersona}
              onChange={(e) => setNewPersona(e.target.value)}
              placeholder="Jelaskan karakter suara/tulisan brand ini agar AI konsisten saat membuat naskah & narasi..."
              className="w-full px-3.5 py-2.5 bg-slate-950 border border-slate-800 rounded-xl text-xs text-slate-100 placeholder:text-slate-600 focus:outline-none focus:border-indigo-500 resize-none"
            />
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <div className="space-y-1.5">
              <label className="block text-[10px] font-bold text-slate-400 uppercase tracking-wider">Gaya Bahasa (Tone of Voice)</label>
              <input
                type="text"
                value={newTone}
                onChange={(e) => setNewTone(e.target.value)}
                placeholder="informatif, santai, persuasif..."
                className="w-full px-3.5 py-2.5 bg-slate-950 border border-slate-800 rounded-xl text-xs text-slate-100 focus:outline-none focus:border-indigo-500"
              />
            </div>
            <div className="space-y-1.5">
              <label className="block text-[10px] font-bold text-slate-400 uppercase tracking-wider">Default CTA</label>
              <input
                type="text"
                value={newCta}
                onChange={(e) => setNewCta(e.target.value)}
                placeholder={newType === 'content' ? 'Tulis pendapatmu di kolom komentar!' : 'Cek keranjang kuning sekarang!'}
                className="w-full px-3.5 py-2.5 bg-slate-950 border border-slate-800 rounded-xl text-xs text-slate-100 placeholder:text-slate-600 focus:outline-none focus:border-indigo-500"
              />
            </div>
            <div className="space-y-1.5">
              <label className="block text-[10px] font-bold text-slate-400 uppercase tracking-wider">Logo / Watermark (Opsional)</label>
              <input
                type="file"
                accept=".png,.jpg,.jpeg,.webp,.svg"
                onChange={(e) => setNewLogoFile(e.target.files?.[0] || null)}
                className="w-full px-3 py-2 bg-slate-950 border border-slate-800 rounded-xl text-xs text-slate-400 file:mr-2 file:py-1 file:px-2.5 file:rounded-lg file:border-0 file:bg-indigo-600/20 file:text-indigo-300 file:text-[11px] cursor-pointer"
              />
            </div>
          </div>

          <div className="flex justify-end gap-2">
            <button
              type="submit"
              disabled={creating || !newName.trim()}
              className="px-5 py-2.5 bg-indigo-600 hover:bg-indigo-500 disabled:opacity-50 text-white rounded-xl text-xs font-bold cursor-pointer"
            >
              {creating ? 'Menyimpan...' : 'Simpan Workspace'}
            </button>
          </div>
        </form>
      )}

      {/* Main Split Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Left: Workspace List */}
        <div className="lg:col-span-4 bg-slate-900/30 border border-slate-800/80 rounded-2xl p-4 space-y-3">
          <div className="flex items-center justify-between pb-2 border-b border-slate-800">
            <h2 className="text-xs font-bold uppercase tracking-wider text-slate-400">Daftar Workspace ({brands.length})</h2>
          </div>

          {brandsLoading ? (
            <div className="py-10 text-center text-xs text-slate-500">Memuat workspace...</div>
          ) : brands.length === 0 ? (
            <div className="py-10 text-center space-y-3">
              <p className="text-xs text-slate-500">Belum ada workspace.</p>
              <p className="text-[11px] text-slate-600">
                Buat workspace pertama Anda — misalnya persona edukasi seperti <strong>"Lentera"</strong> atau toko seperti <strong>"Toko Sepatu"</strong>.
              </p>
              <button
                type="button"
                onClick={() => setShowCreateForm(true)}
                className="px-3.5 py-2 bg-indigo-600/20 border border-indigo-500/40 text-indigo-300 rounded-xl text-xs font-bold hover:bg-indigo-600/30 cursor-pointer"
              >
                + Buat Workspace Pertama
              </button>
            </div>
          ) : (
            <div className="space-y-2 max-h-[600px] overflow-y-auto pr-1">
              {brands.map((brand) => {
                const isSelected = selectedId === brand.id
                const isActive = activeBrandId === brand.id
                const meta = BRAND_TYPE_META[brand.brandType] || BRAND_TYPE_META.content
                return (
                  <div
                    key={brand.id}
                    onClick={() => setSelectedId(brand.id)}
                    className={`p-3.5 rounded-xl border transition-all cursor-pointer space-y-2 ${
                      isSelected
                        ? 'bg-indigo-600/10 border-indigo-500/70'
                        : 'bg-slate-950/40 border-slate-800/80 hover:border-slate-700'
                    }`}
                  >
                    <div className="flex items-center gap-3">
                      {brand.logoUrl ? (
                        <img src={brand.logoUrl} alt={brand.name} className="w-10 h-10 rounded-xl object-cover border border-slate-700 shrink-0" />
                      ) : (
                        <div className="w-10 h-10 rounded-xl bg-slate-800 border border-slate-700 flex items-center justify-center text-sm font-bold text-indigo-300 shrink-0">
                          {brand.name.slice(0, 2).toUpperCase()}
                        </div>
                      )}
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-2">
                          <span className="text-xs font-bold text-slate-100 truncate">{brand.name}</span>
                          {isActive && (
                            <span className="px-1.5 py-0.5 rounded text-[9px] font-bold bg-emerald-500/15 text-emerald-300 border border-emerald-500/30 shrink-0">
                              Aktif
                            </span>
                          )}
                        </div>
                        <div className="text-[11px] text-slate-500 truncate">{brand.niche || 'Belum ada niche'}</div>
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className={`px-2 py-0.5 rounded-md text-[10px] font-semibold border ${meta.badgeClass}`}>
                        {meta.label}
                      </span>
                      <span className="px-2 py-0.5 rounded-md text-[10px] bg-slate-900 border border-slate-800 text-slate-400">
                        {brand.socialAccountCount} Medsos
                      </span>
                      <span className="px-2 py-0.5 rounded-md text-[10px] bg-slate-900 border border-slate-800 text-indigo-300">
                        {brand.assetCount || 0} Aset
                      </span>
                      {(brand.brandType === 'store' || brand.brandType === 'hybrid') && (
                        <>
                          <span className="px-2 py-0.5 rounded-md text-[10px] bg-slate-900 border border-slate-800 text-slate-400">
                            {brand.marketplaceAccountCount} Toko
                          </span>
                          <span className="px-2 py-0.5 rounded-md text-[10px] bg-slate-900 border border-slate-800 text-slate-400">
                            {brand.productCount} Produk
                          </span>
                        </>
                      )}
                    </div>
                  </div>
                )
              })}
            </div>
          )}
        </div>

        {/* Right: Selected Workspace Detail */}
        <div className="lg:col-span-8 bg-slate-900/30 border border-slate-800/80 rounded-2xl p-6 min-h-[420px]">
          {!selectedId || !currentBrand ? (
            <div className="h-full flex flex-col items-center justify-center py-20 text-center text-slate-500 space-y-2">
              <p className="text-sm font-medium text-slate-400">Pilih atau buat workspace di panel kiri</p>
              <p className="text-xs text-slate-500 max-w-md">
                Setiap workspace menyimpan Brand Kit, akun media sosial terhubung, serta katalog produk (khusus tipe Toko/Hybrid).
              </p>
            </div>
          ) : detailLoading && !detail ? (
            <div className="py-20 text-center text-xs text-slate-500">Memuat detail workspace...</div>
          ) : (
            <div className="space-y-6">
              {/* Top Workspace Header */}
              <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 pb-4 border-b border-slate-800">
                <div className="flex items-center gap-3 min-w-0">
                  {currentBrand.logoUrl ? (
                    <img src={currentBrand.logoUrl} alt={currentBrand.name} className="w-12 h-12 rounded-xl object-cover border border-slate-700" />
                  ) : (
                    <div className="w-12 h-12 rounded-xl bg-indigo-500/15 border border-indigo-500/30 flex items-center justify-center text-base font-bold text-indigo-300">
                      {currentBrand.name.slice(0, 2).toUpperCase()}
                    </div>
                  )}
                  <div className="min-w-0">
                    <div className="flex items-center gap-2 flex-wrap">
                      <h2 className="text-lg font-bold text-slate-100 truncate">{currentBrand.name}</h2>
                      <span className={`px-2 py-0.5 rounded-md text-[10px] font-bold border ${(BRAND_TYPE_META[currentBrand.brandType] || BRAND_TYPE_META.content).badgeClass}`}>
                        {(BRAND_TYPE_META[currentBrand.brandType] || BRAND_TYPE_META.content).label}
                      </span>
                    </div>
                    <p className="text-xs text-slate-400 truncate">{currentBrand.niche || 'Belum diatur nichenya'}</p>
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-2 shrink-0">
                  <Link
                    to={`/voices?brandId=${currentBrand.id}`}
                    className="px-3 py-1.5 rounded-xl text-xs font-bold bg-purple-500/15 hover:bg-purple-500/25 border border-purple-500/30 text-purple-300"
                  >
                    🎙️ Sampel Suara ({currentBrand.voiceCount || 0})
                  </Link>
                  {activeBrandId === currentBrand.id ? (
                    <span className="px-3 py-1.5 rounded-xl text-xs font-bold bg-emerald-500/15 border border-emerald-500/30 text-emerald-300">
                      ✓ Sedang Aktif di Dashboard
                    </span>
                  ) : (
                    <button
                      type="button"
                      onClick={() => { setActiveBrandId(currentBrand.id); notify('success', `"${currentBrand.name}" sekarang menjadi workspace aktif!`) }}
                      className="px-3.5 py-1.5 rounded-xl text-xs font-bold bg-indigo-600/20 hover:bg-indigo-600/30 border border-indigo-500/40 text-indigo-300 cursor-pointer"
                    >
                      Jadikan Workspace Aktif
                    </button>
                  )}
                </div>
              </div>

              {/* Tabs */}
              <div className="flex flex-wrap gap-2 border-b border-slate-800 pb-3">
                <button
                  type="button"
                  onClick={() => setActiveTab('profile')}
                  className={`px-4 py-2 rounded-xl text-xs font-bold transition-all cursor-pointer ${
                    activeTab === 'profile'
                      ? 'bg-indigo-600 text-white'
                      : 'bg-slate-950/50 text-slate-400 hover:text-slate-200 border border-slate-800'
                  }`}
                >
                  Profil &amp; Brand Kit
                </button>
                <button
                  type="button"
                  onClick={() => setActiveTab('accounts')}
                  className={`px-4 py-2 rounded-xl text-xs font-bold transition-all cursor-pointer ${
                    activeTab === 'accounts'
                      ? 'bg-indigo-600 text-white'
                      : 'bg-slate-950/50 text-slate-400 hover:text-slate-200 border border-slate-800'
                  }`}
                >
                  Akun Terhubung ({(detail?.accounts || []).length})
                </button>
                <button
                  type="button"
                  onClick={() => setActiveTab('assets')}
                  className={`px-4 py-2 rounded-xl text-xs font-bold transition-all cursor-pointer ${
                    activeTab === 'assets'
                      ? 'bg-indigo-600 text-white'
                      : 'bg-slate-950/50 text-slate-400 hover:text-slate-200 border border-slate-800'
                  }`}
                >
                  Pustaka Aset ({currentBrand.assetCount || 0})
                </button>
                {isStoreOrHybrid && (
                  <button
                    type="button"
                    onClick={() => setActiveTab('products')}
                    className={`px-4 py-2 rounded-xl text-xs font-bold transition-all cursor-pointer ${
                      activeTab === 'products'
                        ? 'bg-indigo-600 text-white'
                        : 'bg-slate-950/50 text-slate-400 hover:text-slate-200 border border-slate-800'
                    }`}
                  >
                    Katalog Produk ({(detail?.products || []).length})
                  </button>
                )}
              </div>

              {/* TAB 1: PROFILE & BRAND KIT */}
              {activeTab === 'profile' && (
                <form onSubmit={handleUpdateBrand} className="space-y-4">
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    <div className="space-y-1.5">
                      <label className="block text-[10px] font-bold text-slate-400 uppercase tracking-wider">Nama Workspace / Brand</label>
                      <input
                        type="text"
                        required
                        value={editName}
                        onChange={(e) => setEditName(e.target.value)}
                        className="w-full px-3.5 py-2.5 bg-slate-950 border border-slate-800 rounded-xl text-xs text-slate-100 focus:outline-none focus:border-indigo-500"
                      />
                    </div>
                    <div className="space-y-1.5">
                      <label className="block text-[10px] font-bold text-slate-400 uppercase tracking-wider">Tipe Workspace</label>
                      <select
                        value={editType}
                        onChange={(e) => setEditType(e.target.value)}
                        className="w-full px-3.5 py-2.5 bg-slate-950 border border-slate-800 rounded-xl text-xs text-slate-100 focus:outline-none focus:border-indigo-500"
                      >
                        <option value="content">Konten / Persona (Non-Jualan)</option>
                        <option value="store">Toko / Affiliate</option>
                        <option value="hybrid">Hybrid (Konten + Promosi)</option>
                      </select>
                    </div>
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    <div className="space-y-1.5">
                      <label className="block text-[10px] font-bold text-slate-400 uppercase tracking-wider">Niche / Topik Utama</label>
                      <input
                        type="text"
                        value={editNiche}
                        onChange={(e) => setEditNiche(e.target.value)}
                        placeholder="Contoh: Fisika Populer / Sepatu Olahraga"
                        className="w-full px-3.5 py-2.5 bg-slate-950 border border-slate-800 rounded-xl text-xs text-slate-100 focus:outline-none focus:border-indigo-500"
                      />
                    </div>
                    <div className="space-y-1.5">
                      <label className="block text-[10px] font-bold text-slate-400 uppercase tracking-wider">Gaya Bahasa (Tone of Voice)</label>
                      <input
                        type="text"
                        value={editTone}
                        onChange={(e) => setEditTone(e.target.value)}
                        className="w-full px-3.5 py-2.5 bg-slate-950 border border-slate-800 rounded-xl text-xs text-slate-100 focus:outline-none focus:border-indigo-500"
                      />
                    </div>
                  </div>

                  <div className="space-y-1.5">
                    <label className="block text-[10px] font-bold text-slate-400 uppercase tracking-wider">Deskripsi Persona / Panduan AI</label>
                    <textarea
                      rows={3}
                      value={editPersona}
                      onChange={(e) => setEditPersona(e.target.value)}
                      placeholder="Instruksi karakter brand/persona ini untuk pembuatan naskah, narasi sosial media, dan gaya konten..."
                      className="w-full px-3.5 py-2.5 bg-slate-950 border border-slate-800 rounded-xl text-xs text-slate-100 focus:outline-none focus:border-indigo-500 resize-none"
                    />
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    <div className="space-y-1.5">
                      <label className="block text-[10px] font-bold text-slate-400 uppercase tracking-wider">Default CTA</label>
                      <input
                        type="text"
                        value={editCta}
                        onChange={(e) => setEditCta(e.target.value)}
                        className="w-full px-3.5 py-2.5 bg-slate-950 border border-slate-800 rounded-xl text-xs text-slate-100 focus:outline-none focus:border-indigo-500"
                      />
                    </div>
                    <div className="space-y-1.5">
                      <label className="block text-[10px] font-bold text-slate-400 uppercase tracking-wider">Default Style Subtitle</label>
                      <select
                        value={editSubtitleStyle}
                        onChange={(e) => setEditSubtitleStyle(e.target.value)}
                        className="w-full px-3.5 py-2.5 bg-slate-950 border border-slate-800 rounded-xl text-xs text-slate-100 focus:outline-none focus:border-indigo-500"
                      >
                        {SUBTITLE_STYLES.map((s) => (
                          <option key={s.value} value={s.value}>{s.label}</option>
                        ))}
                      </select>
                    </div>
                  </div>

                  <div className="space-y-2">
                    <label className="block text-[10px] font-bold text-slate-400 uppercase tracking-wider">Logo / Watermark</label>
                    <div className="flex flex-wrap items-center gap-3">
                      <input
                        type="file"
                        accept=".png,.jpg,.jpeg,.webp,.svg"
                        onChange={(e) => setEditLogoFile(e.target.files?.[0] || null)}
                        className="px-3 py-2 bg-slate-950 border border-slate-800 rounded-xl text-xs text-slate-400 file:mr-2 file:py-1 file:px-2.5 file:rounded-lg file:border-0 file:bg-indigo-600/20 file:text-indigo-300 file:text-[11px] cursor-pointer"
                      />
                      {currentBrand.logoUrl && (
                        <button
                          type="button"
                          onClick={handleRemoveLogo}
                          className="px-3 py-2 bg-red-500/10 border border-red-500/30 text-red-300 rounded-xl text-xs font-semibold hover:bg-red-500/20 cursor-pointer"
                        >
                          Hapus Logo
                        </button>
                      )}
                    </div>
                  </div>

                  <div className="flex items-center justify-between pt-4 border-t border-slate-800">
                    <button
                      type="button"
                      onClick={handleDeleteBrand}
                      className="px-4 py-2 bg-red-500/10 hover:bg-red-500/20 border border-red-500/30 text-red-400 rounded-xl text-xs font-bold cursor-pointer"
                    >
                      Hapus Workspace
                    </button>
                    <button
                      type="submit"
                      disabled={savingBrand}
                      className="px-5 py-2.5 bg-indigo-600 hover:bg-indigo-500 disabled:opacity-50 text-white rounded-xl text-xs font-bold cursor-pointer"
                    >
                      {savingBrand ? 'Menyimpan...' : 'Simpan Perubahan'}
                    </button>
                  </div>
                </form>
              )}

              {/* TAB 2: ACCOUNTS (MULTI-ACCOUNT SOCIAL & MARKETPLACE) */}
              {activeTab === 'accounts' && (
                <div className="space-y-6">
                  {/* Quick OAuth Multi-Account Connect */}
                  <div className="p-4 rounded-xl bg-slate-950/60 border border-slate-800 space-y-3">
                    <div className="flex items-center justify-between flex-wrap gap-2">
                      <div>
                        <h3 className="text-xs font-bold text-slate-200">Tautkan Akun via OAuth2 (Auto-Upload Resmi)</h3>
                        <p className="text-[11px] text-slate-500">Anda bisa menghubungkan lebih dari 1 akun YouTube atau TikTok ke workspace ini.</p>
                      </div>
                      <Link to="/integrasi" className="text-[11px] text-indigo-400 hover:underline">
                        Atur Kredensial OAuth →
                      </Link>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <input
                        type="text"
                        value={oauthLabel}
                        onChange={(e) => setOauthLabel(e.target.value)}
                        placeholder="Label Akun (opsional, misal: YouTube Utama)"
                        className="px-3 py-2 bg-slate-900 border border-slate-800 rounded-lg text-xs text-slate-200 placeholder:text-slate-600 focus:outline-none focus:border-indigo-500"
                      />
                      <input
                        type="text"
                        value={oauthHandle}
                        onChange={(e) => setOauthHandle(e.target.value)}
                        placeholder="Handle / Username (opsional, misal: @lenterafisika)"
                        className="px-3 py-2 bg-slate-900 border border-slate-800 rounded-lg text-xs text-slate-200 placeholder:text-slate-600 focus:outline-none focus:border-indigo-500"
                      />
                    </div>

                    <div className="flex flex-wrap gap-2">
                      <button
                        type="button"
                        onClick={() => handleConnectOAuth('google')}
                        disabled={!credsStatus.googleConfigured}
                        className="px-4 py-2 rounded-xl text-xs font-bold bg-red-500/15 hover:bg-red-500/25 border border-red-500/30 text-red-300 disabled:opacity-40 cursor-pointer disabled:cursor-not-allowed"
                      >
                        + Hubungkan YouTube (OAuth)
                      </button>
                      <button
                        type="button"
                        onClick={() => handleConnectOAuth('tiktok')}
                        disabled={!credsStatus.tiktokConfigured}
                        className="px-4 py-2 rounded-xl text-xs font-bold bg-purple-500/15 hover:bg-purple-500/25 border border-purple-500/30 text-purple-300 disabled:opacity-40 cursor-pointer disabled:cursor-not-allowed"
                      >
                        + Hubungkan TikTok (OAuth)
                      </button>
                    </div>
                    {(!credsStatus.googleConfigured || !credsStatus.tiktokConfigured) && (
                      <p className="text-[11px] text-amber-400/80">
                        Tip: Pastikan Client ID/Key sudah diisi di menu <Link to="/integrasi" className="underline">Integrasi Akun</Link> untuk mengaktifkan tombol OAuth.
                      </p>
                    )}
                  </div>

                  {/* Manual Account Form (IG, FB, X, Threads, Shopee, Tokopedia, etc.) */}
                  <form onSubmit={handleAddManualAccount} className="p-4 rounded-xl bg-slate-950/40 border border-slate-800 space-y-3">
                    <h3 className="text-xs font-bold text-slate-200">
                      Tambah Akun Sosial Media / {isStoreOrHybrid ? 'Toko Marketplace' : 'Channel Lainnya'} (Manual)
                    </h3>

                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                      <select
                        value={accCategory}
                        onChange={(e) => {
                          const cat = e.target.value
                          setAccCategory(cat)
                          setAccPlatform(cat === 'marketplace' ? 'shopee' : 'instagram')
                        }}
                        className="px-3 py-2 bg-slate-900 border border-slate-800 rounded-lg text-xs text-slate-200 focus:outline-none focus:border-indigo-500"
                      >
                        <option value="social">Media Sosial</option>
                        {isStoreOrHybrid && <option value="marketplace">Toko / Marketplace</option>}
                      </select>

                      <select
                        value={accPlatform}
                        onChange={(e) => setAccPlatform(e.target.value)}
                        className="px-3 py-2 bg-slate-900 border border-slate-800 rounded-lg text-xs text-slate-200 focus:outline-none focus:border-indigo-500"
                      >
                        {(accCategory === 'marketplace' ? MARKETPLACE_PLATFORMS : SOCIAL_PLATFORMS).map((p) => (
                          <option key={p.value} value={p.value}>{p.label}</option>
                        ))}
                      </select>

                      <input
                        type="text"
                        required
                        value={accName}
                        onChange={(e) => setAccName(e.target.value)}
                        placeholder={accCategory === 'marketplace' ? 'Nama Toko (misal: Sepatu Official)' : 'Nama Akun'}
                        className="px-3 py-2 bg-slate-900 border border-slate-800 rounded-lg text-xs text-slate-200 placeholder:text-slate-600 focus:outline-none focus:border-indigo-500"
                      />
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <input
                        type="text"
                        value={accHandle}
                        onChange={(e) => setAccHandle(e.target.value)}
                        placeholder="Handle / Username (misal: @akun_toko)"
                        className="px-3 py-2 bg-slate-900 border border-slate-800 rounded-lg text-xs text-slate-200 placeholder:text-slate-600 focus:outline-none focus:border-indigo-500"
                      />
                      <input
                        type="url"
                        value={accStoreUrl}
                        onChange={(e) => setAccStoreUrl(e.target.value)}
                        placeholder="URL Profil / Toko (opsional)"
                        className="px-3 py-2 bg-slate-900 border border-slate-800 rounded-lg text-xs text-slate-200 placeholder:text-slate-600 focus:outline-none focus:border-indigo-500"
                      />
                    </div>

                    <button
                      type="submit"
                      disabled={savingAcc || !accName.trim()}
                      className="px-4 py-2 bg-indigo-600 hover:bg-indigo-500 disabled:opacity-50 text-white rounded-xl text-xs font-bold cursor-pointer"
                    >
                      {savingAcc ? 'Menambahkan...' : '+ Tambah ke Workspace'}
                    </button>
                  </form>

                  {/* Account Lists */}
                  <div className="space-y-4">
                    <div>
                      <h4 className="text-[11px] font-bold uppercase tracking-wider text-slate-400 mb-2">
                        Akun Media Sosial ({socialAccounts.length})
                      </h4>
                      {socialAccounts.length === 0 ? (
                        <p className="text-xs text-slate-500 py-3">Belum ada akun media sosial terdaftar di workspace ini.</p>
                      ) : (
                        <div className="space-y-2">
                          {socialAccounts.map((acc) => (
                            <div key={acc.id} className="p-3 rounded-xl bg-slate-950/60 border border-slate-800 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                              {editingAccountId === acc.id ? (
                                <div className="flex flex-wrap items-center gap-2 flex-1">
                                  <input
                                    type="text"
                                    value={editAccName}
                                    onChange={(e) => setEditAccName(e.target.value)}
                                    className="px-2.5 py-1.5 bg-slate-900 border border-slate-700 rounded-lg text-xs text-slate-100"
                                  />
                                  <input
                                    type="text"
                                    value={editAccHandle}
                                    onChange={(e) => setEditAccHandle(e.target.value)}
                                    placeholder="@handle"
                                    className="px-2.5 py-1.5 bg-slate-900 border border-slate-700 rounded-lg text-xs text-slate-100"
                                  />
                                  <button type="button" onClick={() => handleSaveEditAccount(acc.id)} className="px-3 py-1.5 bg-emerald-600 text-white rounded-lg text-xs font-bold cursor-pointer">Simpan</button>
                                  <button type="button" onClick={() => setEditingAccountId(null)} className="px-3 py-1.5 bg-slate-800 text-slate-300 rounded-lg text-xs cursor-pointer">Batal</button>
                                </div>
                              ) : (
                                <>
                                  <div className="min-w-0">
                                    <div className="flex items-center gap-2 flex-wrap">
                                      <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-indigo-500/15 text-indigo-300 border border-indigo-500/30">
                                        {PLATFORM_LABELS[acc.platform] || acc.platform}
                                      </span>
                                      <span className="text-xs font-bold text-slate-200">{acc.accountName}</span>
                                      {acc.accountHandle && <span className="text-[11px] text-slate-500">{acc.accountHandle}</span>}
                                      <span className={`px-1.5 py-0.5 rounded text-[9px] font-bold border ${
                                        acc.status === 'connected'
                                          ? 'bg-emerald-500/15 text-emerald-300 border-emerald-500/30'
                                          : 'bg-slate-800 text-slate-400 border-slate-700'
                                      }`}>
                                        {acc.status === 'connected' ? 'OAuth Aktif' : 'Manual'}
                                      </span>
                                    </div>
                                    {acc.metadata?.storeUrl && (
                                      <a href={acc.metadata.storeUrl} target="_blank" rel="noopener noreferrer" className="text-[11px] text-indigo-400 hover:underline mt-1 inline-block">
                                        {acc.metadata.storeUrl}
                                      </a>
                                    )}
                                  </div>
                                  <div className="flex items-center gap-2 shrink-0">
                                    <button
                                      type="button"
                                      onClick={() => { setEditingAccountId(acc.id); setEditAccName(acc.accountName); setEditAccHandle(acc.accountHandle || '') }}
                                      className="px-2.5 py-1 rounded-lg text-[11px] bg-slate-800 hover:bg-slate-700 text-slate-300 cursor-pointer"
                                    >
                                      Edit
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() => handleDeleteAccount(acc.id, acc.accountName)}
                                      className="px-2.5 py-1 rounded-lg text-[11px] bg-red-500/10 hover:bg-red-500/20 text-red-400 cursor-pointer"
                                    >
                                      Hapus
                                    </button>
                                  </div>
                                </>
                              )}
                            </div>
                          ))}
                        </div>
                      )}
                    </div>

                    {isStoreOrHybrid && (
                      <div>
                        <h4 className="text-[11px] font-bold uppercase tracking-wider text-slate-400 mb-2">
                          Akun Toko / Marketplace ({marketplaceAccounts.length})
                        </h4>
                        {marketplaceAccounts.length === 0 ? (
                          <p className="text-xs text-slate-500 py-3">Belum ada akun marketplace (Shopee / Tokopedia / TikTok Shop).</p>
                        ) : (
                          <div className="space-y-2">
                            {marketplaceAccounts.map((acc) => (
                              <div key={acc.id} className="p-3 rounded-xl bg-slate-950/60 border border-slate-800 flex items-center justify-between gap-3">
                                <div className="min-w-0">
                                  <div className="flex items-center gap-2 flex-wrap">
                                    <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-emerald-500/15 text-emerald-300 border border-emerald-500/30">
                                      {PLATFORM_LABELS[acc.platform] || acc.platform}
                                    </span>
                                    <span className="text-xs font-bold text-slate-200">{acc.accountName}</span>
                                    {acc.accountHandle && <span className="text-[11px] text-slate-500">{acc.accountHandle}</span>}
                                  </div>
                                  {acc.metadata?.storeUrl && (
                                    <a href={acc.metadata.storeUrl} target="_blank" rel="noopener noreferrer" className="text-[11px] text-emerald-400 hover:underline mt-1 inline-block">
                                      {acc.metadata.storeUrl}
                                    </a>
                                  )}
                                </div>
                                <button
                                  type="button"
                                  onClick={() => handleDeleteAccount(acc.id, acc.accountName)}
                                  className="px-2.5 py-1 rounded-lg text-[11px] bg-red-500/10 hover:bg-red-500/20 text-red-400 cursor-pointer shrink-0"
                                >
                                  Hapus
                                </button>
                              </div>
                            ))}
                          </div>
                        )}
                      </div>
                    )}
                  </div>
                </div>
              )}

              {/* TAB 2.5: UNIVERSAL WORKSPACE ASSET LIBRARY (ALL WORKSPACE TYPES) */}
              {activeTab === 'assets' && (
                <WorkspaceAssetLibrary
                  key={currentBrand.id}
                  brandId={currentBrand.id}
                  brandName={currentBrand.name}
                  onChanged={() => { refreshBrands(); loadDetail(selectedId) }}
                />
              )}

              {/* TAB 3: PRODUCT CATALOG (ONLY FOR STORE / HYBRID) */}
              {activeTab === 'products' && isStoreOrHybrid && (
                <div className="space-y-5">
                  <div className="flex items-center justify-between">
                    <div>
                      <h3 className="text-xs font-bold text-slate-200">Katalog Produk &amp; Aset Jualan</h3>
                      <p className="text-[11px] text-slate-500">Simpan foto produk, katalog PDF, harga, dan link affiliate agar langsung siap dipakai di AI Video Studio.</p>
                    </div>
                    <button
                      type="button"
                      onClick={openCreateProduct}
                      className="px-3.5 py-2 bg-emerald-600 hover:bg-emerald-500 text-white rounded-xl text-xs font-bold cursor-pointer"
                    >
                      + Tambah Produk
                    </button>
                  </div>

                  {showProductForm && (
                    <form onSubmit={handleSaveProduct} className="p-5 rounded-xl bg-slate-950/70 border border-emerald-500/30 space-y-4">
                      <div className="flex items-center justify-between border-b border-slate-800 pb-2">
                        <h4 className="text-xs font-bold text-emerald-300">
                          {editingProduct ? `Edit Produk: ${editingProduct.name}` : 'Tambah Produk Baru'}
                        </h4>
                        <button type="button" onClick={() => setShowProductForm(false)} className="text-xs text-slate-400 hover:text-slate-200 cursor-pointer">Batal</button>
                      </div>

                      <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                        <div className="space-y-1">
                          <label className="block text-[10px] font-bold text-slate-400 uppercase">Nama Produk *</label>
                          <input
                            type="text"
                            required
                            value={prodName}
                            onChange={(e) => setProdName(e.target.value)}
                            placeholder="Contoh: Sepatu Running Pro X1"
                            className="w-full px-3 py-2 bg-slate-900 border border-slate-800 rounded-lg text-xs text-slate-100 focus:outline-none focus:border-emerald-500"
                          />
                        </div>
                        <div className="space-y-1">
                          <label className="block text-[10px] font-bold text-slate-400 uppercase">Marketplace Utama</label>
                          <select
                            value={prodMarketplace}
                            onChange={(e) => setProdMarketplace(e.target.value)}
                            className="w-full px-3 py-2 bg-slate-900 border border-slate-800 rounded-lg text-xs text-slate-100 focus:outline-none focus:border-emerald-500"
                          >
                            {MARKETPLACE_PLATFORMS.map((m) => (
                              <option key={m.value} value={m.value}>{m.label}</option>
                            ))}
                          </select>
                        </div>
                      </div>

                      <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                        <div className="space-y-1">
                          <label className="block text-[10px] font-bold text-slate-400 uppercase">Harga Normal (Rp)</label>
                          <input
                            type="number"
                            min="0"
                            value={prodPrice}
                            onChange={(e) => setProdPrice(e.target.value)}
                            placeholder="350000"
                            className="w-full px-3 py-2 bg-slate-900 border border-slate-800 rounded-lg text-xs text-slate-100 focus:outline-none focus:border-emerald-500"
                          />
                        </div>
                        <div className="space-y-1">
                          <label className="block text-[10px] font-bold text-slate-400 uppercase">Harga Promo (Rp)</label>
                          <input
                            type="number"
                            min="0"
                            value={prodPromoPrice}
                            onChange={(e) => setProdPromoPrice(e.target.value)}
                            placeholder="199000"
                            className="w-full px-3 py-2 bg-slate-900 border border-slate-800 rounded-lg text-xs text-slate-100 focus:outline-none focus:border-emerald-500"
                          />
                        </div>
                      </div>

                      <div className="space-y-1">
                        <label className="block text-[10px] font-bold text-slate-400 uppercase">Deskripsi &amp; Keunggulan Produk</label>
                        <textarea
                          rows={3}
                          value={prodDesc}
                          onChange={(e) => setProdDesc(e.target.value)}
                          placeholder="Tulis keunggulan utama, bahan, target pembeli, dan pain point yang diselesaikan..."
                          className="w-full px-3 py-2 bg-slate-900 border border-slate-800 rounded-lg text-xs text-slate-100 focus:outline-none focus:border-emerald-500 resize-none"
                        />
                      </div>

                      <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                        <div className="space-y-1">
                          <label className="block text-[10px] font-bold text-slate-400 uppercase">URL Produk</label>
                          <input
                            type="url"
                            value={prodUrl}
                            onChange={(e) => setProdUrl(e.target.value)}
                            placeholder="https://shopee.co.id/..."
                            className="w-full px-3 py-2 bg-slate-900 border border-slate-800 rounded-lg text-xs text-slate-100 focus:outline-none focus:border-emerald-500"
                          />
                        </div>
                        <div className="space-y-1">
                          <label className="block text-[10px] font-bold text-slate-400 uppercase">URL Affiliate</label>
                          <input
                            type="url"
                            value={prodAffUrl}
                            onChange={(e) => setProdAffUrl(e.target.value)}
                            placeholder="https://s.shopee.co.id/..."
                            className="w-full px-3 py-2 bg-slate-900 border border-slate-800 rounded-lg text-xs text-slate-100 focus:outline-none focus:border-emerald-500"
                          />
                        </div>
                      </div>

                      {/* Existing Assets when editing */}
                      {editingProduct && editingProduct.assets?.length > 0 && (
                        <div className="space-y-1.5">
                          <label className="block text-[10px] font-bold text-slate-400 uppercase">Aset Tersimpan</label>
                          <div className="flex flex-wrap gap-2">
                            {editingProduct.assets.map((a) => {
                              const markedRemove = removeAssetIds.includes(a.id)
                              return (
                                <div key={a.id} className={`flex items-center gap-2 px-2.5 py-1.5 rounded-lg border text-[11px] ${markedRemove ? 'bg-red-500/10 border-red-500/40 line-through text-red-400' : 'bg-slate-900 border-slate-700 text-slate-300'}`}>
                                  <span>{a.type.toUpperCase()}</span>
                                  <span className="truncate max-w-[140px]">{a.originalName}</span>
                                  <button
                                    type="button"
                                    onClick={() => setRemoveAssetIds((prev) => markedRemove ? prev.filter((x) => x !== a.id) : [...prev, a.id])}
                                    className="text-red-400 hover:text-red-300 cursor-pointer"
                                  >
                                    {markedRemove ? 'Batal' : '✕'}
                                  </button>
                                </div>
                              )
                            })}
                          </div>
                        </div>
                      )}

                      <div className="space-y-1">
                        <label className="block text-[10px] font-bold text-slate-400 uppercase">Upload Aset Produk (Foto / PDF / Klip MP4 — maks 10 file)</label>
                        <input
                          type="file"
                          multiple
                          accept=".jpg,.jpeg,.png,.webp,.pdf,.mp4,.mov"
                          onChange={(e) => setProdAssetFiles(Array.from(e.target.files || []))}
                          className="w-full px-3 py-2 bg-slate-900 border border-slate-800 rounded-lg text-xs text-slate-400 file:mr-2 file:py-1 file:px-2.5 file:rounded-lg file:border-0 file:bg-emerald-600/20 file:text-emerald-300 file:text-[11px] cursor-pointer"
                        />
                        {prodAssetFiles.length > 0 && (
                          <p className="text-[11px] text-emerald-400">{prodAssetFiles.length} file baru dipilih</p>
                        )}
                      </div>

                      <div className="flex justify-end gap-2">
                        <button
                          type="submit"
                          disabled={savingProd || !prodName.trim()}
                          className="px-5 py-2 bg-emerald-600 hover:bg-emerald-500 disabled:opacity-50 text-white rounded-xl text-xs font-bold cursor-pointer"
                        >
                          {savingProd ? 'Menyimpan...' : editingProduct ? 'Simpan Perubahan' : 'Simpan Produk'}
                        </button>
                      </div>
                    </form>
                  )}

                  {/* Product Grid */}
                  {(detail?.products || []).length === 0 ? (
                    <div className="py-12 text-center text-xs text-slate-500 border border-dashed border-slate-800 rounded-xl">
                      Belum ada produk di katalog toko ini. Klik <strong>+ Tambah Produk</strong> untuk mulai menyimpan foto, PDF, harga &amp; link produk.
                    </div>
                  ) : (
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                      {detail.products.map((prod) => (
                        <div key={prod.id} className="p-4 rounded-xl bg-slate-950/60 border border-slate-800 space-y-3 flex flex-col justify-between">
                          <div className="space-y-2">
                            <div className="flex items-start justify-between gap-2">
                              <div>
                                <h4 className="text-sm font-bold text-slate-100">{prod.name}</h4>
                                <span className="inline-block mt-1 px-2 py-0.5 rounded text-[10px] font-bold bg-emerald-500/15 text-emerald-300 border border-emerald-500/30">
                                  {PLATFORM_LABELS[prod.marketplace] || prod.marketplace}
                                </span>
                              </div>
                              <div className="text-right">
                                {prod.promoPrice !== null ? (
                                  <>
                                    <div className="text-xs font-bold text-emerald-400">{formatRupiah(prod.promoPrice)}</div>
                                    {prod.price !== null && (
                                      <div className="text-[10px] text-slate-500 line-through">{formatRupiah(prod.price)}</div>
                                    )}
                                  </>
                                ) : (
                                  <div className="text-xs font-bold text-slate-200">{formatRupiah(prod.price)}</div>
                                )}
                              </div>
                            </div>

                            {prod.description && (
                              <p className="text-xs text-slate-400 line-clamp-2">{prod.description}</p>
                            )}

                            {/* Assets Preview */}
                            {prod.assets?.length > 0 && (
                              <div className="flex flex-wrap gap-2 pt-1">
                                {prod.assets.map((a) => (
                                  a.type === 'image' ? (
                                    <a key={a.id} href={a.url} target="_blank" rel="noopener noreferrer" title={a.originalName}>
                                      <img src={a.url} alt={a.originalName} className="w-12 h-12 rounded-lg object-cover border border-slate-700 hover:border-indigo-400" />
                                    </a>
                                  ) : (
                                    <a
                                      key={a.id}
                                      href={a.url}
                                      target="_blank"
                                      rel="noopener noreferrer"
                                      className="px-2.5 py-1.5 rounded-lg bg-slate-900 border border-slate-700 hover:border-indigo-400 text-[10px] font-semibold text-slate-300 inline-flex items-center gap-1"
                                    >
                                      <span>{a.type === 'pdf' ? '📄 PDF' : '🎬 Video'}</span>
                                      <span className="truncate max-w-[90px]">{a.originalName}</span>
                                    </a>
                                  )
                                ))}
                              </div>
                            )}
                          </div>

                          <div className="flex items-center justify-between pt-2 border-t border-slate-800/80">
                            <div className="flex items-center gap-2 text-[11px]">
                              {prod.affiliateUrl && (
                                <a href={prod.affiliateUrl} target="_blank" rel="noopener noreferrer" className="text-emerald-400 hover:underline">Link Affiliate</a>
                              )}
                              {prod.productUrl && (
                                <a href={prod.productUrl} target="_blank" rel="noopener noreferrer" className="text-indigo-400 hover:underline">Link Produk</a>
                              )}
                            </div>
                            <div className="flex items-center gap-1.5">
                              <button
                                type="button"
                                onClick={() => openEditProduct(prod)}
                                className="px-2.5 py-1 rounded-lg text-[11px] bg-slate-800 hover:bg-slate-700 text-slate-300 cursor-pointer"
                              >
                                Edit
                              </button>
                              <button
                                type="button"
                                onClick={() => handleDeleteProduct(prod)}
                                className="px-2.5 py-1 rounded-lg text-[11px] bg-red-500/10 hover:bg-red-500/20 text-red-400 cursor-pointer"
                              >
                                Hapus
                              </button>
                            </div>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  )
}
