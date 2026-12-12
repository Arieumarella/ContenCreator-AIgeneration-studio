import { useState, useEffect, useRef } from 'react'

const FALLBACK_SCRIPTS = [
  {
    id: 'edukasi',
    title: 'Gaya Edukasi & Storytelling (~25 detik)',
    tip: 'Baca dengan intonasi santai namun jelas di ruangan tenang.',
    text: 'Tahukah kamu kenapa banyak kreator gagal konsisten membuat konten setiap hari? Bukan karena kehabisan ide, tapi karena proses produksinya terlalu lama. Sekarang, cukup dengan satu alur kerja yang rapi, ide sederhana bisa langsung berubah menjadi video menarik yang siap ditonton ribuan orang!',
  },
  {
    id: 'promosi',
    title: 'Gaya Promosi Toko & Affiliate (~25 detik)',
    tip: 'Gunakan nada antusias seperti sedang merekomendasikan produk favorit ke teman.',
    text: 'Jujur, awalnya aku juga ragu sebelum coba produk ini! Tapi setelah dipakai seminggu penuh, hasilnya benar-benar di luar ekspektasi. Bahannya kokoh, praktis dibawa ke mana saja, dan harganya masih sangat ramah di kantong. Cek keranjang sekarang sebelum stok promonya habis!',
  },
  {
    id: 'informatif',
    title: 'Gaya Berita & Penjelasan Singkat (~25 detik)',
    tip: 'Jaga tempo stabil dan artikulasi tegas di setiap kalimat.',
    text: 'Perkembangan teknologi kecerdasan buatan tahun ini membawa perubahan besar bagi industri kreatif digital. Mulai dari penyuntingan video otomatis hingga pengelolaan publikasi multi-platform, kreator kini dapat fokus penuh pada kualitas pesan dan strategi pemasaran.',
  },
]

function formatDurationClock(sec) {
  const m = String(Math.floor(sec / 60)).padStart(2, '0')
  const s = String(sec % 60).padStart(2, '0')
  return `${m}:${s}`
}

