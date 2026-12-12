import { useState, useRef, useEffect } from 'react'
import { Link } from 'react-router-dom'
import { useBrands } from '../../context/BrandContext'
import { getVoiceProfiles } from '../../services/api'

const PRESET_STYLES = {
  'tiktok-yellow': {
    font: 'font-sans font-extrabold tracking-wide uppercase',
    primary: '#ffffff',
    highlight: '#ffff00',
    outline: '2px 2px 0 #000, -2px -2px 0 #000, 2px -2px 0 #000, -2px 2px 0 #000',
    desc: 'Warna kuning menyala dengan outline hitam tebal khas TikTok.'
  },
  'neon-green': {
    font: 'font-sans font-extrabold tracking-wide uppercase',
    primary: '#ffffff',
    highlight: '#33ff33',
    outline: '2px 2px 0 #000, -2px -2px 0 #000, 2px -2px 0 #000, -2px 2px 0 #000',
    desc: 'Warna hijau neon modern, sangat kontras di video gelap.'
  },
  'cyberpunk': {
    font: 'font-mono font-extrabold uppercase tracking-widest',
    primary: '#0088ff',
    highlight: '#33ffff',
    outline: '2px 2px 0 #111, -2px -2px 0 #111, 2px -2px 0 #111, -2px 2px 0 #111',
    desc: 'Font telegraf cyberpunk, kombinasi biru cyan dan orange neon.'
  },
  'hormozi-box': {
    font: 'font-sans font-black tracking-wider uppercase',
    primary: '#ffffff',
    highlight: '#ffff00',
    outline: 'none',
    boxBg: 'rgba(0, 0, 0, 0.82)',
    desc: 'Gaya Alex Hormozi: Background box hitam solid dengan teks highlight kuning.'
  },
  'classic-white': {
    font: 'font-sans font-bold tracking-normal',
    primary: '#cccccc',
    highlight: '#ffffff',
    outline: '1.5px 1.5px 0 #000, -1.5px -1.5px 0 #000, 1.5px -1.5px 0 #000, -1.5px 1.5px 0 #000',
    desc: 'Gaya putih bersih klasik abu-abu terang, minimalis & rapi.'
  },
  'hot-pink': {
    font: 'font-sans font-extrabold tracking-wide uppercase',
    primary: '#ffffff',
    highlight: '#ff66ff',
    outline: '2px 2px 0 #000, -2px -2px 0 #000, 2px -2px 0 #000, -2px 2px 0 #000',
    desc: 'Warna pink menyala, sangat estetik untuk konten trendi.'
  }
}

const ALLOWED_TYPES = ['video/mp4', 'video/x-matroska', 'video/quicktime']
const MAX_SIZE = 500 * 1024 * 1024

