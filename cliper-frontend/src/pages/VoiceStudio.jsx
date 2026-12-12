import { useState, useEffect, useCallback } from 'react'
import { useSearchParams } from 'react-router-dom'
import { useBrands } from '../context/BrandContext'
import VoiceRecorderWidget from '../components/Voice/VoiceRecorderWidget'
import {
  getBrandDetail,
  getVoiceGuideScripts,
  getVoiceProviders,
  saveVoiceProviderConfig,
  clearVoiceProviderKey,
  testVoiceProvider,
  getVoiceProfiles,
  createVoiceProfile,
  updateVoiceProfile,
  deleteVoiceProfile,
  previewVoiceProfile,
} from '../services/api'

function VoiceProviderCard({ providerMeta, onUpdated, onNotify }) {
  const [apiKey, setApiKey] = useState('')
  const [baseUrl, setBaseUrl] = useState(providerMeta.baseUrl || providerMeta.defaultBaseUrl || '')
  const [saving, setSaving] = useState(false)
  const [testing, setTesting] = useState(false)
  const [testResult, setTestResult] = useState(null)

  const handleSave = async (e) => {
    e.preventDefault()
    setSaving(true)
    setTestResult(null)
    try {
      await saveVoiceProviderConfig(providerMeta.provider, {
        ...(apiKey.trim() ? { apiKey: apiKey.trim() } : {}),
        ...(providerMeta.supportsBaseUrl ? { baseUrl: baseUrl.trim() } : {}),
      })
      setApiKey('')
      await onUpdated()
      onNotify('success', `Konfigurasi ${providerMeta.name} berhasil disimpan`)
    } catch (err) {
      onNotify('error', err.response?.data?.error || 'Gagal menyimpan konfigurasi')
    } finally {
      setSaving(false)
    }
  }

  const handleClear = async () => {
    if (!window.confirm(`Hapus API Key ${providerMeta.name}?`)) return
    try {
      await clearVoiceProviderKey(providerMeta.provider)
      await onUpdated()
      setTestResult(null)
      onNotify('success', `API Key ${providerMeta.name} dihapus`)
    } catch (err) {
      onNotify('error', err.response?.data?.error || 'Gagal menghapus key')
    }
  }

  const handleTest = async () => {
    setTesting(true)
    setTestResult(null)
    try {
      const res = await testVoiceProvider(providerMeta.provider, {
        ...(apiKey.trim() ? { apiKey: apiKey.trim() } : {}),
        ...(providerMeta.supportsBaseUrl ? { baseUrl: baseUrl.trim() } : {}),
      })
      setTestResult(res.data)
    } catch (err) {
      setTestResult({ valid: false, message: err.response?.data?.message || err.message })
    } finally {
      setTesting(false)
    }
  }

  return (
    <form onSubmit={handleSave} className="rounded-2xl bg-slate-900/65 border border-slate-800 p-5 space-y-4">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="space-y-1 max-w-2xl">
          <div className="flex flex-wrap items-center gap-2">
            <h3 className="text-sm font-extrabold text-slate-100">{providerMeta.name}</h3>
            {providerMeta.sharesVideoEngineKey && (
              <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-indigo-500/15 text-indigo-300 border border-indigo-500/30">
                1 Saldo dengan AI Video
              </span>
            )}
          </div>
          <p className="text-xs text-slate-400 leading-relaxed">{providerMeta.tagline}</p>
        </div>

        <span
          className={`px-2.5 py-1 rounded-full text-[10px] font-bold border shrink-0 ${
            providerMeta.configured
              ? 'bg-emerald-500/15 text-emerald-300 border-emerald-500/30'
              : 'bg-slate-800 text-slate-400 border-slate-700'
          }`}
        >
          {providerMeta.configured ? `Aktif (${providerMeta.keyPreview || 'Siap'})` : 'Belum Diatur'}
        </span>
      </div>

      {providerMeta.requiresApiKey && (
        <div className="space-y-1">
          <label className="block text-[10px] font-bold uppercase text-slate-400">
            API Key {providerMeta.sharesVideoEngineKey ? '(Berbagi dengan Engine Fal.ai Video)' : ''}
          </label>
          <input
            type="password"
            value={apiKey}
            onChange={(e) => setApiKey(e.target.value)}
            placeholder={providerMeta.hasKey ? `Tersimpan (${providerMeta.keyPreview}) — isi untuk ganti` : 'Masukkan API Key...'}
            className="w-full px-3.5 py-2 bg-slate-950 border border-slate-800 rounded-xl text-xs text-slate-100 placeholder:text-slate-600 focus:outline-none focus:border-indigo-500"
          />
        </div>
      )}

      {providerMeta.supportsBaseUrl && (
        <div className="space-y-1">
          <label className="block text-[10px] font-bold uppercase text-slate-400">Endpoint HTTP POST</label>
          <input
            type="url"
            value={baseUrl}
            onChange={(e) => setBaseUrl(e.target.value)}
            placeholder="https://voice-gpu.domainanda.com/tts"
            className="w-full px-3.5 py-2 bg-slate-950 border border-slate-800 rounded-xl text-xs text-slate-100 placeholder:text-slate-600 focus:outline-none focus:border-indigo-500"
          />
        </div>
      )}

      <div className="flex flex-wrap items-center gap-2">
        <button
          type="submit"
          disabled={saving}
          className="px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-500 disabled:opacity-50 text-white text-xs font-bold cursor-pointer"
        >
          {saving ? 'Menyimpan...' : 'Simpan Konfigurasi'}
        </button>

        <button
          type="button"
          disabled={testing}
          onClick={handleTest}
          className="px-3.5 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 border border-slate-700 text-slate-200 text-xs font-semibold cursor-pointer"
        >
          {testing ? 'Menguji...' : 'Test Koneksi'}
        </button>

        {providerMeta.hasKey && (
          <button
            type="button"
            onClick={handleClear}
            className="ml-auto px-3 py-2 rounded-xl text-xs font-semibold text-red-400 hover:bg-red-500/10 cursor-pointer"
          >
            Hapus Key
          </button>
        )}
      </div>

      {testResult && (
        <div
          className={`p-3 rounded-xl text-xs border ${
            testResult.valid
              ? 'bg-emerald-500/10 border-emerald-500/30 text-emerald-300'
              : 'bg-red-500/10 border-red-500/30 text-red-300'
          }`}
        >
          {testResult.message}
        </div>
      )}
    </form>
  )
}