export default function VoiceRecorderWidget({ scripts = [], onRecorded, disabled = false }) {
  const scriptList = scripts.length > 0 ? scripts : FALLBACK_SCRIPTS
  const [selectedScriptIdx, setSelectedScriptIdx] = useState(0)
  const [recording, setRecording] = useState(false)
  const [elapsedSec, setElapsedSec] = useState(0)
  const [previewUrl, setPreviewUrl] = useState('')
  const [recError, setRecError] = useState(null)

  const mediaRecorderRef = useRef(null)
  const streamRef = useRef(null)
  const chunksRef = useRef([])
  const timerRef = useRef(null)
  const previewUrlRef = useRef('')

  useEffect(() => {
    return () => {
      if (timerRef.current) clearInterval(timerRef.current)
      if (streamRef.current) {
        streamRef.current.getTracks().forEach((t) => t.stop())
      }
      if (previewUrlRef.current) {
        URL.revokeObjectURL(previewUrlRef.current)
      }
    }
  }, [])

  const startRecording = async () => {
    if (disabled) return
    setRecError(null)
    if (!navigator.mediaDevices?.getUserMedia || typeof MediaRecorder === 'undefined') {
      setRecError('Browser Anda tidak mendukung rekaman mikrofon langsung. Silakan gunakan tab Upload File.')
      return
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true })
      streamRef.current = stream
      chunksRef.current = []

      const mimeType = MediaRecorder.isTypeSupported('audio/webm;codecs=opus')
        ? 'audio/webm;codecs=opus'
        : MediaRecorder.isTypeSupported('audio/webm')
          ? 'audio/webm'
          : ''

      const recorder = mimeType ? new MediaRecorder(stream, { mimeType }) : new MediaRecorder(stream)
      mediaRecorderRef.current = recorder

      recorder.ondataavailable = (ev) => {
        if (ev.data && ev.data.size > 0) chunksRef.current.push(ev.data)
      }

      recorder.onstop = () => {
        if (timerRef.current) clearInterval(timerRef.current)
        if (streamRef.current) {
          streamRef.current.getTracks().forEach((t) => t.stop())
          streamRef.current = null
        }

        const outType = recorder.mimeType || 'audio/webm'
        const blob = new Blob(chunksRef.current, { type: outType })
        const ext = outType.includes('ogg') ? '.ogg' : outType.includes('mp4') ? '.m4a' : '.webm'
        const file = new File([blob], `rekaman-suara-${Date.now()}${ext}`, { type: outType })

        if (previewUrlRef.current) URL.revokeObjectURL(previewUrlRef.current)
        const nextUrl = URL.createObjectURL(blob)
        previewUrlRef.current = nextUrl
        setPreviewUrl(nextUrl)
        setRecording(false)

        const activeScript = scriptList[selectedScriptIdx]
        onRecorded?.(file, activeScript?.text || '')
      }

      recorder.start(250)
      setElapsedSec(0)
      setRecording(true)
      timerRef.current = setInterval(() => {
        setElapsedSec((prev) => prev + 1)
      }, 1000)
    } catch (err) {
      setRecError(err.message || 'Gagal mengakses mikrofon. Pastikan izin mikrofon diberikan.')
      setRecording(false)
    }
  }

  const stopRecording = () => {
    if (mediaRecorderRef.current && mediaRecorderRef.current.state !== 'inactive') {
      mediaRecorderRef.current.stop()
    }
  }

  const activeScript = scriptList[selectedScriptIdx] || scriptList[0]

  return (
    <div className="space-y-3">
      {/* Guide Script Selector */}
      <div className="rounded-xl bg-slate-950/70 border border-slate-800 p-3.5 space-y-2.5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className="text-[10px] font-bold uppercase tracking-wider text-indigo-300">
            Skrip Panduan Baca (Agar AI Menangkap Intonasi Anda)
          </span>
          <div className="flex flex-wrap gap-1">
            {scriptList.map((sc, idx) => (
              <button
                key={sc.id}
                type="button"
                disabled={recording}
                onClick={() => setSelectedScriptIdx(idx)}
                className={`px-2 py-0.5 rounded-md text-[10px] font-bold border transition-colors cursor-pointer ${
                  selectedScriptIdx === idx
                    ? 'bg-indigo-600/20 border-indigo-500 text-indigo-200'
                    : 'bg-slate-900 border-slate-800 text-slate-400 hover:text-slate-200'
                }`}
              >
                {idx === 0 ? 'Edukasi' : idx === 1 ? 'Promosi' : 'Berita'}
              </button>
            ))}
          </div>
        </div>

        <p className="text-xs text-slate-200 leading-relaxed bg-slate-900/70 rounded-lg p-3 border border-slate-800/80">
          &ldquo;{activeScript?.text}&rdquo;
        </p>
        <p className="text-[10px] text-slate-400">
          Tip: {activeScript?.tip} Usahakan durasi rekaman <strong>15–45 detik</strong> untuk hasil kloning paling mirip.
        </p>
      </div>

      {/* Controls */}
      <div className="flex flex-wrap items-center gap-3">
        {!recording ? (
          <button
            type="button"
            disabled={disabled}
            onClick={startRecording}
            className="px-4 py-2.5 rounded-xl bg-red-600 hover:bg-red-500 disabled:opacity-50 text-white text-xs font-bold flex items-center gap-2 transition-all cursor-pointer shadow-lg shadow-red-600/20"
          >
            <span className="w-2.5 h-2.5 rounded-full bg-white" />
            {previewUrl ? 'Rekam Ulang Sampel' : 'Mulai Rekam Suara'}
          </button>
        ) : (
          <button
            type="button"
            onClick={stopRecording}
            className="px-4 py-2.5 rounded-xl bg-amber-600 hover:bg-amber-500 text-white text-xs font-bold flex items-center gap-2 transition-all cursor-pointer animate-pulse"
          >
            <span className="w-2.5 h-2.5 rounded-sm bg-white" />
            Selesai Merekam ({formatDurationClock(elapsedSec)})
          </button>
        )}

        {recording && (
          <span className={`text-xs font-semibold ${elapsedSec >= 15 ? 'text-emerald-400' : 'text-amber-300'}`}>
            {elapsedSec >= 15
              ? 'Durasi optimal tercapai — boleh selesaikan kapan saja'
              : `Teruskan bicara (${15 - elapsedSec} dtk lagi agar optimal)`}
          </span>
        )}
      </div>

      {recError && (
        <div className="p-2.5 rounded-xl bg-red-500/10 border border-red-500/30 text-xs text-red-300">
          {recError}
        </div>
      )}

      {previewUrl && !recording && (
        <div className="p-3 rounded-xl bg-emerald-500/10 border border-emerald-500/25 space-y-1.5">
          <div className="text-[11px] font-bold text-emerald-300">
            ✓ Rekaman siap ({formatDurationClock(elapsedSec)}) — sistem akan otomatis menjernihkan audio saat disimpan:
          </div>
          <audio controls src={previewUrl} className="w-full h-9" />
        </div>
      )}
    </div>
  )
}