export default function InputPanel({ onSubmitYoutube, onUploadFile, isLoading }) {
  const { activeBrandId } = useBrands()
  // Ingest source state
  const [sourceType, setSourceType] = useState(() => localStorage.getItem('cliper_sourceType') || 'youtube') // 'youtube' | 'upload'
  const [youtubeUrl, setYoutubeUrl] = useState(() => localStorage.getItem('cliper_youtubeUrl') || '')
  const [selectedFile, setSelectedFile] = useState(null)
  const [urlError, setUrlError] = useState('')
  const [fileError, setFileError] = useState('')
  const [dragOver, setDragOver] = useState(false)
  const fileInputRef = useRef(null)

  // Configuration options state
  const [aspectRatio, setAspectRatio] = useState(() => localStorage.getItem('cliper_aspectRatio') || '9:16')
  const [clipCount, setClipCount] = useState(() => {
    const val = localStorage.getItem('cliper_clipCount')
    return val !== null ? parseInt(val) : 5
  })
  const [useSubtitle, setUseSubtitle] = useState(() => {
    const val = localStorage.getItem('cliper_useSubtitle')
    return val !== null ? val === 'true' : true
  })
  const [deepseekModel, setDeepseekModel] = useState(() => localStorage.getItem('cliper_deepseekModel') || 'deepseek-v4-flash')
  const [targetDuration, setTargetDuration] = useState(() => localStorage.getItem('cliper_targetDuration') || '30-60s')
  const [videoQuality, setVideoQuality] = useState(() => localStorage.getItem('cliper_videoQuality') || '720p')
  const [subtitleStyle, setSubtitleStyle] = useState(() => localStorage.getItem('cliper_subtitleStyle') || 'tiktok-yellow')
  const [thumbnailStyle, setThumbnailStyle] = useState(() => localStorage.getItem('cliper_thumbnailStyle') || 'glass-dark')
  const [reframeMode, setReframeMode] = useState(() => localStorage.getItem('cliper_reframeMode') || 'blur+face')
  const [useSceneCut, setUseSceneCut] = useState(() => {
    const val = localStorage.getItem('cliper_useSceneCut')
    return val !== null ? val === 'true' : true
  })
  const [transcriptionEngine, setTranscriptionEngine] = useState(() => localStorage.getItem('cliper_transcriptionEngine') || 'openai')
  const [useCoverIntro, setUseCoverIntro] = useState(() => {
    const val = localStorage.getItem('cliper_useCoverIntro')
    return val !== null ? val === 'true' : false
  })
  const [coverIntroDuration, setCoverIntroDuration] = useState(() => {
    const val = localStorage.getItem('cliper_coverIntroDuration')
    return val !== null ? parseInt(val) : 3
  })
  const [ttsEngine, setTtsEngine] = useState(() => localStorage.getItem('cliper_ttsEngine') || 'edge')
  const [ttsGender, setTtsGender] = useState(() => localStorage.getItem('cliper_ttsGender') || 'male')
  const [voiceProfileId, setVoiceProfileId] = useState(() => localStorage.getItem('cliper_voiceProfileId') || '')
  const [voiceProfiles, setVoiceProfiles] = useState([])
  const [userPrompt, setUserPrompt] = useState(() => localStorage.getItem('cliper_userPrompt') || '')
  const [previewTab, setPreviewTab] = useState('subtitle')

  // Show/hide advanced settings collapsible
  const [showAdvanced, setShowAdvanced] = useState(() => {
    const val = localStorage.getItem('cliper_showAdvanced')
    return val !== null ? val === 'true' : false
  })

  // Persist configurations to localStorage
  useEffect(() => {
    localStorage.setItem('cliper_sourceType', sourceType)
    localStorage.setItem('cliper_youtubeUrl', youtubeUrl)
    localStorage.setItem('cliper_aspectRatio', aspectRatio)
    localStorage.setItem('cliper_clipCount', clipCount.toString())
    localStorage.setItem('cliper_useSubtitle', useSubtitle.toString())
    localStorage.setItem('cliper_deepseekModel', deepseekModel)
    localStorage.setItem('cliper_targetDuration', targetDuration)
    localStorage.setItem('cliper_videoQuality', videoQuality)
    localStorage.setItem('cliper_subtitleStyle', subtitleStyle)
    localStorage.setItem('cliper_thumbnailStyle', thumbnailStyle)
    localStorage.setItem('cliper_reframeMode', reframeMode)
    localStorage.setItem('cliper_useSceneCut', useSceneCut.toString())
    localStorage.setItem('cliper_transcriptionEngine', transcriptionEngine)
    localStorage.setItem('cliper_useCoverIntro', useCoverIntro.toString())
    localStorage.setItem('cliper_coverIntroDuration', coverIntroDuration.toString())
    localStorage.setItem('cliper_ttsEngine', ttsEngine)
    localStorage.setItem('cliper_ttsGender', ttsGender)
    localStorage.setItem('cliper_voiceProfileId', voiceProfileId)
    localStorage.setItem('cliper_userPrompt', userPrompt)
    localStorage.setItem('cliper_showAdvanced', showAdvanced.toString())
  }, [
    sourceType, youtubeUrl, aspectRatio, clipCount, useSubtitle,
    deepseekModel, targetDuration, videoQuality, subtitleStyle,
    thumbnailStyle, reframeMode, useSceneCut, transcriptionEngine,
    useCoverIntro, coverIntroDuration, ttsEngine, ttsGender, voiceProfileId, userPrompt,
    showAdvanced
  ])

  useEffect(() => {
    let active = true
    getVoiceProfiles({
      ...(activeBrandId ? { brandId: activeBrandId, includeGlobal: 'true' } : {}),
    })
      .then((res) => {
        if (!active) return
        const list = res.data?.voices || []
        setVoiceProfiles(list)
        setVoiceProfileId((prev) => {
          if (prev && list.some((v) => v.id === prev)) return prev
          const preferred = list.find((v) => v.brandId === activeBrandId && v.isDefault)
            || list.find((v) => v.isDefault)
            || list[0]
          return preferred?.id || ''
        })
      })
      .catch(() => {
        if (active) setVoiceProfiles([])
      })
    return () => { active = false }
  }, [activeBrandId])

  // Ingestion validation
  const validateFile = (file) => {
    if (!file) return 'Pilih file video terlebih dahulu'
    if (!ALLOWED_TYPES.includes(file.type) && !/\.(mp4|mkv|mov)$/i.test(file.name)) {
      return 'Format tidak didukung. Gunakan .mp4, .mkv, atau .mov'
    }
    if (file.size > MAX_SIZE) {
      return 'Ukuran file maksimal 500 MB'
    }
    return ''
  }

  const handleFileDrop = (e) => {
    e.preventDefault()
    setDragOver(false)
    const file = e.dataTransfer.files[0]
    if (file) {
      setFileError('')
      const errMsg = validateFile(file)
      if (errMsg) setFileError(errMsg)
      else setSelectedFile(file)
    }
  }

  const handleFileChange = (e) => {
    const file = e.target.files[0]
    if (file) {
      setFileError('')
      const errMsg = validateFile(file)
      if (errMsg) setFileError(errMsg)
      else setSelectedFile(file)
    }
  }

  const formatSize = (bytes) => {
    if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`
    return `${(bytes / (1024 * 1024)).toFixed(1)} MB`
  }

  // Submit Handler
  const handleStartProcess = (e) => {
    e.preventDefault()
    
    const options = {
      aspectRatio,
      clipCount,
      useSubtitle,
      useSceneCut,
      deepseekModel,
      targetDuration,
      videoQuality,
      subtitleStyle,
      thumbnailStyle,
      reframeMode,
      userPrompt,
      transcriptionEngine,
      useCoverIntro,
      coverIntroDuration,
      ttsEngine,
      ttsGender,
      voiceProfileId: ttsEngine === 'voice_clone' ? (voiceProfileId || null) : null,
    }

    if (sourceType === 'youtube') {
      const trimmedUrl = youtubeUrl.trim()
      if (!trimmedUrl) {
        setUrlError('Masukkan URL YouTube terlebih dahulu')
        return
      }
      if (!/youtube\.com|youtu\.be/i.test(trimmedUrl)) {
        setUrlError('URL tidak valid. Gunakan link YouTube')
        return
      }
      setUrlError('')
      onSubmitYoutube(trimmedUrl, options)
    } else {
      if (!selectedFile) {
        setFileError('Pilih atau seret file video terlebih dahulu')
        return
      }
      setFileError('')
      onUploadFile(selectedFile, options)
    }
  }

  return (
    <section className="space-y-8 max-w-4xl mx-auto">
      {/* Sleek Header Section */}
      <div className="text-center space-y-2 mt-4">
        <h1 className="text-3xl sm:text-4xl font-extrabold tracking-tight bg-gradient-to-r from-indigo-400 via-purple-300 to-pink-400 bg-clip-text text-transparent">
          Auto-Clip Video AI
        </h1>
        <p className="text-xs sm:text-sm text-slate-400 max-w-lg mx-auto leading-relaxed">
          Ubah video panjang Anda menjadi cuplikan pendek yang viral secara instan dengan subtitle karaoke, reframing, dan copywriting lengkap.
        </p>
      </div>

      {/* Main Unified Input & Config Card */}
      <div className="bg-slate-900/30 border border-slate-800/80 rounded-2xl p-6 md:p-8 backdrop-blur-md shadow-2xl relative overflow-hidden space-y-6">
        <div className="absolute top-0 left-0 w-full h-[2px] bg-gradient-to-r from-transparent via-indigo-500/35 to-transparent" />

        {/* 1. Media Source Tab Switcher */}
        <div className="grid grid-cols-2 gap-2 bg-slate-950/65 p-1 rounded-xl border border-slate-850">
          <button
            type="button"
            onClick={() => { setSourceType('youtube'); setFileError(''); setUrlError('') }}
            disabled={isLoading}
            className={`py-2 px-4 text-xs font-bold rounded-lg transition-all flex items-center justify-center gap-2 cursor-pointer ${
              sourceType === 'youtube'
                ? 'bg-red-500/10 border border-red-500/30 text-red-400 shadow-sm shadow-red-500/5'
                : 'text-slate-400 hover:text-slate-200 border border-transparent'
            }`}
          >
            <svg className="w-4 h-4 fill-current" viewBox="0 0 24 24">
              <path d="M23.5 6.19a3.02 3.02 0 00-2.12-2.14C19.5 3.5 12 3.5 12 3.5s-7.5 0-9.38.55A3.02 3.02 0 00.5 6.19 31.6 31.6 0 000 12a31.6 31.6 0 00.5 5.81 3.02 3.02 0 002.12 2.14c1.88.55 9.38.55 9.38.55s7.5 0 9.38-.55a3.02 3.02 0 002.12-2.14A31.6 31.6 0 0024 12a31.6 31.6 0 00-.5-5.81zM9.55 15.57V8.43L15.82 12l-6.27 3.57z" />
            </svg>
            Link YouTube
          </button>
          <button
            type="button"
            onClick={() => { setSourceType('upload'); setFileError(''); setUrlError('') }}
            disabled={isLoading}
            className={`py-2 px-4 text-xs font-bold rounded-lg transition-all flex items-center justify-center gap-2 cursor-pointer ${
              sourceType === 'upload'
                ? 'bg-indigo-500/10 border border-indigo-500/30 text-indigo-400 shadow-sm shadow-indigo-500/5'
                : 'text-slate-400 hover:text-slate-200 border border-transparent'
            }`}
          >
            <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24" strokeWidth="2">
              <path strokeLinecap="round" strokeLinejoin="round" d="M4 16v1a3 3 0 003 3h10a3 3 0 003-3v-1m-4-8l-4-4m0 0L8 8m4-4v12" />
            </svg>
            Upload File Video
          </button>
        </div>

        {/* 2. Media Source Inputs */}
        <div className="bg-slate-950/40 border border-slate-850 rounded-xl p-5">
          {sourceType === 'youtube' ? (
            <div className="space-y-2">
              <label className="block text-[10px] font-bold text-slate-400 uppercase tracking-wider">Masukkan Link YouTube</label>
              <div className="relative">
                <input
                  type="text"
                  value={youtubeUrl}
                  onChange={(e) => { setYoutubeUrl(e.target.value); setUrlError('') }}
                  placeholder="https://www.youtube.com/watch?v=..."
                  disabled={isLoading}
                  className="w-full px-4 py-3 bg-slate-900 border border-slate-800 rounded-lg text-xs placeholder:text-slate-600 focus:outline-none focus:ring-1 focus:ring-indigo-500 focus:border-indigo-500 disabled:opacity-50"
                />
              </div>
              {urlError && <p className="text-[10px] text-red-400 mt-1">{urlError}</p>}
              <p className="text-[10px] text-slate-500 leading-normal">
                Video akan secara otomatis diunduh dan diproses dari YouTube.
              </p>
            </div>
          ) : (
            <div className="space-y-2">
              <label className="block text-[10px] font-bold text-slate-400 uppercase tracking-wider">Seret atau Pilih File Video</label>
              <div
                onDragOver={(e) => { e.preventDefault(); setDragOver(true) }}
                onDragLeave={() => setDragOver(false)}
                onDrop={handleFileDrop}
                onClick={() => !isLoading && fileInputRef.current?.click()}
                className={`border border-dashed rounded-xl p-6 text-center cursor-pointer transition-all ${
                  dragOver
                    ? 'border-indigo-500 bg-indigo-500/5'
                    : 'border-slate-800 hover:border-slate-700 bg-slate-900/10'
                } ${isLoading ? 'opacity-50 pointer-events-none' : ''}`}
              >
                <input
                  ref={fileInputRef}
                  type="file"
                  accept=".mp4,.mkv,.mov"
                  onChange={handleFileChange}
                  className="hidden"
                  disabled={isLoading}
                />
                {selectedFile ? (
                  <div className="space-y-1">
                    <svg className="w-8 h-8 mx-auto text-indigo-400" fill="none" stroke="currentColor" viewBox="0 0 24 24" strokeWidth="2">
                      <path strokeLinecap="round" strokeLinejoin="round" d="M9 12l2 2 4-4m6 2a9 9 0 11-18 0 9 9 0 0118 0z" />
                    </svg>
                    <p className="text-xs font-semibold text-slate-200">{selectedFile.name}</p>
                    <p className="text-[10px] text-slate-500">{formatSize(selectedFile.size)}</p>
                    <button
                      type="button"
                      onClick={(e) => { e.stopPropagation(); setSelectedFile(null) }}
                      className="text-[10px] text-slate-500 hover:text-red-400 underline mt-1"
                    >
                      Hapus & ganti file
                    </button>
                  </div>
                ) : (
                  <div className="space-y-2">
                    <svg className="w-8 h-8 mx-auto text-slate-600" fill="none" stroke="currentColor" viewBox="0 0 24 24" strokeWidth="1.5">
                      <path strokeLinecap="round" strokeLinejoin="round" d="M3 16.5v2.25A2.25 2.25 0 005.25 21h13.5A2.25 2.25 0 0021 18.75V16.5m-13.5-9L12 3m0 0l4.5 4.5M12 3v13.5" />
                    </svg>
                    <p className="text-xs text-slate-400 leading-normal">
                      <span className="font-bold text-indigo-400">Klik untuk pilih</span> atau seret file video di sini
                    </p>
                    <p className="text-[9px] text-slate-500">Format MP4, MKV, MOV &bull; Maksimal 500 MB</p>
                  </div>
                )}
              </div>
              {fileError && <p className="text-[10px] text-red-400 mt-1">{fileError}</p>}
            </div>
          )}
        </div>

        {/* 3. Core Options Grid (Aspect Ratio, Clip Count, Duration) */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-6 pt-2">
          {/* A. Visual Aspect Ratio Cards */}
          <div className="space-y-2.5">
            <label className="block text-[10px] font-bold text-slate-400 uppercase tracking-wider">Pilihan Layar / Aspek Rasio</label>
            <div className="grid grid-cols-3 gap-2">
              {[
                {
                  label: 'Vertikal 9:16',
                  value: '9:16',
                  icon: (
                    <div className="w-5 h-8 border border-slate-700/60 rounded flex items-center justify-center relative bg-slate-900 group-hover:border-indigo-400 transition-colors">
                      <div className="w-3.5 h-[2px] bg-slate-800 roundedabsolute top-1" />
                      <div className="text-[7px] text-slate-500 group-hover:text-slate-350 font-bold scale-[0.8] leading-none">9:16</div>
                    </div>
                  )
                },
                {
                  label: 'Landscape 16:9',
                  value: '16:9',
                  icon: (
                    <div className="w-8 h-5 border border-slate-700/60 rounded flex items-center justify-center relative bg-slate-900 group-hover:border-indigo-400 transition-colors">
                      <div className="text-[7px] text-slate-500 group-hover:text-slate-350 font-bold scale-[0.8] leading-none">16:9</div>
                    </div>
                  )
                },
                {
                  label: 'Persegi 1:1',
                  value: '1:1',
                  icon: (
                    <div className="w-6 h-6 border border-slate-700/60 rounded flex items-center justify-center relative bg-slate-900 group-hover:border-indigo-400 transition-colors">
                      <div className="text-[7px] text-slate-500 group-hover:text-slate-350 font-bold scale-[0.8] leading-none">1:1</div>
                    </div>
                  )
                }
              ].map((opt) => {
                const isActive = aspectRatio === opt.value
                return (
                  <button
                    key={opt.value}
                    type="button"
                    onClick={() => setAspectRatio(opt.value)}
                    disabled={isLoading}
                    className={`flex flex-col items-center justify-center gap-1.5 p-2.5 rounded-xl border transition-all cursor-pointer group ${
                      isActive
                        ? 'bg-indigo-600/10 border-indigo-500 text-indigo-400 font-bold scale-[0.98]'
                        : 'bg-slate-950/20 border-slate-800/80 text-slate-500 hover:text-slate-300 hover:bg-slate-900/40'
                    }`}
                  >
                    {opt.icon}
                    <span className="text-[9px] font-bold tracking-tight">{opt.label}</span>
                  </button>
                )
              })}
            </div>
          </div>

          {/* B. Clip Count */}
          <div className="space-y-2.5">
            <label className="block text-[10px] font-bold text-slate-400 uppercase tracking-wider">Jumlah Klip Video</label>
            <div className="bg-slate-950/30 p-2.5 rounded-xl border border-slate-850 flex items-center justify-between h-[52px]">
              <input
                type="range"
                min="1"
                max="10"
                value={clipCount}
                onChange={(e) => setClipCount(parseInt(e.target.value))}
                disabled={isLoading}
                className="w-3/4 h-1 bg-slate-800 rounded-lg appearance-none cursor-pointer accent-indigo-500 disabled:opacity-50"
              />
              <span className="text-xs font-black text-indigo-400 w-8 text-center bg-slate-900 py-1.5 px-2 rounded-lg border border-slate-800">
                {clipCount}
              </span>
            </div>
          </div>

          {/* C. Duration */}
          <div className="space-y-2.5">
            <label className="block text-[10px] font-bold text-slate-400 uppercase tracking-wider">Durasi Per Klip</label>
            <select
              value={targetDuration}
              onChange={(e) => setTargetDuration(e.target.value)}
              disabled={isLoading}
              className="w-full h-[52px] py-3 px-3 text-xs font-semibold rounded-xl bg-slate-950/30 border border-slate-850 text-slate-300 focus:outline-none focus:ring-1 focus:ring-indigo-500 focus:border-indigo-500 disabled:opacity-50 cursor-pointer"
            >
              <option value="30-60s">30 - 60 Detik (Disarankan)</option>
              <option value="60-90s">60 - 90 Detik</option>
              <option value="90-120s">90 - 120 Detik</option>
              <option value="120-180s">120 - 180 Detik</option>
            </select>
          </div>
        </div>

        {/* 4. Collapsible Advanced Options Accordion */}
        <div className="pt-2">
          <button
            type="button"
            onClick={() => setShowAdvanced(!showAdvanced)}
            className="w-full py-3 px-4 bg-slate-950/30 hover:bg-slate-950/50 border border-slate-850 rounded-xl text-[10px] font-bold text-slate-400 hover:text-slate-350 transition-all flex items-center justify-between cursor-pointer focus:outline-none"
          >
            <div className="flex items-center gap-2">
              <svg className={`w-3.5 h-3.5 text-slate-400 transition-transform duration-200 ${showAdvanced ? 'rotate-90' : ''}`} fill="none" stroke="currentColor" viewBox="0 0 24 24" strokeWidth="2.5">
                <path strokeLinecap="round" strokeLinejoin="round" d="M9 5l7 7-7 7" />
              </svg>
              <span className="uppercase tracking-wider">Pengaturan Lanjutan</span>
            </div>
            <span className="text-[9px] font-medium text-slate-500">Resolusi, Gaya Subtitle, AI Model, DLL.</span>
          </button>

          {showAdvanced && (
            <div className="mt-4 border border-slate-850 bg-slate-950/20 rounded-xl p-5 md:p-6 space-y-6 transition-all duration-300">
              
              <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
                {/* 1. Kualitas Video */}
                <div className="space-y-2">
                  <label className="block text-[9px] font-bold text-slate-400 uppercase tracking-wider">Kualitas Video</label>
                  <div className="grid grid-cols-3 gap-1">
                    {[
                      { label: '480p', value: '480p' },
                      { label: '720p', value: '720p' },
                      { label: '1080p', value: '1080p' }
                    ].map((opt) => (
                      <button
                        key={opt.value}
                        type="button"
                        onClick={() => setVideoQuality(opt.value)}
                        disabled={isLoading}
                        className={`py-1.5 px-1 text-[9px] font-bold rounded-lg border transition-all cursor-pointer ${
                          videoQuality === opt.value
                            ? 'bg-indigo-600/10 border-indigo-500 text-indigo-400 font-black'
                            : 'bg-slate-900/40 border-slate-850 text-slate-500 hover:text-slate-350'
                        }`}
                      >
                        {opt.label}
                      </button>
                    ))}
                  </div>
                </div>

                {/* 2. Kecepatan Analisis AI */}
                <div className="space-y-2">
                  <label className="block text-[9px] font-bold text-slate-400 uppercase tracking-wider">Kecepatan Analisis AI</label>
                  <div className="grid grid-cols-2 gap-1.5">
                    {[
                      { label: 'Cepat', value: 'deepseek-v4-flash' },
                      { label: 'Pro', value: 'deepseek-v4-pro' }
                    ].map((opt) => (
                      <button
                        key={opt.value}
                        type="button"
                        onClick={() => setDeepseekModel(opt.value)}
                        disabled={isLoading}
                        className={`py-1.5 px-1 text-[9px] font-bold rounded-lg border transition-all cursor-pointer ${
                          deepseekModel === opt.value
                            ? 'bg-indigo-600/10 border-indigo-500 text-indigo-400 font-black'
                            : 'bg-slate-900/40 border-slate-850 text-slate-500 hover:text-slate-350'
                        }`}
                      >
                        {opt.label}
                      </button>
                    ))}
                  </div>
                </div>

                {/* 3. Subtitle Toggle */}
                <div className="space-y-2">
                  <label className="block text-[9px] font-bold text-slate-400 uppercase tracking-wider">Menggunakan Subtitle</label>
                  <div className="grid grid-cols-2 gap-1.5">
                    <button
                      type="button"
                      onClick={() => setUseSubtitle(true)}
                      disabled={isLoading}
                      className={`py-1.5 px-1 text-[9px] font-bold rounded-lg border transition-all cursor-pointer ${
                        useSubtitle
                          ? 'bg-indigo-650/10 border-indigo-500 text-indigo-400 font-black'
                          : 'bg-slate-900/40 border-slate-850 text-slate-500 hover:text-slate-350'
                      }`}
                    >
                      Ya
                    </button>
                    <button
                      type="button"
                      onClick={() => setUseSubtitle(false)}
                      disabled={isLoading}
                      className={`py-1.5 px-1 text-[9px] font-bold rounded-lg border transition-all cursor-pointer ${
                        !useSubtitle
                          ? 'bg-rose-500/10 border-rose-500/30 text-rose-455 font-black'
                          : 'bg-slate-900/40 border-slate-850 text-slate-500 hover:text-slate-350'
                      }`}
                    >
                      Tidak
                    </button>
                  </div>
                </div>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
                {/* 4. Reframe Mode (Hanya 9:16) */}
                <div className="space-y-2">
                  <label className="block text-[9px] font-bold text-slate-400 uppercase tracking-wider">Metode Visual (Reframe 9:16)</label>
                  <div className="grid grid-cols-3 gap-1.5">
                    {[
                      { label: 'Bg Blur', value: 'blur', desc: 'Blur statis' },
                      { label: 'Face Track', value: 'face', desc: 'Ikuti wajah' },
                      { label: 'Blur + Face', value: 'blur+face', desc: 'Wajah + Blur Dinamis' }
                    ].map((opt) => (
                      <button
                        key={opt.value}
                        type="button"
                        onClick={() => setReframeMode(opt.value)}
                        disabled={isLoading || aspectRatio !== '9:16'}
                        title={opt.desc}
                        className={`py-1.5 px-1 text-[9px] font-bold rounded-lg border transition-all cursor-pointer flex flex-col items-center gap-0.5 ${
                          aspectRatio !== '9:16'
                            ? 'bg-slate-950/20 border-slate-900 text-slate-700 cursor-not-allowed'
                            : reframeMode === opt.value
                            ? 'bg-indigo-650/10 border-indigo-500 text-indigo-400 font-black'
                            : 'bg-slate-900/40 border-slate-850 text-slate-500 hover:text-slate-350'
                        }`}
                      >
                        <span>{opt.label}</span>
                        {reframeMode === opt.value && aspectRatio === '9:16' && (
                          <span className="text-[7px] font-normal text-indigo-300/70 leading-none">{opt.desc}</span>
                        )}
                      </button>
                    ))}
                  </div>
                </div>

                {/* 5. Scene Cut Detection */}
                <div className="space-y-2">
                  <label className="block text-[9px] font-bold text-slate-400 uppercase tracking-wider">Deteksi Perubahan Adegan (Scene Cut)</label>
                  <div className="grid grid-cols-2 gap-1.5">
                    <button
                      type="button"
                      onClick={() => setUseSceneCut(true)}
                      disabled={isLoading}
                      className={`py-1.5 px-1 text-[9px] font-bold rounded-lg border transition-all cursor-pointer ${
                        useSceneCut
                          ? 'bg-indigo-650/10 border-indigo-500 text-indigo-400 font-black'
                          : 'bg-slate-900/40 border-slate-850 text-slate-500 hover:text-slate-350'
                      }`}
                    >
                      Aktif
                    </button>
                    <button
                      type="button"
                      onClick={() => setUseSceneCut(false)}
                      disabled={isLoading}
                      className={`py-1.5 px-1 text-[9px] font-bold rounded-lg border transition-all cursor-pointer ${
                        !useSceneCut
                          ? 'bg-indigo-650/10 border-indigo-500 text-indigo-400 font-black'
                          : 'bg-slate-900/40 border-slate-850 text-slate-500 hover:text-slate-350'
                      }`}
                    >
                      Nonaktif
                    </button>
                  </div>
                </div>

                {/* 6. Mesin Transkripsi AI */}
                <div className="space-y-2">
                  <label className="block text-[9px] font-bold text-slate-400 uppercase tracking-wider">Mesin Transkripsi AI</label>
                  <div className="grid grid-cols-2 gap-1.5">
                    <button
                      type="button"
                      onClick={() => setTranscriptionEngine('openai')}
                      disabled={isLoading}
                      className={`py-1.5 px-1 text-[9px] font-bold rounded-lg border transition-all cursor-pointer ${
                        transcriptionEngine === 'openai'
                          ? 'bg-indigo-650/10 border-indigo-500 text-indigo-400 font-black'
                          : 'bg-slate-900/40 border-slate-850 text-slate-500 hover:text-slate-350'
                      }`}
                    >
                      OpenAI
                    </button>
                    <button
                      type="button"
                      onClick={() => setTranscriptionEngine('groq')}
                      disabled={isLoading}
                      className={`py-1.5 px-1 text-[9px] font-bold rounded-lg border transition-all cursor-pointer ${
                        transcriptionEngine === 'groq'
                          ? 'bg-indigo-650/10 border-indigo-500 text-indigo-400 font-black'
                          : 'bg-slate-900/40 border-slate-850 text-slate-500 hover:text-slate-350'
                      }`}
                    >
                      Groq
                    </button>
                  </div>
                </div>
              </div>

              {/* Row 3: Cover Intro & Voice Over */}
              <div className="grid grid-cols-1 md:grid-cols-3 gap-5 border-t border-slate-900/50 pt-5">
                {/* A. Toggle Cover Intro */}
                <div className="space-y-2">
                  <label className="block text-[9px] font-bold text-slate-400 uppercase tracking-wider">Cover Intro & Voice Over</label>
                  <div className="grid grid-cols-2 gap-1.5">
                    <button
                      type="button"
                      onClick={() => setUseCoverIntro(true)}
                      disabled={isLoading}
                      className={`py-1.5 px-1 text-[9px] font-bold rounded-lg border transition-all cursor-pointer ${
                        useCoverIntro
                          ? 'bg-indigo-650/10 border-indigo-500 text-indigo-400 font-black'
                          : 'bg-slate-900/40 border-slate-850 text-slate-500 hover:text-slate-350'
                      }`}
                    >
                      Aktif
                    </button>
                    <button
                      type="button"
                      onClick={() => setUseCoverIntro(false)}
                      disabled={isLoading}
                      className={`py-1.5 px-1 text-[9px] font-bold rounded-lg border transition-all cursor-pointer ${
                        !useCoverIntro
                          ? 'bg-indigo-650/10 border-indigo-500 text-indigo-400 font-black'
                          : 'bg-slate-900/40 border-slate-850 text-slate-500 hover:text-slate-350'
                      }`}
                    >
                      Nonaktif
                    </button>
                  </div>
                </div>

                {/* B. Pilihan Voice Over (Mesin & Gender) */}
                <div className="space-y-4">
                  {/* Mesin VO */}
                  <div className="space-y-2">
                    <label className="block text-[9px] font-bold text-slate-400 uppercase tracking-wider">Mesin Voice Over</label>
                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-1">
                      {[
                        { label: 'Edge (Gratis)', value: 'edge' },
                        { label: 'Kloning 🎙️', value: 'voice_clone' },
                        { label: 'OpenAI', value: 'openai' },
                        { label: 'Google', value: 'google' }
                      ].map((opt) => (
                        <button
                          key={opt.value}
                          type="button"
                          onClick={() => setTtsEngine(opt.value)}
                          disabled={isLoading || !useCoverIntro}
                          className={`py-1.5 px-1 text-[9px] font-bold rounded-lg border transition-all ${
                            !useCoverIntro
                              ? 'bg-slate-950/20 border-slate-900 text-slate-700 cursor-not-allowed'
                              : ttsEngine === opt.value
                              ? 'bg-indigo-650/10 border-indigo-500 text-indigo-400 font-black'
                              : 'bg-slate-900/40 border-slate-850 text-slate-500 hover:text-slate-350 cursor-pointer'
                          }`}
                        >
                          {opt.label}
                        </button>
                      ))}
                    </div>
                  </div>

                  {ttsEngine === 'voice_clone' ? (
                    <div className="space-y-1.5">
                      <div className="flex items-center justify-between">
                        <label className="block text-[9px] font-bold text-slate-400 uppercase tracking-wider">Pilih Sampel Suara</label>
                        <Link to={activeBrandId ? `/voices?brandId=${activeBrandId}` : '/voices'} className="text-[9px] font-bold text-indigo-400 hover:underline">
                          + Kelola
                        </Link>
                      </div>
                      <select
                        value={voiceProfileId}
                        disabled={isLoading || !useCoverIntro}
                        onChange={(e) => setVoiceProfileId(e.target.value)}
                        className="w-full py-1.5 px-2 text-[10px] rounded-lg bg-slate-900 border border-slate-800 text-slate-200 disabled:opacity-40"
                      >
                        {voiceProfiles.length === 0 ? (
                          <option value="">Belum ada sampel suara</option>
                        ) : (
                          voiceProfiles.map((vp) => (
                            <option key={vp.id} value={vp.id}>
                              {vp.name} {vp.brandName ? `(${vp.brandName})` : '(Global)'}
                            </option>
                          ))
                        )}
                      </select>
                    </div>
                  ) : (
                    /* Gender VO */
                    <div className="space-y-2">
                      <label className="block text-[9px] font-bold text-slate-400 uppercase tracking-wider">Karakter Suara (Gender)</label>
                      <div className="grid grid-cols-2 gap-1.5">
                        {[
                          { label: 'Laki-laki ♂', value: 'male' },
                          { label: 'Perempuan ♀', value: 'female' }
                        ].map((opt) => (
                          <button
                            key={opt.value}
                            type="button"
                            onClick={() => setTtsGender(opt.value)}
                            disabled={isLoading || !useCoverIntro}
                            className={`py-1.5 px-1 text-[9px] font-bold rounded-lg border transition-all ${
                              !useCoverIntro
                                ? 'bg-slate-950/20 border-slate-900 text-slate-700 cursor-not-allowed'
                                : ttsGender === opt.value
                                ? 'bg-indigo-650/10 border-indigo-500 text-indigo-400 font-black'
                                : 'bg-slate-900/40 border-slate-850 text-slate-500 hover:text-slate-350 cursor-pointer'
                            }`}
                          >
                            {opt.label}
                          </button>
                        ))}
                      </div>
                    </div>
                  )}
                </div>

                {/* C. Durasi Cover Intro */}
                <div className="space-y-2">
                  <label className="block text-[9px] font-bold text-slate-400 uppercase tracking-wider">Durasi Cover Intro</label>
                  <div className="grid grid-cols-3 gap-1">
                    {[
                      { label: '3 Detik', value: 3 },
                      { label: '4 Detik', value: 4 },
                      { label: '5 Detik', value: 5 }
                    ].map((opt) => (
                      <button
                        key={opt.value}
                        type="button"
                        onClick={() => setCoverIntroDuration(opt.value)}
                        disabled={isLoading || !useCoverIntro}
                        className={`py-1.5 px-1 text-[9px] font-bold rounded-lg border transition-all ${
                          !useCoverIntro
                            ? 'bg-slate-950/20 border-slate-900 text-slate-700 cursor-not-allowed'
                            : coverIntroDuration === opt.value
                            ? 'bg-indigo-650/10 border-indigo-500 text-indigo-400 font-black'
                            : 'bg-slate-900/40 border-slate-850 text-slate-500 hover:text-slate-350 cursor-pointer'
                        }`}
                      >
                        {opt.label}
                      </button>
                    ))}
                  </div>
                </div>
              </div>

              {/* 6. Style Presets (Subtitle & Thumbnail Layout) */}
              <div className="grid grid-cols-1 lg:grid-cols-3 gap-6 border-t border-slate-900 pt-5">
                <div className="lg:col-span-2 space-y-5">
                  {/* Subtitle Preset Select */}
                  <div className="space-y-2">
                    <label className="block text-[9px] font-bold text-slate-400 uppercase tracking-wider">Gaya Desain Subtitle (Preset)</label>
                    <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                      {[
                        { label: 'TikTok Yellow', value: 'tiktok-yellow' },
                        { label: 'Neon Green', value: 'neon-green' },
                        { label: 'Cyberpunk', value: 'cyberpunk' },
                        { label: 'Hormozi Box', value: 'hormozi-box' },
                        { label: 'Classic White', value: 'classic-white' },
                        { label: 'Hot Pink', value: 'hot-pink' }
                      ].map((opt) => (
                        <button
                          key={opt.value}
                          type="button"
                          onClick={() => { setSubtitleStyle(opt.value); setPreviewTab('subtitle') }}
                          disabled={isLoading || !useSubtitle}
                          className={`py-2 px-1 text-[9px] font-bold rounded-lg border transition-all cursor-pointer ${
                            !useSubtitle
                              ? 'bg-slate-950/20 border-slate-900 text-slate-700 cursor-not-allowed'
                              : subtitleStyle === opt.value
                              ? 'bg-indigo-650/15 border-indigo-500 text-indigo-400 font-black'
                              : 'bg-slate-900/40 border-slate-850 text-slate-500 hover:text-slate-350'
                          }`}
                        >
                          {opt.label}
                        </button>
                      ))}
                    </div>
                  </div>

                  {/* Thumbnail Preset Select */}
                  <div className="space-y-2">
                    <label className="block text-[9px] font-bold text-slate-400 uppercase tracking-wider">Gaya Desain Gambar Mini / Sampul (Preset)</label>
                    <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                      {[
                        { label: 'Glassmorphism Dark', value: 'glass-dark' },
                        { label: 'Hormozi Split-Tag', value: 'split-tag' },
                        { label: 'Cyberpunk Neon', value: 'cyberpunk-neon' },
                        { label: 'Gradient Indigo', value: 'gradient-indigo' },
                        { label: 'Clean Shadow', value: 'clean-overlay' }
                      ].map((opt) => (
                        <button
                          key={opt.value}
                          type="button"
                          onClick={() => { setThumbnailStyle(opt.value); setPreviewTab('thumbnail') }}
                          disabled={isLoading}
                          className={`py-2 px-1 text-[9px] font-bold rounded-lg border transition-all cursor-pointer ${
                            thumbnailStyle === opt.value
                              ? 'bg-indigo-650/15 border-indigo-500 text-indigo-400 font-black'
                              : 'bg-slate-900/40 border-slate-850 text-slate-500 hover:text-slate-350'
                          }`}
                        >
                          {opt.label}
                        </button>
                      ))}
                    </div>
                  </div>
                </div>

                {/* Live Mockup Viewbox */}
                <div className="media-stage flex flex-col items-center justify-center bg-slate-950/70 rounded-xl p-3 border border-slate-850 relative overflow-hidden min-h-[220px] pt-10">
                  <div className="absolute top-2 left-2 right-2 grid grid-cols-2 gap-1 bg-slate-900 p-0.5 rounded-lg border border-slate-800 z-10">
                    <button
                      type="button"
                      onClick={() => setPreviewTab('subtitle')}
                      className={`py-1 text-[8px] font-bold rounded-md transition-all cursor-pointer ${
                        previewTab === 'subtitle' ? 'bg-indigo-650 text-white shadow-sm' : 'text-slate-500 hover:text-slate-300'
                      }`}
                    >
                      Subtitle
                    </button>
                    <button
                      type="button"
                      onClick={() => setPreviewTab('thumbnail')}
                      className={`py-1 text-[8px] font-bold rounded-md transition-all cursor-pointer ${
                        previewTab === 'thumbnail' ? 'bg-indigo-650 text-white shadow-sm' : 'text-slate-500 hover:text-slate-300'
                      }`}
                    >
                      Sampul
                    </button>
                  </div>

                  {previewTab === 'subtitle' ? (
                    useSubtitle ? (
                      <div className="w-[120px] h-[140px] rounded-lg bg-gradient-to-br from-indigo-950/20 via-slate-900 to-pink-950/20 border border-slate-850 flex flex-col justify-end p-2 relative overflow-hidden">
                        <div className="text-center pb-3 select-none">
                          <div
                            style={{
                              backgroundColor: PRESET_STYLES[subtitleStyle].boxBg || 'transparent',
                              padding: PRESET_STYLES[subtitleStyle].boxBg ? '4px 6px' : '0',
                              borderRadius: PRESET_STYLES[subtitleStyle].boxBg ? '4px' : '0',
                              display: PRESET_STYLES[subtitleStyle].boxBg ? 'inline-block' : 'block'
                            }}
                          >
                            <span 
                              style={{ 
                                color: PRESET_STYLES[subtitleStyle].highlight,
                                textShadow: PRESET_STYLES[subtitleStyle].outline === 'none' ? 'none' : PRESET_STYLES[subtitleStyle].outline
                              }}
                              className={`${PRESET_STYLES[subtitleStyle].font} text-[9px]`}
                            >
                              VIRAL{' '}
                            </span>
                            <span 
                              style={{ 
                                color: PRESET_STYLES[subtitleStyle].primary,
                                textShadow: PRESET_STYLES[subtitleStyle].outline === 'none' ? 'none' : PRESET_STYLES[subtitleStyle].outline
                              }}
                              className={`${PRESET_STYLES[subtitleStyle].font} text-[9px]`}
                            >
                              klip
                            </span>
                          </div>
                        </div>
                      </div>
                    ) : (
                      <span className="text-[10px] text-slate-600">Subtitle nonaktif.</span>
                    )
                  ) : (
                    <div className="w-[120px] h-[140px] rounded-lg bg-slate-900 border border-slate-850 flex flex-col justify-between p-2 relative overflow-hidden">
                      <div className="w-full h-[60px] mt-3 rounded bg-slate-950 border border-white/5 flex items-center justify-center relative overflow-hidden">
                        <div className="w-4 h-4 rounded-full bg-black/60 border border-white/70 flex items-center justify-center">
                          <svg className="w-1.5 h-1.5 text-white fill-current ml-0.2" viewBox="0 0 24 24">
                            <path d="M8 5v14l11-7z" />
                          </svg>
                        </div>
                      </div>
                      <div className="relative w-full h-[36px] flex items-center justify-center">
                        {thumbnailStyle === 'glass-dark' && (
                          <div className="w-full py-1 px-0.5 rounded-lg bg-slate-950/90 border border-white/20 shadow-md text-center">
                            <div className="font-black text-[6px] text-slate-300 tracking-tight uppercase leading-none">
                              JUDUL VIRAL
                            </div>
                          </div>
                        )}
                        {thumbnailStyle === 'split-tag' && (
                          <div className="w-full flex flex-col items-center gap-0.5 scale-90 leading-none">
                            <div className="bg-yellow-400 text-black font-black text-[6px] px-1 py-0.5 rounded shadow-sm rotate-[-2.5deg]">
                              JUDUL VIRAL
                            </div>
                          </div>
                        )}
                        {thumbnailStyle === 'cyberpunk-neon' && (
                          <div className="w-full py-1 rounded-lg bg-slate-950 border border-pink-500 text-center shadow-[0_0_4px_rgba(236,72,153,0.6)]">
                            <div className="font-black text-[6px] text-cyan-400 tracking-widest uppercase leading-none font-mono">
                              CYBERPUNK
                            </div>
                          </div>
                        )}
                        {thumbnailStyle === 'gradient-indigo' && (
                          <div className="w-full py-1 rounded-lg bg-gradient-to-br from-indigo-600 to-purple-600 border border-white/10 text-center">
                            <div className="font-black text-[6px] text-white tracking-tight uppercase leading-none">
                              JUDUL VIRAL
                            </div>
                          </div>
                        )}
                        {thumbnailStyle === 'clean-overlay' && (
                          <div className="absolute inset-x-0 bottom-0 text-center leading-none">
                            <div className="font-black text-[6px] text-yellow-400 uppercase drop-shadow-[0_1px_1px_rgba(0,0,0,1)]">
                              JUDUL VIRAL
                            </div>
                          </div>
                        )}
                      </div>
                    </div>
                  )}
                </div>
              </div>

              {/* 7. Prompt Panduan AI (User Prompt) */}
              <div className="space-y-2 border-t border-slate-900 pt-5">
                <label className="block text-[9px] font-bold text-slate-400 uppercase tracking-wider flex items-center gap-1.5">
                  <svg className="w-3.5 h-3.5 text-indigo-400" fill="none" stroke="currentColor" viewBox="0 0 24 24" strokeWidth="2.5">
                    <path strokeLinecap="round" strokeLinejoin="round" d="M9.813 15.904L9 21l8.982-11.795m0 0L17 5l-8.982 11.795m0 0H14.5" />
                  </svg>
                  Panduan Topik / Prompt AI (Opsional)
                </label>
                <textarea
                  value={userPrompt}
                  onChange={(e) => setUserPrompt(e.target.value)}
                  disabled={isLoading}
                  placeholder="Contoh: Cari segmen paling humoris, cari bagian yang membicarakan AI, dll..."
                  rows={2}
                  className="w-full py-2.5 px-3 text-xs rounded-xl bg-slate-950 border border-slate-850 text-slate-200 placeholder-slate-600 focus:outline-none focus:ring-1 focus:ring-indigo-500 resize-none transition-all hover:border-slate-800"
                />
              </div>

            </div>
          )}
        </div>

        {/* 5. Unified Submit Process Button */}
        <button
          type="button"
          onClick={handleStartProcess}
          disabled={isLoading || (sourceType === 'youtube' ? !youtubeUrl.trim() : !selectedFile)}
          className="w-full py-3 bg-gradient-to-r from-indigo-650 via-indigo-600 to-purple-650 hover:from-indigo-600 hover:to-purple-600 disabled:from-slate-800 disabled:to-slate-800 disabled:text-slate-500 text-white rounded-xl text-xs font-black uppercase tracking-wider transition-all duration-300 flex items-center justify-center gap-2 cursor-pointer shadow-lg shadow-indigo-650/15 active:scale-[0.99]"
        >
          {isLoading ? (
            <>
              <svg className="animate-spin h-4 w-4 text-white" viewBox="0 0 24 24">
                <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" fill="none" />
                <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z" />
              </svg>
              Sedang Memproses Video...
            </>
          ) : (
            <>
              <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24" strokeWidth="2.5">
                <path strokeLinecap="round" strokeLinejoin="round" d="M13 10V3L4 14h7v7l9-11h-7z" />
              </svg>
              {sourceType === 'youtube' ? 'Mulai Kliping Link YouTube' : 'Mulai Kliping File Video'}
            </>
          )}
        </button>

      </div>
    </section>
  )
}