export default function VoiceStudio() {
  const { brands, activeBrandId } = useBrands()
  const [searchParams, setSearchParams] = useSearchParams()

  const activeTab = searchParams.get('tab') === 'providers' ? 'providers' : 'profiles'
  const initialBrandParam = searchParams.get('brandId')

  const [brandFilter, setBrandFilter] = useState(() => initialBrandParam || activeBrandId || 'all')
  const [voices, setVoices] = useState([])
  const [providers, setProviders] = useState([])
  const [guideScripts, setGuideScripts] = useState([])
  const [loading, setLoading] = useState(true)
  const [feedback, setFeedback] = useState(null)

  // Modal Create/Edit Voice Profile State
  const [showFormModal, setShowFormModal] = useState(false)
  const [editingVoice, setEditingVoice] = useState(null)
  const [inputMode, setInputMode] = useState('record') // 'record' | 'upload'
  const [sampleFile, setSampleFile] = useState(null)
  const [formName, setFormName] = useState('')
  const [formBrandId, setFormBrandId] = useState('')
  const [formAccountId, setFormAccountId] = useState('')
  const [formAccounts, setFormAccounts] = useState([])
  const [formDescription, setFormDescription] = useState('')
  const [formGender, setFormGender] = useState('male')
  const [formProvider, setFormProvider] = useState('fal')
  const [formModelId, setFormModelId] = useState('fal-ai/minimax/speech-02-hd')
  const [formRefText, setFormRefText] = useState('')
  const [formAutoTranscribe, setFormAutoTranscribe] = useState(true)
  const [formSpeed, setFormSpeed] = useState(1.0)
  const [formEmotion, setFormEmotion] = useState('')
  const [formIsDefault, setFormIsDefault] = useState(true)
  const [formConsent, setFormConsent] = useState(true)
  const [savingVoice, setSavingVoice] = useState(false)

  // Preview 1-Sentence Modal State
  const [previewTarget, setPreviewTarget] = useState(null)
  const [previewText, setPreviewText] = useState('Halo semuanya! Ini adalah uji coba suara kloningan saya yang siap dipakai untuk banyak video konten.')
  const [previewLoading, setPreviewLoading] = useState(false)
  const [previewAudioUrl, setPreviewAudioUrl] = useState('')
  const [previewError, setPreviewError] = useState(null)

  const notify = (type, message) => {
    setFeedback({ type, message })
    setTimeout(() => setFeedback(null), 4500)
  }

  const loadData = useCallback(async () => {
    setLoading(true)
    try {
      const [voicesRes, provRes, scriptsRes] = await Promise.all([
        getVoiceProfiles({
          ...(brandFilter && brandFilter !== 'all' ? { brandId: brandFilter } : {}),
        }),
        getVoiceProviders(),
        getVoiceGuideScripts(),
      ])
      setVoices(voicesRes.data?.voices || [])
      setProviders(provRes.data?.providers || [])
      setGuideScripts(scriptsRes.data?.scripts || [])
    } catch (err) {
      notify('error', err.response?.data?.error || 'Gagal memuat pustaka suara')
    } finally {
      setLoading(false)
    }
  }, [brandFilter])

  useEffect(() => {
    let active = true
    Promise.all([
      getVoiceProfiles({
        ...(brandFilter && brandFilter !== 'all' ? { brandId: brandFilter } : {}),
      }),
      getVoiceProviders(),
      getVoiceGuideScripts(),
    ])
      .then(([voicesRes, provRes, scriptsRes]) => {
        if (!active) return
        setVoices(voicesRes.data?.voices || [])
        setProviders(provRes.data?.providers || [])
        setGuideScripts(scriptsRes.data?.scripts || [])
      })
      .catch((err) => {
        if (active) setFeedback({ type: 'error', message: err.response?.data?.error || 'Gagal memuat pustaka suara' })
      })
      .finally(() => {
        if (active) setLoading(false)
      })
    return () => { active = false }
  }, [brandFilter])

  // Load Brand Accounts dynamically when modal formBrandId changes
  useEffect(() => {
    if (!showFormModal || !formBrandId) {
      Promise.resolve().then(() => setFormAccounts([]))
      return
    }
    let active = true
    getBrandDetail(formBrandId)
      .then((res) => {
        if (active) setFormAccounts(res.data?.accounts || [])
      })
      .catch(() => {
        if (active) setFormAccounts([])
      })
    return () => { active = false }
  }, [showFormModal, formBrandId])

  const setTab = (tab) => {
    const next = new URLSearchParams(searchParams)
    if (tab === 'profiles') next.delete('tab')
    else next.set('tab', tab)
    setSearchParams(next, { replace: true })
  }

  const openCreateModal = () => {
    setEditingVoice(null)
    setInputMode('record')
    setSampleFile(null)
    setFormName('')
    setFormBrandId(brandFilter !== 'all' && brandFilter !== 'global' ? brandFilter : (activeBrandId || ''))
    setFormAccountId('')
    setFormDescription('')
    setFormGender('male')
    setFormProvider('fal')
    setFormModelId('fal-ai/minimax/speech-02-hd')
    setFormRefText('')
    setFormAutoTranscribe(true)
    setFormSpeed(1.0)
    setFormEmotion('')
    setFormIsDefault(true)
    setFormConsent(true)
    setShowFormModal(true)
  }

  const openEditModal = (voice) => {
    setEditingVoice(voice)
    setInputMode('upload')
    setSampleFile(null)
    setFormName(voice.name || '')
    setFormBrandId(voice.brandId || '')
    setFormAccountId(voice.brandAccountId || '')
    setFormDescription(voice.description || '')
    setFormGender(voice.gender || 'male')
    setFormProvider(voice.provider || 'fal')
    setFormModelId(voice.modelId || 'fal-ai/minimax/speech-02-hd')
    setFormRefText(voice.referenceText || '')
    setFormAutoTranscribe(false)
    setFormSpeed(Number(voice.settings?.speed) || 1.0)
    setFormEmotion(voice.settings?.emotion || '')
    setFormIsDefault(Boolean(voice.isDefault))
    setFormConsent(true)
    setShowFormModal(true)
  }

  const selectedProviderMeta = providers.find((p) => p.provider === formProvider) || providers[0]

  const handleSaveVoice = async (e) => {
    e.preventDefault()
    if (!formName.trim()) return notify('error', 'Nama profil suara wajib diisi')
    if (!editingVoice && !sampleFile) {
      return notify('error', 'Silakan rekam suara atau pilih berkas sampel audio terlebih dahulu')
    }

    setSavingVoice(true)
    try {
      const form = new FormData()
      form.append('name', formName.trim())
      form.append('brandId', formBrandId || '')
      form.append('brandAccountId', formBrandId ? (formAccountId || '') : '')
      form.append('description', formDescription.trim())
      form.append('gender', formGender)
      form.append('provider', formProvider)
      form.append('modelId', formModelId)
      form.append('referenceText', formRefText.trim())
      form.append('autoTranscribe', String(formAutoTranscribe))
      form.append('isDefault', String(formIsDefault))
      form.append('consentConfirmed', String(formConsent))
      form.append('settings', JSON.stringify({
        speed: Number(formSpeed) || 1.0,
        ...(formEmotion ? { emotion: formEmotion } : {}),
      }))
      if (sampleFile) {
        form.append('sample', sampleFile)
      }

      if (editingVoice) {
        await updateVoiceProfile(editingVoice.id, form)
        notify('success', `Profil suara "${formName}" diperbarui`)
      } else {
        await createVoiceProfile(form)
        notify('success', `Sampel suara "${formName}" diolah FFmpeg & siap digunakan untuk banyak video!`)
      }

      setShowFormModal(false)
      await loadData()
    } catch (err) {
      notify('error', err.response?.data?.error || 'Gagal menyimpan profil suara')
    } finally {
      setSavingVoice(false)
    }
  }

  const handleDeleteVoice = async (voice) => {
    if (!window.confirm(`Hapus profil suara "${voice.name}" beserta file sampelnya?`)) return
    try {
      await deleteVoiceProfile(voice.id)
      await loadData()
      notify('success', `Profil suara "${voice.name}" dihapus`)
    } catch (err) {
      notify('error', err.response?.data?.error || 'Gagal menghapus profil suara')
    }
  }

  const handleSetDefault = async (voice) => {
    try {
      await updateVoiceProfile(voice.id, { isDefault: true })
      await loadData()
      notify('success', `"${voice.name}" dijadikan suara default`)
    } catch (err) {
      notify('error', err.response?.data?.error || 'Gagal mengatur suara default')
    }
  }

  const handleGeneratePreview = async (e) => {
    e.preventDefault()
    if (!previewTarget || !previewText.trim()) return
    setPreviewLoading(true)
    setPreviewError(null)
    setPreviewAudioUrl('')
    try {
      const res = await previewVoiceProfile(previewTarget.id, previewText.trim())
      setPreviewAudioUrl(res.data.audioDataUrl)
    } catch (err) {
      setPreviewError(err.response?.data?.error || 'Gagal menghasilkan audio uji coba')
    } finally {
      setPreviewLoading(false)
    }
  }

  const falProvider = providers.find((p) => p.provider === 'fal')

  return (
    <div className="space-y-6">
      {/* Header Banner */}
      <div className="rounded-3xl bg-slate-900/65 border border-slate-800 p-5 sm:p-6 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="space-y-1.5 max-w-2xl">
          <div className="inline-flex items-center gap-2 px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-indigo-500/15 text-indigo-300 border border-indigo-500/30">
            Sampel Suara AI • 1 Sampel = Banyak Video
          </div>
          <h2 className="text-lg sm:text-xl font-extrabold text-slate-100">
            Pustaka Sampel Suara &amp; Voice Cloning
          </h2>
          <p className="text-xs text-slate-400 leading-relaxed">
            Rekam atau unggah contoh suara Anda (15–60 detik) lalu tempelkan ke <strong>Brand</strong> atau <strong>Akun tertentu</strong>.
            Nantinya AI Video Studio &amp; Clipper otomatis membuat narasi Voice Over baru memakai karakter suara ini.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={openCreateModal}
            className="px-4 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-bold shadow-lg shadow-indigo-600/20 cursor-pointer"
          >
            + Rekam / Upload Sampel Suara
          </button>
        </div>
      </div>

      {/* Tabs + Fal 1-Key Badge */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex bg-slate-900/50 p-1.5 rounded-2xl border border-slate-800">
          <button
            type="button"
            onClick={() => setTab('profiles')}
            className={`px-4 py-2 rounded-xl text-xs font-bold transition-all cursor-pointer ${
              activeTab === 'profiles'
                ? 'bg-indigo-600 text-white shadow-md'
                : 'text-slate-400 hover:text-slate-200'
            }`}
          >
            🎙️ Sampel Suara ({voices.length})
          </button>
          <button
            type="button"
            onClick={() => setTab('providers')}
            className={`px-4 py-2 rounded-xl text-xs font-bold transition-all cursor-pointer ${
              activeTab === 'providers'
                ? 'bg-indigo-600 text-white shadow-md'
                : 'text-slate-400 hover:text-slate-200'
            }`}
          >
            🔑 Provider Suara ({providers.filter((p) => p.configured).length}/{providers.length} Siap)
          </button>
        </div>

        <div className={`px-3 py-1.5 rounded-xl border text-[11px] font-semibold ${
          falProvider?.configured
            ? 'bg-emerald-500/10 border-emerald-500/30 text-emerald-300'
            : 'bg-amber-500/10 border-amber-500/30 text-amber-300'
        }`}>
          {falProvider?.configured
            ? '✓ API Key Fal.ai sudah aktif (1 saldo untuk AI Video + Voice Cloning)'
            : 'Tip: Isi 1 API Key Fal.ai di tab Provider Suara untuk Video AI + Voice Cloning'}
        </div>
      </div>

      {feedback && (
        <div className={`p-3.5 rounded-xl border text-xs font-medium ${
          feedback.type === 'success'
            ? 'bg-emerald-500/10 border-emerald-500/30 text-emerald-300'
            : 'bg-red-500/10 border-red-500/30 text-red-300'
        }`}>
          {feedback.message}
        </div>
      )}

      {/* TAB 1: VOICE PROFILES LIST */}
      {activeTab === 'profiles' && (
        <div className="space-y-5">
          {/* Brand Scope Filter */}
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-[11px] font-bold uppercase text-slate-400 mr-1">Filter Brand:</span>
            <button
              type="button"
              onClick={() => setBrandFilter('all')}
              className={`px-3 py-1.5 rounded-xl text-xs font-bold border cursor-pointer ${
                brandFilter === 'all'
                  ? 'bg-indigo-600/20 border-indigo-500 text-indigo-200'
                  : 'bg-slate-900/60 border-slate-800 text-slate-400 hover:text-slate-200'
              }`}
            >
              Semua
            </button>
            <button
              type="button"
              onClick={() => setBrandFilter('global')}
              className={`px-3 py-1.5 rounded-xl text-xs font-bold border cursor-pointer ${
                brandFilter === 'global'
                  ? 'bg-indigo-600/20 border-indigo-500 text-indigo-200'
                  : 'bg-slate-900/60 border-slate-800 text-slate-400 hover:text-slate-200'
              }`}
            >
              Global
            </button>
            {brands.map((b) => (
              <button
                key={b.id}
                type="button"
                onClick={() => setBrandFilter(b.id)}
                className={`px-3 py-1.5 rounded-xl text-xs font-bold border cursor-pointer ${
                  brandFilter === b.id
                    ? 'bg-indigo-600/20 border-indigo-500 text-indigo-200'
                    : 'bg-slate-900/60 border-slate-800 text-slate-400 hover:text-slate-200'
                }`}
              >
                {b.name}
              </button>
            ))}
          </div>

          {loading ? (
            <div className="py-12 text-center text-xs text-slate-500">Memuat daftar sampel suara...</div>
          ) : voices.length === 0 ? (
            <div className="rounded-2xl bg-slate-900/50 border border-dashed border-slate-800 p-10 text-center space-y-3">
              <h3 className="text-sm font-bold text-slate-200">Belum ada sampel suara tersimpan</h3>
              <p className="text-xs text-slate-400 max-w-md mx-auto">
                Rekam suara Anda selama 15–45 detik atau unggah file contoh suara untuk mengaktifkan fitur Voice Cloning per Brand/Akun.
              </p>
              <button
                type="button"
                onClick={openCreateModal}
                className="px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-bold cursor-pointer"
              >
                + Buat Sampel Suara Pertama
              </button>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
              {voices.map((v) => (
                <div key={v.id} className="rounded-2xl bg-slate-900/65 border border-slate-800 p-5 flex flex-col justify-between gap-4">
                  <div className="space-y-3">
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-1.5 mb-1">
                          {v.brandName ? (
                            <span className="px-2 py-0.5 rounded-md text-[10px] font-bold bg-indigo-500/15 text-indigo-300 border border-indigo-500/30">
                              {v.brandName}
                            </span>
                          ) : (
                            <span className="px-2 py-0.5 rounded-md text-[10px] font-bold bg-slate-800 text-slate-300 border border-slate-700">
                              Global
                            </span>
                          )}
                          {v.accountName && (
                            <span className="px-2 py-0.5 rounded-md text-[10px] font-bold bg-sky-500/15 text-sky-300 border border-sky-500/30">
                              {v.accountPlatform ? `${v.accountPlatform.toUpperCase()} • ` : ''}{v.accountName}
                            </span>
                          )}
                          {v.isDefault && (
                            <span className="px-2 py-0.5 rounded-md text-[10px] font-bold bg-amber-500/15 text-amber-300 border border-amber-500/30">
                              ★ Default
                            </span>
                          )}
                        </div>
                        <h3 className="text-sm font-extrabold text-slate-100 truncate">{v.name}</h3>
                        {v.description && (
                          <p className="text-[11px] text-slate-400 mt-0.5 line-clamp-2">{v.description}</p>
                        )}
                      </div>
                    </div>

                    {v.hasSampleFile && (
                      <div className="space-y-1">
                        <div className="flex items-center justify-between text-[10px] text-slate-400">
                          <span>Sampel Audio Master</span>
                          <span>{v.sampleDurationSec ? `${v.sampleDurationSec}s` : 'Siap'}</span>
                        </div>
                        <audio controls src={v.sampleUrl} className="w-full h-9" />
                      </div>
                    )}

                    <div className="flex flex-wrap items-center gap-1.5 text-[10px] text-slate-400">
                      <span className="px-2 py-0.5 rounded bg-slate-950 border border-slate-800 font-semibold text-slate-300">
                        {v.provider}
                      </span>
                      <span className="px-2 py-0.5 rounded bg-slate-950 border border-slate-800 truncate max-w-[180px]">
                        {v.modelId}
                      </span>
                      {v.hasCachedRemoteVoice && (
                        <span className="px-2 py-0.5 rounded bg-emerald-500/10 text-emerald-300 border border-emerald-500/20">
                          Voice ID Terdaftar
                        </span>
                      )}
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-slate-800/80">
                    <button
                      type="button"
                      onClick={() => {
                        setPreviewTarget(v)
                        setPreviewAudioUrl('')
                        setPreviewError(null)
                      }}
                      className="flex-1 py-1.5 px-3 rounded-lg bg-emerald-600/20 hover:bg-emerald-600/30 border border-emerald-500/35 text-emerald-300 text-[11px] font-bold cursor-pointer"
                    >
                      🔊 Uji Suara
                    </button>
                    {!v.isDefault && (
                      <button
                        type="button"
                        onClick={() => handleSetDefault(v)}
                        className="py-1.5 px-2.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-300 text-[11px] font-semibold cursor-pointer"
                      >
                        Default
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => openEditModal(v)}
                      className="py-1.5 px-2.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-300 text-[11px] font-semibold cursor-pointer"
                    >
                      Edit
                    </button>
                    <button
                      type="button"
                      onClick={() => handleDeleteVoice(v)}
                      className="py-1.5 px-2.5 rounded-lg hover:bg-red-500/15 text-red-400 text-[11px] font-semibold cursor-pointer"
                    >
                      Hapus
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* TAB 2: VOICE PROVIDERS */}
      {activeTab === 'providers' && (
        <div className="space-y-4">
          {providers.map((p) => (
            <VoiceProviderCard
              key={p.provider}
              providerMeta={p}
              onUpdated={loadData}
              onNotify={notify}
            />
          ))}
        </div>
      )}

      {/* CREATE / EDIT VOICE PROFILE MODAL */}
      {showFormModal && (
        <div
          className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-center justify-center p-4"
          onClick={() => !savingVoice && setShowFormModal(false)}
        >
          <form
            onSubmit={handleSaveVoice}
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-2xl bg-slate-900 border border-slate-700 rounded-2xl overflow-hidden shadow-2xl max-h-[92vh] flex flex-col"
          >
            <div className="px-5 py-4 border-b border-slate-800 flex items-center justify-between">
              <div>
                <h3 className="text-base font-extrabold text-slate-100">
                  {editingVoice ? `Edit Sampel Suara: ${editingVoice.name}` : 'Tambah Sampel Suara Baru'}
                </h3>
                <p className="text-[11px] text-slate-400">
                  Contoh suara akan dibersihkan &amp; dinormalisasi otomatis untuk dipakai AI di banyak video.
                </p>
              </div>
              <button
                type="button"
                disabled={savingVoice}
                onClick={() => setShowFormModal(false)}
                className="text-slate-400 hover:text-slate-100 cursor-pointer px-2 py-1"
              >
                ✕
              </button>
            </div>

            <div className="p-5 overflow-y-auto space-y-4">
              {/* Record vs Upload Tab */}
              <div className="space-y-2">
                <label className="block text-[10px] font-bold uppercase text-slate-400">
                  {editingVoice ? 'Ganti Sampel Audio (Opsional)' : '1. Input Sampel Audio (15–60 Detik)'}
                </label>
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => setInputMode('record')}
                    className={`py-2 px-3 rounded-xl border text-xs font-bold cursor-pointer ${
                      inputMode === 'record'
                        ? 'bg-indigo-600/20 border-indigo-500 text-indigo-200'
                        : 'bg-slate-950 border-slate-800 text-slate-400'
                    }`}
                  >
                    🎙️ Rekam Mic Langsung
                  </button>
                  <button
                    type="button"
                    onClick={() => setInputMode('upload')}
                    className={`py-2 px-3 rounded-xl border text-xs font-bold cursor-pointer ${
                      inputMode === 'upload'
                        ? 'bg-indigo-600/20 border-indigo-500 text-indigo-200'
                        : 'bg-slate-950 border-slate-800 text-slate-400'
                    }`}
                  >
                    📁 Upload File Audio
                  </button>
                </div>

                {inputMode === 'record' ? (
                  <VoiceRecorderWidget
                    scripts={guideScripts}
                    disabled={savingVoice}
                    onRecorded={(file, scriptText) => {
                      setSampleFile(file)
                      if (!formRefText.trim() && scriptText) setFormRefText(scriptText)
                    }}
                  />
                ) : (
                  <label className="block p-5 rounded-xl border border-dashed border-slate-700 bg-slate-950/60 hover:border-indigo-500/50 text-center cursor-pointer transition-colors">
                    <div className="text-xs font-bold text-slate-200">
                      {sampleFile ? `✓ File terpilih: ${sampleFile.name}` : 'Klik untuk pilih file suara (.mp3, .wav, .m4a, .ogg, .webm)'}
                    </div>
                    <div className="text-[10px] text-slate-500 mt-1">
                      Minimal 10–15 detik suara jernih tanpa musik latar (maks. 25 MB).
                    </div>
                    <input
                      type="file"
                      accept=".mp3,.wav,.m4a,.ogg,.webm,.aac,.flac,audio/*"
                      onChange={(e) => setSampleFile(e.target.files?.[0] || null)}
                      className="hidden"
                    />
                  </label>
                )}
              </div>

              {/* Name + Gender */}
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div className="sm:col-span-2 space-y-1">
                  <label className="block text-[10px] font-bold uppercase text-slate-400">Nama Profil Suara *</label>
                  <input
                    type="text"
                    required
                    value={formName}
                    onChange={(e) => setFormName(e.target.value)}
                    placeholder="Contoh: Suara Founder Toko Sepatu / Host Edukasi"
                    className="w-full px-3 py-2 bg-slate-950 border border-slate-800 rounded-xl text-xs text-slate-100 focus:outline-none focus:border-indigo-500"
                  />
                </div>
                <div className="space-y-1">
                  <label className="block text-[10px] font-bold uppercase text-slate-400">Karakter Suara</label>
                  <select
                    value={formGender}
                    onChange={(e) => setFormGender(e.target.value)}
                    className="w-full px-3 py-2 bg-slate-950 border border-slate-800 rounded-xl text-xs text-slate-100"
                  >
                    <option value="male">Pria</option>
                    <option value="female">Wanita</option>
                    <option value="neutral">Netral</option>
                  </select>
                </div>
              </div>

              {/* Brand & Account Binding */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="space-y-1">
                  <label className="block text-[10px] font-bold uppercase text-slate-400">Tempel ke Brand / Workspace</label>
                  <select
                    value={formBrandId}
                    onChange={(e) => {
                      setFormBrandId(e.target.value)
                      setFormAccountId('')
                    }}
                    className="w-full px-3 py-2 bg-slate-950 border border-slate-800 rounded-xl text-xs text-slate-100"
                  >
                    <option value="">Global (Semua Workspace)</option>
                    {brands.map((b) => (
                      <option key={b.id} value={b.id}>{b.name}</option>
                    ))}
                  </select>
                </div>

                <div className="space-y-1">
                  <label className="block text-[10px] font-bold uppercase text-slate-400">Khusus Akun Sosmed / Toko (Opsional)</label>
                  <select
                    value={formAccountId}
                    disabled={!formBrandId}
                    onChange={(e) => setFormAccountId(e.target.value)}
                    className="w-full px-3 py-2 bg-slate-950 border border-slate-800 rounded-xl text-xs text-slate-100 disabled:opacity-50"
                  >
                    <option value="">Semua Akun dalam Brand ini</option>
                    {formAccounts.map((acc) => (
                      <option key={acc.id} value={acc.id}>
                        {acc.platform.toUpperCase()} — {acc.accountName} {acc.accountHandle ? `(${acc.accountHandle})` : ''}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              {/* Provider & Model */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="space-y-1">
                  <label className="block text-[10px] font-bold uppercase text-slate-400">Engine Voice Cloning</label>
                  <select
                    value={formProvider}
                    onChange={(e) => {
                      const nextProv = e.target.value
                      setFormProvider(nextProv)
                      const meta = providers.find((p) => p.provider === nextProv)
                      if (meta?.models?.[0]?.id) setFormModelId(meta.models[0].id)
                    }}
                    className="w-full px-3 py-2 bg-slate-950 border border-slate-800 rounded-xl text-xs text-slate-100"
                  >
                    {providers.map((p) => (
                      <option key={p.provider} value={p.provider}>
                        {p.name} {p.configured ? '✓' : ''}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="space-y-1">
                  <label className="block text-[10px] font-bold uppercase text-slate-400">Model Suara</label>
                  <select
                    value={formModelId}
                    onChange={(e) => setFormModelId(e.target.value)}
                    className="w-full px-3 py-2 bg-slate-950 border border-slate-800 rounded-xl text-xs text-slate-100"
                  >
                    {(selectedProviderMeta?.models || []).map((m) => (
                      <option key={m.id} value={m.id}>
                        {m.name}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              {/* Reference Text & Speed/Emotion */}
              <div className="space-y-1">
                <div className="flex items-center justify-between">
                  <label className="block text-[10px] font-bold uppercase text-slate-400">
                    Transkrip Teks Sampel (Membantu Zero-Shot F5-TTS / Qwen)
                  </label>
                  {!editingVoice && (
                    <label className="flex items-center gap-1.5 text-[10px] text-slate-400 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={formAutoTranscribe}
                        onChange={(e) => setFormAutoTranscribe(e.target.checked)}
                        className="rounded border-slate-700 bg-slate-950 text-indigo-500"
                      />
                      Auto-transkrip jika kosong
                    </label>
                  )}
                </div>
                <textarea
                  rows={2}
                  value={formRefText}
                  onChange={(e) => setFormRefText(e.target.value)}
                  placeholder="Apa yang diucapkan dalam audio sampel..."
                  className="w-full px-3 py-2 bg-slate-950 border border-slate-800 rounded-xl text-xs text-slate-200 resize-none focus:outline-none focus:border-indigo-500"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="space-y-1">
                  <label className="block text-[10px] font-bold uppercase text-slate-400">
                    Kecepatan Bicara ({formSpeed}x)
                  </label>
                  <input
                    type="range"
                    min="0.7"
                    max="1.4"
                    step="0.05"
                    value={formSpeed}
                    onChange={(e) => setFormSpeed(parseFloat(e.target.value))}
                    className="w-full accent-indigo-500"
                  />
                </div>
                <div className="space-y-1">
                  <label className="block text-[10px] font-bold uppercase text-slate-400">Emosi Bawaan (MiniMax)</label>
                  <select
                    value={formEmotion}
                    onChange={(e) => setFormEmotion(e.target.value)}
                    className="w-full px-3 py-2 bg-slate-950 border border-slate-800 rounded-xl text-xs text-slate-100"
                  >
                    <option value="">Otomatis / Netral</option>
                    <option value="happy">Antusias / Ceria</option>
                    <option value="calm">Tenang / Edukatif</option>
                    <option value="sad">Serius / Empati</option>
                  </select>
                </div>
              </div>

              <div className="space-y-2 pt-1">
                <label className="flex items-center gap-2 text-xs text-slate-200 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={formIsDefault}
                    onChange={(e) => setFormIsDefault(e.target.checked)}
                    className="rounded border-slate-700 bg-slate-950 text-indigo-500"
                  />
                  <span>Jadikan suara default untuk Brand/Akun ini</span>
                </label>

                <label className="flex items-start gap-2 text-[11px] text-slate-400 cursor-pointer">
                  <input
                    type="checkbox"
                    required
                    checked={formConsent}
                    onChange={(e) => setFormConsent(e.target.checked)}
                    className="mt-0.5 rounded border-slate-700 bg-slate-950 text-indigo-500"
                  />
                  <span>
                    Saya mengonfirmasi bahwa sampel suara ini adalah suara saya sendiri atau telah mendapat izin pemiliknya untuk digunakan sebagai Voice Over.
                  </span>
                </label>
              </div>
            </div>

            <div className="px-5 py-4 border-t border-slate-800 flex items-center justify-end gap-2">
              <button
                type="button"
                disabled={savingVoice}
                onClick={() => setShowFormModal(false)}
                className="px-4 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-300 text-xs font-semibold cursor-pointer"
              >
                Batal
              </button>
              <button
                type="submit"
                disabled={savingVoice}
                className="px-5 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-500 disabled:opacity-50 text-white text-xs font-bold cursor-pointer"
              >
                {savingVoice ? 'Mengolah Sampel Audio...' : editingVoice ? 'Simpan Perubahan' : 'Olah & Simpan Profil Suara'}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* PREVIEW VOICE SYNTHESIS MODAL */}
      {previewTarget && (
        <div
          className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-center justify-center p-4"
          onClick={() => !previewLoading && setPreviewTarget(null)}
        >
          <form
            onSubmit={handleGeneratePreview}
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-lg bg-slate-900 border border-emerald-500/35 rounded-2xl overflow-hidden shadow-2xl"
          >
            <div className="px-5 py-4 border-b border-slate-800 flex items-center justify-between">
              <div>
                <h3 className="text-sm font-extrabold text-slate-100">Uji Suara Kloningan: {previewTarget.name}</h3>
                <p className="text-[11px] text-slate-400">{previewTarget.provider} • {previewTarget.modelId}</p>
              </div>
              <button
                type="button"
                disabled={previewLoading}
                onClick={() => setPreviewTarget(null)}
                className="text-slate-400 hover:text-slate-100 cursor-pointer"
              >
                ✕
              </button>
            </div>

            <div className="p-5 space-y-4">
              <div className="space-y-1">
                <label className="block text-[10px] font-bold uppercase text-slate-400">Kalimat Tes Bahasa Indonesia</label>
                <textarea
                  rows={3}
                  value={previewText}
                  onChange={(e) => setPreviewText(e.target.value)}
                  className="w-full px-3 py-2 bg-slate-950 border border-slate-800 rounded-xl text-xs text-slate-100 resize-none focus:outline-none focus:border-emerald-500"
                />
              </div>

              {previewError && (
                <div className="p-3 rounded-xl bg-red-500/10 border border-red-500/30 text-xs text-red-300">
                  {previewError}
                </div>
              )}

              {previewAudioUrl && (
                <div className="p-3 rounded-xl bg-emerald-500/10 border border-emerald-500/30 space-y-1.5">
                  <div className="text-[11px] font-bold text-emerald-300">✓ Hasil Sintesis Suara AI:</div>
                  <audio controls autoPlay src={previewAudioUrl} className="w-full h-9" />
                </div>
              )}

              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  disabled={previewLoading}
                  onClick={() => setPreviewTarget(null)}
                  className="px-4 py-2 rounded-xl bg-slate-800 text-slate-300 text-xs font-semibold cursor-pointer"
                >
                  Tutup
                </button>
                <button
                  type="submit"
                  disabled={previewLoading || !previewText.trim()}
                  className="px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 disabled:opacity-50 text-white text-xs font-bold cursor-pointer"
                >
                  {previewLoading ? 'Mensintesis Suara...' : '🔊 Putar Uji Suara'}
                </button>
              </div>
            </div>
          </form>
        </div>
      )}
    </div>
  )
}
