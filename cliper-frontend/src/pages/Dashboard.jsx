import { useState, useEffect, useRef, useCallback } from 'react'
import { Link, useSearchParams, useNavigate } from 'react-router-dom'
import { useBrands } from '../context/BrandContext'
import InputPanel from '../components/InputPanel/InputPanel'
import StudioInputPanel from '../components/StudioPanel/StudioInputPanel'
import StoryboardEditor from '../components/StudioPanel/StoryboardEditor'
import PostInputPanel from '../components/PostStudio/PostInputPanel'
import PostEditorView from '../components/PostStudio/PostEditorView'
import ProcessingStatus from '../components/ProcessingStatus/ProcessingStatus'
import ResultPanel from '../components/ResultPanel/ResultPanel'
import {
  submitYoutubeLink,
  uploadVideo,
  createStudioStoryboard,
  getJobStatus,
  getJobResult,
  downloadClip,
  publishClip,
  getPublishStatus,
  getPublishProgress,
  getJobs,
  deleteJob,
  getContentPosts,
  generateContentPost,
  deleteContentPost,
} from '../services/api'

export default function Dashboard({ forcedModule = null }) {
  const { activeBrand, activeBrandId } = useBrands()
  const [searchParams, setSearchParams] = useSearchParams()
  const navigate = useNavigate()

  const [activeModule, setActiveModule] = useState(() => forcedModule || localStorage.getItem('cliper_activeModule') || 'clipper')
  const [jobId, setJobId] = useState(() => {
    const mod = forcedModule || localStorage.getItem('cliper_activeModule') || 'clipper'
    if (mod === 'post') return null
    const qJob = new URLSearchParams(window.location.search).get('job')
    return qJob || sessionStorage.getItem(`active_job_id_${mod}`) || null
  })
  const [activePostId, setActivePostId] = useState(() => {
    const qPost = new URLSearchParams(window.location.search).get('post')
    return qPost || sessionStorage.getItem('active_post_id') || null
  })
  const [showSessions, setShowSessions] = useState(true)
  const [currentStep, setCurrentStep] = useState(null)
  const [error, setError] = useState(null)
  const [clips, setClips] = useState(null)
  const [isLoading, setIsLoading] = useState(false)
  const [publishStatus, setPublishStatus] = useState({})
  const [sessions, setSessions] = useState([])
  const [posts, setPosts] = useState([])

  useEffect(() => {
    if (!forcedModule) {
      localStorage.setItem('cliper_activeModule', activeModule)
    }
  }, [activeModule, forcedModule])

  const pollIntervalRef = useRef(null)

  const clearPoll = useCallback(() => {
    if (pollIntervalRef.current) {
      clearInterval(pollIntervalRef.current)
      pollIntervalRef.current = null
    }
  }, [])

  const loadSessions = useCallback(async () => {
    try {
      const [jobsRes, postsRes] = await Promise.all([
        getJobs(activeBrandId || null),
        getContentPosts(activeBrandId || null),
      ])
      setSessions(jobsRes.data.jobs || [])
      setPosts(postsRes.data.posts || [])
    } catch (err) {
      console.error('Gagal mengambil daftar sesi:', err)
    }
  }, [activeBrandId])

  const pollStatus = useCallback((id, moduleKey) => {
    clearPoll()
    pollIntervalRef.current = setInterval(async () => {
      try {
        const res = await getJobStatus(id)
        const { step, status } = res.data

        if (step) setCurrentStep(step)

        if (status === 'draft_storyboard') {
          clearPoll()
          setCurrentStep('draft_storyboard')
          setIsLoading(false)
          loadSessions()
        } else if (status === 'complete') {
          clearPoll()
          const result = await getJobResult(id)
          setClips(result.data.clips)
          setCurrentStep('complete')
          setIsLoading(false)
          loadSessions()
        } else if (status === 'failed') {
          clearPoll()
          setError(res.data.error || 'Proses gagal')
          setCurrentStep(null)
          setIsLoading(false)
          sessionStorage.removeItem(`active_job_id_${moduleKey}`)
          loadSessions()
        }
      } catch {
        clearPoll()
        setError('Koneksi terputus')
        setIsLoading(false)
      }
    }, 2000)
  }, [clearPoll, loadSessions])

  useEffect(() => {
    let active = true
    Promise.all([getJobs(activeBrandId || null), getContentPosts(activeBrandId || null)])
      .then(([jobsRes, postsRes]) => {
        if (!active) return
        setSessions(jobsRes.data.jobs || [])
        setPosts(postsRes.data.posts || [])
      })
      .catch((err) => {
        console.error('Gagal mengambil daftar sesi:', err)
      })
    return () => { active = false }
  }, [activeBrandId])

  const restoreSavedJob = useCallback((savedId, moduleKey) => {
    clearPoll()
    if (!savedId) {
      setJobId(null)
      setClips(null)
      setCurrentStep(null)
      setError(null)
      setIsLoading(false)
      return
    }

    setJobId(savedId)
    setIsLoading(true)
    setError(null)
    setClips(null)
    setCurrentStep(null)

    getJobStatus(savedId)
      .then(async (res) => {
        const { status, step } = res.data
        if (step) setCurrentStep(step)

        if (status === 'draft_storyboard') {
          setCurrentStep('draft_storyboard')
          setIsLoading(false)
        } else if (status === 'complete') {
          const result = await getJobResult(savedId)
          setClips(result.data.clips)
          setCurrentStep('complete')
          setIsLoading(false)
        } else if (status === 'failed') {
          setError(res.data.error || 'Proses gagal')
          setCurrentStep(null)
          setIsLoading(false)
          sessionStorage.removeItem(`active_job_id_${moduleKey}`)
        } else {
          pollStatus(savedId, moduleKey)
        }
      })
      .catch(() => {
        setError('Gagal memuat status pekerjaan sebelumnya')
        setIsLoading(false)
      })
  }, [clearPoll, pollStatus])

  // On initial mount, restore any active video job from URL ?job= or sessionStorage asynchronously
  useEffect(() => {
    const initialModule = forcedModule || localStorage.getItem('cliper_activeModule') || 'clipper'
    if (initialModule === 'post') return () => clearPoll()
    const qJob = new URLSearchParams(window.location.search).get('job')
    const initialSavedId = qJob || sessionStorage.getItem(`active_job_id_${initialModule}`)
    if (!initialSavedId) return () => clearPoll()
    if (qJob) sessionStorage.setItem(`active_job_id_${initialModule}`, qJob)

    let active = true
    getJobStatus(initialSavedId)
      .then(async (res) => {
        if (!active) return
        const { status, step } = res.data
        if (step) setCurrentStep(step)

        if (status === 'draft_storyboard') {
          setCurrentStep('draft_storyboard')
          setIsLoading(false)
        } else if (status === 'complete') {
          const result = await getJobResult(initialSavedId)
          if (!active) return
          setClips(result.data.clips)
          setCurrentStep('complete')
          setIsLoading(false)
        } else if (status === 'failed') {
          setError(res.data.error || 'Proses gagal')
          setCurrentStep(null)
          setIsLoading(false)
          sessionStorage.removeItem(`active_job_id_${initialModule}`)
        } else {
          setIsLoading(true)
          pollStatus(initialSavedId, initialModule)
        }
      })
      .catch(() => {
        if (active) {
          setError('Gagal memuat status pekerjaan sebelumnya')
          setIsLoading(false)
        }
      })

    return () => {
      active = false
      clearPoll()
    }
  }, [clearPoll, pollStatus, forcedModule])

  const handleSwitchModule = (nextModule) => {
    if (nextModule === activeModule) return
    if (activeModule !== 'post') {
      sessionStorage.setItem(`active_job_id_${activeModule}`, jobId || '')
    }
    setActiveModule(nextModule)
    setError(null)
    if (nextModule === 'post') {
      clearPoll()
      setClips(null)
      setCurrentStep(null)
      setIsLoading(false)
      return
    }
    const nextSavedId = sessionStorage.getItem(`active_job_id_${nextModule}`) || ''
    restoreSavedJob(nextSavedId || null, nextModule)
  }

  const handleSelectSession = async (session) => {
    clearPoll()
    setJobId(session.id)
    sessionStorage.setItem(`active_job_id_${activeModule}`, session.id)
    setSearchParams({ job: session.id }, { replace: true })
    setError(null)
    setClips(null)
    setCurrentStep(null)
    setIsLoading(false)

    if (session.status === 'draft_storyboard') {
      setCurrentStep('draft_storyboard')
    } else if (session.status === 'complete') {
      setIsLoading(true)
      setCurrentStep('complete')
      try {
        const res = await getJobResult(session.id)
        setClips(res.data.clips)
      } catch {
        setError('Gagal memuat klip hasil')
      } finally {
        setIsLoading(false)
      }
    } else if (session.status === 'failed') {
      setError('Sesi ini gagal diproses sebelumnya.')
      setCurrentStep(null)
    } else {
      setIsLoading(true)
      setCurrentStep(session.status)
      pollStatus(session.id, activeModule)
    }
  }

  const handleDeleteSession = async (id, e) => {
    e.stopPropagation()
    if (!window.confirm('Apakah Anda yakin ingin menghapus sesi ini? Semua video dan file terkait akan dihapus secara permanen.')) {
      return
    }

    try {
      await deleteJob(id)
      if (jobId === id) {
        clearPoll()
        setJobId(null)
        setClips(null)
        setCurrentStep(null)
        setError(null)
        setIsLoading(false)
        sessionStorage.removeItem(`active_job_id_${activeModule}`)
      }
      loadSessions()
    } catch (err) {
      alert('Gagal menghapus sesi: ' + (err.response?.data?.error || err.message))
    }
  }

  const handleNewSession = () => {
    clearPoll()
    if (searchParams.has('job') || searchParams.has('post')) {
      setSearchParams({}, { replace: true })
    }
    if (activeModule === 'post') {
      setActivePostId(null)
      sessionStorage.removeItem('active_post_id')
      setError(null)
      setIsLoading(false)
      return
    }
    setJobId(null)
    setClips(null)
    setCurrentStep(null)
    setError(null)
    setIsLoading(false)
    sessionStorage.removeItem(`active_job_id_${activeModule}`)
  }

  const handleYoutube = async (url, options) => {
    setIsLoading(true)
    setError(null)
    setClips(null)
    setCurrentStep('downloading')
    try {
      const res = await submitYoutubeLink(url, { ...options, ...(activeBrandId ? { brandId: activeBrandId } : {}) })
      const newJobId = res.data.jobId
      setJobId(newJobId)
      sessionStorage.setItem(`active_job_id_${activeModule}`, newJobId)
      pollStatus(newJobId, activeModule)
      await loadSessions()
    } catch (err) {
      setError(err.response?.data?.error || 'Gagal memproses link YouTube')
      setIsLoading(false)
      setCurrentStep(null)
    }
  }

  const handleUpload = async (file, options) => {
    setIsLoading(true)
    setError(null)
    setClips(null)
    setCurrentStep('downloading')
    try {
      const res = await uploadVideo(file, { ...options, ...(activeBrandId ? { brandId: activeBrandId } : {}) })
      const newJobId = res.data.jobId
      setJobId(newJobId)
      sessionStorage.setItem(`active_job_id_${activeModule}`, newJobId)
      setCurrentStep('extracting')
      pollStatus(newJobId, activeModule)
      await loadSessions()
    } catch (err) {
      setError(err.response?.data?.error || 'Gagal mengupload video')
      setIsLoading(false)
      setCurrentStep(null)
    }
  }

  const handleStudioGenerate = async (payload) => {
    setIsLoading(true)
    setError(null)
    setClips(null)
    setCurrentStep('generating_script')
    try {
      const res = await createStudioStoryboard(payload)
      const { jobId: newJobId, status } = res.data
      setJobId(newJobId)
      sessionStorage.setItem(`active_job_id_${activeModule}`, newJobId)

      if (status === 'draft_storyboard') {
        setCurrentStep('draft_storyboard')
        setIsLoading(false)
      } else {
        setCurrentStep('generating_images')
        pollStatus(newJobId, activeModule)
      }
      await loadSessions()
    } catch (err) {
      setError(err.response?.data?.error || 'Gagal memproduksi storyboard AI Video Studio')
      setIsLoading(false)
      setCurrentStep(null)
    }
  }

  const handlePostGenerate = async (payload) => {
    setIsLoading(true)
    setError(null)
    try {
      const res = await generateContentPost(payload)
      const created = res.data.post
      setActivePostId(created.id)
      sessionStorage.setItem('active_post_id', created.id)
      await loadSessions()
    } catch (err) {
      setError(err.response?.data?.error || 'Gagal membuat Post / Carousel')
    } finally {
      setIsLoading(false)
    }
  }

  const handleConvertToCarousel = async ({ sourceJobId, prompt, brandId, productId }) => {
    setIsLoading(true)
    setError(null)
    try {
      const res = await generateContentPost({
        sourceJobId,
        prompt,
        brandId,
        productId,
        format: 'carousel',
        slideCount: 5,
        aspectRatio: '4:5',
        designTheme: activeBrand?.brandType === 'store' ? 'shopee_promo' : 'edu_dark',
        autoRender: true,
      })
      const created = res.data.post
      clearPoll()
      setActivePostId(created.id)
      sessionStorage.setItem('active_post_id', created.id)
      setClips(null)
      setCurrentStep(null)
      await loadSessions()
      if (forcedModule) {
        navigate(`/carousel?post=${created.id}`)
      } else {
        setActiveModule('post')
      }
    } catch (err) {
      setError(err.response?.data?.error || 'Gagal mengonversi storyboard ke Carousel')
    } finally {
      setIsLoading(false)
    }
  }

  const handleDeletePost = async (postId, e) => {
    e.stopPropagation()
    if (!window.confirm('Hapus Post / Carousel ini beserta semua gambar slidenya secara permanen?')) return
    try {
      await deleteContentPost(postId)
      if (activePostId === postId) {
        setActivePostId(null)
        sessionStorage.removeItem('active_post_id')
      }
      await loadSessions()
    } catch (err) {
      alert('Gagal menghapus post: ' + (err.response?.data?.error || err.message))
    }
  }

  const handlePublish = async (clip, platform) => {
    const clipId = clip.clipId || clip.id
    try {
      setPublishStatus((prev) => ({
        ...prev,
        [clipId]: { ...prev[clipId], [platform]: { status: 'processing', progress: 0 } },
      }))
      const res = await publishClip(clipId, platform)
      if (res.data.success) {
        const poll = setInterval(async () => {
          try {
            const [statusRes, progressRes] = await Promise.all([
              getPublishStatus(clipId),
              getPublishProgress(clipId),
            ])
            const ps = statusRes.data
            const pp = progressRes.data
            const merged = {}
            if (ps.youtube) merged.youtube = { ...ps.youtube, progress: pp.youtube?.percent || 0, phase: pp.youtube?.phase || '' }
            if (ps.tiktok) merged.tiktok = { ...ps.tiktok, progress: pp.tiktok?.percent || 0, phase: pp.tiktok?.phase || '' }
            setPublishStatus((prev) => ({ ...prev, [clipId]: merged }))
            if (ps.youtube?.status === 'success' || ps.youtube?.status === 'failed' ||
                ps.tiktok?.status === 'success' || ps.tiktok?.status === 'failed') {
              clearInterval(poll)
              if (ps.youtube?.status === 'success' || ps.tiktok?.status === 'success') {
                setError(null)
              }
            }
          } catch { clearInterval(poll) }
        }, 2000)
      }
    } catch (err) {
      setPublishStatus((prev) => ({
        ...prev,
        [clipId]: {
          ...prev[clipId],
          [platform]: { status: 'failed', progress: 0 },
        },
      }))
      setError(err.response?.data?.error || `Gagal mengunggah ke ${platform}`)
    }
  }

  const handleDownload = async (index) => {
    if (!jobId) return
    try {
      const res = await downloadClip(jobId, index)
      const url = window.URL.createObjectURL(new Blob([res.data]))
      const a = document.createElement('a')
      a.href = url
      a.download = `clip-${index + 1}.mp4`
      a.click()
      window.URL.revokeObjectURL(url)
    } catch {
      // fallback
    }
  }

  const activeSession = sessions.find((s) => s.id === jobId)
  const activeSessionType = activeSession?.type
  const activeSessionUrl = activeSession?.studio_title || activeSession?.source_url
  const activeSessionFilename = activeSession?.original_filename
  const activePost = posts.find((p) => p.id === activePostId)

  const filteredSessions = sessions.filter((session) => {
    if (activeModule === 'essay') {
      return session.type === 'essay' || session.type === 'studio'
    }
    return session.type === 'youtube' || session.type === 'upload'
  })

  const statusJobType = activeSessionType === 'essay'
    ? 'essay'
    : activeModule === 'essay'
      ? 'studio'
      : 'clipper'

  return (
    <div className="space-y-6">
      {/* Active Workspace Context Banner */}
      {activeBrand && (
        <div className="flex flex-wrap items-center justify-between gap-3 px-4 py-2.5 rounded-2xl bg-indigo-500/10 border border-indigo-500/25 text-xs">
          <div className="flex items-center gap-2.5 min-w-0">
            {activeBrand.logoUrl ? (
              <img src={activeBrand.logoUrl} alt={activeBrand.name} className="w-6 h-6 rounded-lg object-cover border border-indigo-400/40" />
            ) : (
              <div className="w-6 h-6 rounded-lg bg-indigo-500/20 flex items-center justify-center text-[10px] font-bold text-indigo-300">
                {activeBrand.name.slice(0, 1).toUpperCase()}
              </div>
            )}
            <span className="text-slate-400">Workspace Aktif:</span>
            <span className="font-bold text-indigo-300 truncate">{activeBrand.name}</span>
            <span className="px-2 py-0.5 rounded-md text-[10px] font-semibold bg-slate-900/80 border border-slate-700 text-slate-300">
              {activeBrand.brandType === 'store' ? 'Toko / Affiliate' : activeBrand.brandType === 'hybrid' ? 'Hybrid' : 'Konten / Persona'}
            </span>
          </div>
          <Link to={`/workspace?brandId=${activeBrand.id}`} className="text-[11px] font-semibold text-indigo-300 hover:underline shrink-0">
            Kelola Workspace →
          </Link>
        </div>
      )}

      {/* Module Switcher Tabs (only shown if Dashboard renders unforced) */}
      {!forcedModule && (
        <div className="flex bg-slate-900/40 p-1.5 rounded-2xl border border-slate-800 max-w-2xl mx-auto mb-4">
          <button
            type="button"
            onClick={() => handleSwitchModule('clipper')}
            className={`flex-1 py-3 px-3 rounded-xl text-xs font-bold transition-all flex items-center justify-center gap-2 cursor-pointer ${
              activeModule === 'clipper'
                ? 'bg-indigo-600 text-white shadow-lg shadow-indigo-600/20 font-black'
                : 'text-slate-400 hover:text-slate-200'
            }`}
          >
            <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24" strokeWidth="2.5">
              <path strokeLinecap="round" strokeLinejoin="round" d="M3.75 3v11.25A2.25 2.25 0 006 16.5h2.25M3.75 3h-1.5m1.5 0h16.5m0 0h1.5m-1.5 0v11.25A2.25 2.25 0 0118 16.5h-2.25m-7.5 0h7.5m-7.5 0l-1 3m8.5-3l1 3m0 0l.5 1.5m-.5-1.5h-9.5m0 0l-.5 1.5" />
            </svg>
            Video Clipper
          </button>
          <button
            type="button"
            onClick={() => handleSwitchModule('essay')}
            className={`flex-1 py-3 px-3 rounded-xl text-xs font-bold transition-all flex items-center justify-center gap-2 cursor-pointer ${
              activeModule === 'essay'
                ? 'bg-indigo-600 text-white shadow-lg shadow-indigo-600/20 font-black'
                : 'text-slate-400 hover:text-slate-200'
            }`}
          >
            <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24" strokeWidth="2.5">
              <path strokeLinecap="round" strokeLinejoin="round" d="M9.813 15.904L9 21l8.982-11.795m0 0L17 5l-8.982 11.795m0 0H14.5" />
            </svg>
            AI Video Studio
          </button>
          <button
            type="button"
            onClick={() => handleSwitchModule('post')}
            className={`flex-1 py-3 px-3 rounded-xl text-xs font-bold transition-all flex items-center justify-center gap-2 cursor-pointer ${
              activeModule === 'post'
                ? 'bg-indigo-600 text-white shadow-lg shadow-indigo-600/20 font-black'
                : 'text-slate-400 hover:text-slate-200'
            }`}
          >
            <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24" strokeWidth="2.5">
              <path strokeLinecap="round" strokeLinejoin="round" d="M2.25 15.75l5.159-5.159a2.25 2.25 0 013.182 0l5.159 5.159m-1.5-1.5l1.409-1.409a2.25 2.25 0 013.182 0l2.909 2.909m-18 3.75h16.5a1.5 1.5 0 001.5-1.5V6a1.5 1.5 0 00-1.5-1.5H3.75A1.5 1.5 0 002.25 6v12a1.5 1.5 0 001.5 1.5z" />
            </svg>
            Post &amp; Carousel
          </button>
        </div>
      )}

      {!showSessions && (
        <div className="flex items-center justify-between px-4 py-2.5 rounded-2xl bg-slate-900/50 border border-slate-800">
          <span className="text-xs font-semibold text-slate-400">
            Panel Riwayat Sesi disembunyikan untuk area kerja lebih lega.
          </span>
          <button
            type="button"
            onClick={() => setShowSessions(true)}
            className="px-3 py-1.5 rounded-xl bg-slate-800 hover:bg-slate-700 border border-slate-700 text-xs font-bold text-slate-200 transition-colors cursor-pointer"
          >
            ☰ Tampilkan Riwayat Sesi ({activeModule === 'post' ? posts.length : filteredSessions.length})
          </button>
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-4 gap-6 items-start">
        {/* Sidebar Sesi */}
        {showSessions && (
          <div className="lg:col-span-1 space-y-4">
            <div className="bg-slate-900/30 border border-slate-800/80 rounded-2xl p-4 backdrop-blur-md shadow-2xl relative overflow-hidden">
              <div className="absolute top-0 left-0 w-full h-[2px] bg-gradient-to-r from-transparent via-indigo-500/35 to-transparent" />

              <div className="flex items-center justify-between gap-2 pb-3 border-b border-slate-800 mb-3">
                <h2 className="text-xs font-bold text-slate-400 uppercase tracking-widest truncate">
                  {activeModule === 'post'
                    ? 'Sesi Post & Carousel'
                    : activeModule === 'essay'
                      ? 'Sesi Studio AI'
                      : 'Sesi Kliping'}
                </h2>
                <div className="flex items-center gap-1 shrink-0">
                  <button
                    type="button"
                    onClick={handleNewSession}
                    title="Buat Proyek Baru"
                    className="p-1.5 rounded-lg bg-indigo-600/10 border border-indigo-500/30 text-indigo-400 hover:bg-indigo-600 hover:text-white transition-all cursor-pointer"
                  >
                    <svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24" strokeWidth="2.5">
                      <path strokeLinecap="round" strokeLinejoin="round" d="M12 4.5v15m7.5-7.5h-15" />
                    </svg>
                  </button>
                  <button
                    type="button"
                    onClick={() => setShowSessions(false)}
                    title="Sembunyikan Panel Riwayat"
                    className="p-1.5 rounded-lg text-slate-500 hover:text-slate-200 hover:bg-slate-800/70 transition-colors cursor-pointer"
                  >
                    <svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24" strokeWidth="2">
                      <path strokeLinecap="round" strokeLinejoin="round" d="M15.75 19.5L8.25 12l7.5-7.5" />
                    </svg>
                  </button>
                </div>
              </div>

              {activeModule === 'post' ? (
                <div className="space-y-2 max-h-[480px] overflow-y-auto pr-1 scrollbar-thin scrollbar-thumb-slate-800 scrollbar-track-transparent">
                  {posts.length === 0 ? (
                    <div className="text-center py-8 text-slate-500 text-xs">Belum ada sesi Post / Carousel.</div>
                  ) : (
                    posts.map((p) => {
                      const isSelected = activePostId === p.id
                      return (
                        <div
                          key={p.id}
                          onClick={() => {
                            setActivePostId(p.id)
                            sessionStorage.setItem('active_post_id', p.id)
                            setSearchParams({ post: p.id }, { replace: true })
                            setError(null)
                          }}
                          className={`p-3 rounded-xl border transition-all cursor-pointer flex flex-col gap-1.5 ${
                            isSelected
                              ? 'bg-indigo-600/10 border-indigo-500 text-indigo-300 font-bold'
                              : 'bg-slate-950/45 border-slate-800/80 hover:border-slate-700 text-slate-400 hover:text-slate-200'
                          }`}
                        >
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-[11px] font-bold truncate">
                            {p.format === 'single_image' ? '🖼️ Single Image' : `📑 Carousel (${p.slideCount})`}
                          </span>
                          <button
                            type="button"
                            onClick={(e) => handleDeletePost(p.id, e)}
                            title="Hapus Post"
                            className="p-1 rounded hover:bg-red-500/10 text-slate-500 hover:text-red-400 cursor-pointer"
                          >
                            <svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24" strokeWidth="2">
                              <path strokeLinecap="round" strokeLinejoin="round" d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16" />
                            </svg>
                          </button>
                        </div>
                        <div className="text-[10px] text-slate-400 truncate">{p.title}</div>
                        <div className="flex items-center justify-between gap-2 mt-1">
                          <span className="text-[9px] text-slate-500">
                            {new Date(p.createdAt).toLocaleDateString('id-ID', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })}
                          </span>
                          <span className={`px-1.5 py-0.2 rounded text-[8px] font-bold border ${
                            p.status === 'complete'
                              ? 'bg-emerald-500/10 border-emerald-500/20 text-emerald-400'
                              : p.status === 'failed'
                                ? 'bg-red-500/10 border-red-500/20 text-red-400'
                                : 'bg-amber-500/15 border-amber-500/30 text-amber-300'
                          }`}>
                            {p.status === 'complete' ? 'Selesai' : p.status === 'failed' ? 'Gagal' : 'Draft'}
                          </span>
                        </div>
                      </div>
                    )
                  })
                )}
              </div>
            ) : (
              <div className="space-y-2 max-h-[480px] overflow-y-auto pr-1 scrollbar-thin scrollbar-thumb-slate-800 scrollbar-track-transparent">
                {filteredSessions.length === 0 ? (
                  <div className="text-center py-8 text-slate-500 text-xs">
                    {activeModule === 'essay' ? 'Belum ada sesi AI Video Studio.' : 'Belum ada sesi kliping.'}
                  </div>
                ) : (
                  filteredSessions.map((session) => {
                    const isActive = jobId === session.id

                    return (
                      <div
                        key={session.id}
                        onClick={() => handleSelectSession(session)}
                        className={`p-3 rounded-xl border transition-all cursor-pointer relative group flex flex-col gap-1.5 ${
                          isActive
                            ? 'bg-indigo-600/10 border-indigo-500 text-indigo-400 font-bold'
                            : 'bg-slate-950/45 border-slate-800/80 hover:border-slate-700 text-slate-400 hover:text-slate-200'
                        }`}
                      >
                        <div className="flex items-center justify-between gap-2">
                          <div className="flex items-center gap-1.5 min-w-0">
                            {session.type === 'youtube' ? (
                              <svg className="w-3.5 h-3.5 text-red-500 fill-current shrink-0" viewBox="0 0 24 24">
                                <path d="M23.5 6.19a3.02 3.02 0 00-2.12-2.14C19.5 3.5 12 3.5 12 3.5s-7.5 0-9.38.55A3.02 3.02 0 00.5 6.19 31.6 31.6 0 000 12a31.6 31.6 0 00.5 5.81 3.02 3.02 0 002.12 2.14c1.88.55 9.38.55 9.38.55s7.5 0 9.38-.55a3.02 3.02 0 002.12-2.14A31.6 31.6 0 0024 12a31.6 31.6 0 00-.5-5.81zM9.55 15.57V8.43L15.82 12l-6.27 3.57z" />
                              </svg>
                            ) : (session.type === 'essay' || session.type === 'studio') ? (
                              <svg className="w-3.5 h-3.5 text-purple-400 shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24" strokeWidth="2">
                                <path strokeLinecap="round" strokeLinejoin="round" d="M9.813 15.904L9 21l8.982-11.795m0 0L17 5l-8.982 11.795m0 0H14.5" />
                              </svg>
                            ) : (
                              <svg className="w-3.5 h-3.5 text-indigo-400 shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24" strokeWidth="2">
                                <path strokeLinecap="round" strokeLinejoin="round" d="M4 16v1a3 3 0 003 3h10a3 3 0 003-3v-1m-4-8l-4-4m0 0L8 8m4-4v12" />
                              </svg>
                            )}
                            <span className="text-[11px] font-bold truncate">
                              {session.type === 'youtube'
                                ? 'YouTube Video'
                                : session.type === 'studio'
                                  ? 'AI Video Studio'
                                  : session.type === 'essay'
                                    ? 'Video Esai AI'
                                    : (session.original_filename || 'Video Upload')}
                            </span>
                          </div>
                          <button
                            type="button"
                            onClick={(e) => handleDeleteSession(session.id, e)}
                            title="Hapus Sesi"
                            className="p-1 rounded hover:bg-red-500/10 text-slate-500 hover:text-red-400 transition-colors cursor-pointer"
                          >
                            <svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24" strokeWidth="2">
                              <path strokeLinecap="round" strokeLinejoin="round" d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16" />
                            </svg>
                          </button>
                        </div>

                        <div className="text-[9px] text-slate-500 truncate">
                          {session.type === 'youtube'
                            ? session.source_url
                            : (session.type === 'essay' || session.type === 'studio')
                              ? (session.studio_title || session.source_url)
                              : session.original_filename}
                        </div>

                        <div className="flex items-center justify-between gap-2 mt-1">
                          <span className="text-[9px] text-slate-500">
                            {new Date(session.created_at).toLocaleDateString('id-ID', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })}
                          </span>
                          {session.status === 'complete' ? (
                            <span className="inline-flex items-center gap-0.5 px-1.5 py-0.2 rounded text-[8px] font-bold bg-emerald-500/10 border border-emerald-500/20 text-emerald-400">
                              Selesai
                            </span>
                          ) : session.status === 'draft_storyboard' ? (
                            <span className="inline-flex items-center gap-0.5 px-1.5 py-0.2 rounded text-[8px] font-bold bg-amber-500/15 border border-amber-500/30 text-amber-300">
                              Draft Storyboard
                            </span>
                          ) : session.status === 'failed' ? (
                            <span className="inline-flex items-center gap-0.5 px-1.5 py-0.2 rounded text-[8px] font-bold bg-red-500/10 border border-red-500/20 text-red-400">
                              Gagal
                            </span>
                          ) : (
                            <span className="inline-flex items-center gap-1 px-1.5 py-0.2 rounded text-[8px] font-bold bg-indigo-500/10 border border-indigo-500/20 text-indigo-400 animate-pulse">
                              <svg className="animate-spin h-2 w-2 text-indigo-400" viewBox="0 0 24 24">
                                <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" fill="none" />
                                <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z" />
                              </svg>
                              {session.status === 'generating_script' ? 'menulis skrip' : session.status === 'generating_images' ? 'membuat visual' : session.status}
                            </span>
                          )}
                        </div>
                      </div>
                    )
                  })
                )}
              </div>
            )}
          </div>
        </div>
        )}

        {/* Konten Utama */}
        <div className={`${showSessions ? 'lg:col-span-3' : 'lg:col-span-4'} space-y-6`}>
          {activeModule === 'post' ? (
            <>
              {activePostId === null ? (
                <PostInputPanel onGenerate={handlePostGenerate} isLoading={isLoading} />
              ) : (
                <>
                  <div className="bg-slate-900/30 border border-slate-800 rounded-2xl p-4 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 backdrop-blur-md">
                    <div className="min-w-0">
                      <h3 className="text-xs font-bold text-slate-400 uppercase tracking-wider">Proyek Post &amp; Carousel Aktif</h3>
                      <p className="text-sm font-semibold text-slate-200 truncate max-w-lg">
                        {activePost?.title || 'Memuat...'}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={handleNewSession}
                      className="px-4 py-2 bg-indigo-600 hover:bg-indigo-500 text-white rounded-xl text-xs font-bold transition-all flex items-center justify-center gap-1.5 cursor-pointer shrink-0"
                    >
                      + Buat Post Baru
                    </button>
                  </div>
                  <PostEditorView postId={activePostId} onUpdated={loadSessions} />
                </>
              )}

              {error && (
                <div className="max-w-2xl mx-auto p-4 bg-red-500/10 border border-red-500/30 rounded-xl text-sm text-red-400 text-center">
                  {error}
                </div>
              )}
            </>
          ) : (
            <>
              {jobId === null ? (
                activeModule === 'essay' ? (
                  <StudioInputPanel
                    onGenerate={handleStudioGenerate}
                    isLoading={isLoading}
                  />
                ) : (
                  <InputPanel
                    onSubmitYoutube={handleYoutube}
                    onUploadFile={handleUpload}
                    isLoading={isLoading}
                  />
                )
              ) : (
                <div className="bg-slate-900/30 border border-slate-800 rounded-2xl p-4 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 backdrop-blur-md">
                  <div className="flex items-center gap-3 min-w-0">
                    <div className="p-2.5 rounded-xl bg-slate-950/60 border border-slate-800">
                      {activeSessionType === 'youtube' ? (
                        <svg className="w-5 h-5 text-red-500 fill-current" viewBox="0 0 24 24">
                          <path d="M23.5 6.19a3.02 3.02 0 00-2.12-2.14C19.5 3.5 12 3.5 12 3.5s-7.5 0-9.38.55A3.02 3.02 0 00.5 6.19 31.6 31.6 0 000 12a31.6 31.6 0 00.5 5.81 3.02 3.02 0 002.12 2.14c1.88.55 9.38.55 9.38.55s7.5 0 9.38-.55a3.02 3.02 0 002.12-2.14A31.6 31.6 0 0024 12a31.6 31.6 0 00-.5-5.81zM9.55 15.57V8.43L15.82 12l-6.27 3.57z" />
                        </svg>
                      ) : (activeSessionType === 'essay' || activeSessionType === 'studio') ? (
                        <svg className="w-5 h-5 text-purple-400" fill="none" stroke="currentColor" viewBox="0 0 24 24" strokeWidth="2">
                          <path strokeLinecap="round" strokeLinejoin="round" d="M9.813 15.904L9 21l8.982-11.795m0 0L17 5l-8.982 11.795m0 0H14.5" />
                        </svg>
                      ) : (
                        <svg className="w-5 h-5 text-indigo-400" fill="none" stroke="currentColor" viewBox="0 0 24 24" strokeWidth="2">
                          <path strokeLinecap="round" strokeLinejoin="round" d="M4 16v1a3 3 0 003 3h10a3 3 0 003-3v-1m-4-8l-4-4m0 0L8 8m4-4v12" />
                        </svg>
                      )}
                    </div>
                    <div className="min-w-0">
                      <h3 className="text-xs font-bold text-slate-400 uppercase tracking-wider">
                        {activeSessionType === 'studio'
                          ? 'Proyek AI Video Studio Aktif'
                          : activeSessionType === 'essay'
                            ? 'Sesi Video Esai Aktif'
                            : 'Sesi Kliping Aktif'}
                      </h3>
                      <p className="text-sm font-semibold text-slate-200 truncate max-w-[280px] sm:max-w-md md:max-w-lg">
                        {activeSessionType === 'youtube' || activeSessionType === 'essay' || activeSessionType === 'studio'
                          ? activeSessionUrl
                          : activeSessionFilename}
                      </p>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={handleNewSession}
                    className="px-4 py-2 bg-indigo-600 hover:bg-indigo-500 text-white rounded-xl text-xs font-bold transition-all flex items-center justify-center gap-1.5 cursor-pointer shadow-lg shadow-indigo-600/20 shrink-0"
                  >
                    <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24" strokeWidth="2.5">
                      <path strokeLinecap="round" strokeLinejoin="round" d="M12 4.5v15m7.5-7.5h-15" />
                    </svg>
                    {activeModule === 'essay' ? 'Buat Video Baru' : 'Buat Kliping Baru'}
                  </button>
                </div>
              )}

              {jobId && currentStep === 'draft_storyboard' && (
                <StoryboardEditor
                  jobId={jobId}
                  onSaved={loadSessions}
                  onConvertToCarousel={handleConvertToCarousel}
                  onRenderStarted={(id) => {
                    setIsLoading(true)
                    setError(null)
                    setClips(null)
                    setCurrentStep('generating_images')
                    pollStatus(id, activeModule)
                    loadSessions()
                  }}
                />
              )}

              {currentStep && currentStep !== 'draft_storyboard' && (
                <ProcessingStatus currentStep={currentStep} error={error} jobType={statusJobType} />
              )}

              {error && (!currentStep || currentStep === 'draft_storyboard') && (
                <div className="max-w-2xl mx-auto mt-6 p-4 bg-red-500/10 border border-red-500/30 rounded-xl text-sm text-red-400 text-center">
                  {error}
                </div>
              )}

              <ResultPanel clips={clips} onDownload={handleDownload} onPublish={handlePublish} publishStatus={publishStatus} />
            </>
          )}
        </div>
      </div>
    </div>
  )
}
