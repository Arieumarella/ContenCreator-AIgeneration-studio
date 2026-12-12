const CLIPPER_STEPS = [
  { key: 'downloading', label: 'Mengunduh Video' },
  { key: 'extracting', label: 'Ekstrak Audio' },
  { key: 'transcribing', label: 'Transkripsi AI' },
  { key: 'analyzing', label: 'Analisis Konten' },
  { key: 'rendering', label: 'Render Video' },
  { key: 'complete', label: 'Selesai' },
]

const ESSAY_STEPS = [
  { key: 'generating_script', label: 'Menulis Skrip (DeepSeek AI)' },
  { key: 'generating_images', label: 'Memproduksi Aset Visual (DALL-E AI) & Voice Over' },
  { key: 'rendering', label: 'Render Akhir (FFmpeg)' },
  { key: 'complete', label: 'Selesai' },
]

const STUDIO_STEPS = [
  { key: 'generating_script', label: 'Menulis Storyboard (DeepSeek AI)' },
  { key: 'draft_storyboard', label: 'Review Storyboard' },
  { key: 'generating_images', label: 'Produksi Visual & Voice Over' },
  { key: 'rendering', label: 'Render Akhir Studio' },
  { key: 'complete', label: 'Selesai' },
]

const STATUS_ICONS = {
  pending: (
    <div className="w-6 h-6 rounded-full border-2 border-slate-600" />
  ),
  active: (
    <div className="w-6 h-6 rounded-full border-2 border-indigo-500 border-t-transparent animate-spin" />
  ),
  done: (
    <div className="w-6 h-6 rounded-full bg-indigo-500 flex items-center justify-center">
      <svg className="w-3 h-3 text-white" fill="none" stroke="currentColor" viewBox="0 0 24 24" strokeWidth="3">
        <path strokeLinecap="round" strokeLinejoin="round" d="M5 13l4 4L19 7" />
      </svg>
    </div>
  ),
  error: (
    <div className="w-6 h-6 rounded-full bg-red-500 flex items-center justify-center">
      <svg className="w-3 h-3 text-white" fill="none" stroke="currentColor" viewBox="0 0 24 24" strokeWidth="3">
        <path strokeLinecap="round" strokeLinejoin="round" d="M6 18L18 6M6 6l12 12" />
      </svg>
    </div>
  ),
}

export default function ProcessingStatus({ currentStep, error, jobType }) {
  const steps = jobType === 'studio' ? STUDIO_STEPS : jobType === 'essay' ? ESSAY_STEPS : CLIPPER_STEPS
  const stepIndex = steps.findIndex(s => s.key === currentStep)


  return (
    <section className="max-w-2xl mx-auto mt-12">
      <div className="bg-slate-900/60 border border-slate-800 rounded-xl p-6">
        <h2 className="text-lg font-semibold mb-6 flex items-center gap-2">
          {error ? (
            <span className="text-red-400">Proses Gagal</span>
          ) : (
            <>
              <svg className="animate-spin h-4 w-4 text-indigo-400" viewBox="0 0 24 24">
                <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" fill="none" />
                <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z" />
              </svg>
              Memproses Video...
            </>
          )}
        </h2>

        <div className="space-y-4">
          {steps.map((step, i) => {
            let status = 'pending'
            if (error && i <= stepIndex) status = i === stepIndex ? 'error' : 'done'
            else if (i < stepIndex) status = 'done'
            else if (i === stepIndex) status = 'active'

            return (
              <div key={step.key} className="flex items-center gap-3">
                {STATUS_ICONS[status]}
                <span className={`text-sm ${status === 'active' ? 'text-slate-100 font-medium' : status === 'done' ? 'text-slate-300' : status === 'error' ? 'text-red-400' : 'text-slate-600'}`}>
                  {step.label}
                </span>
              </div>
            )
          })}
        </div>

        {error && (
          <div className="mt-4 p-3 bg-red-500/10 border border-red-500/30 rounded-lg">
            <p className="text-xs text-red-400">{error}</p>
          </div>
        )}
      </div>
    </section>
  )
}
