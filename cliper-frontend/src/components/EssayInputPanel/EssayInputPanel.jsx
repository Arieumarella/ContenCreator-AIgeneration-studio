import { useState, useEffect } from 'react'

export default function EssayInputPanel({ onSubmit, isLoading }) {
  const [prompt, setPrompt] = useState(() => localStorage.getItem('essay_prompt') || '')
  const [aspectRatio, setAspectRatio] = useState(() => localStorage.getItem('essay_aspectRatio') || '9:16')
  const [subtitleStyle, setSubtitleStyle] = useState(() => localStorage.getItem('essay_subtitleStyle') || 'tiktok-yellow')
  const [ttsEngine, setTtsEngine] = useState(() => localStorage.getItem('essay_ttsEngine') || 'edge')
  const [ttsGender, setTtsGender] = useState(() => localStorage.getItem('essay_ttsGender') || 'male')
  const [showAdvanced, setShowAdvanced] = useState(() => localStorage.getItem('essay_showAdvanced') === 'true')

  useEffect(() => {
    localStorage.setItem('essay_prompt', prompt)
    localStorage.setItem('essay_aspectRatio', aspectRatio)
    localStorage.setItem('essay_subtitleStyle', subtitleStyle)
    localStorage.setItem('essay_ttsEngine', ttsEngine)
    localStorage.setItem('essay_ttsGender', ttsGender)
    localStorage.setItem('essay_showAdvanced', showAdvanced.toString())
  }, [prompt, aspectRatio, subtitleStyle, ttsEngine, ttsGender, showAdvanced])

  const handleSubmit = (e) => {
    e.preventDefault()
    if (!prompt.trim()) return
    onSubmit(prompt.trim(), {
      aspectRatio,
      subtitleStyle,
      ttsEngine,
      ttsGender
    })
  }

  return (
    <section className="space-y-8 max-w-4xl mx-auto">
      {/* Sleek Header Section */}
      <div className="text-center space-y-2 mt-4">
        <h1 className="text-3xl sm:text-4xl font-extrabold tracking-tight bg-gradient-to-r from-indigo-400 via-purple-300 to-pink-400 bg-clip-text text-transparent">
          Buat Video Esai &amp; Animasi AI
        </h1>
        <p className="text-xs sm:text-sm text-slate-400 max-w-lg mx-auto leading-relaxed">
          Tulis ide atau topik esai Anda, dan biarkan AI merancang naskah, merekam suara narator, memproduksi gambar animasi latar belakang, dan menjahitnya menjadi video utuh.
        </p>
      </div>

      {/* Main Form Card */}
      <form onSubmit={handleSubmit} className="bg-slate-900/30 border border-slate-800/80 rounded-2xl p-6 md:p-8 backdrop-blur-md shadow-2xl relative overflow-hidden space-y-6">
        <div className="absolute top-0 left-0 w-full h-[2px] bg-gradient-to-r from-transparent via-indigo-500/35 to-transparent" />

        {/* Prompt/Ide Input */}
        <div className="space-y-2.5">
          <label className="block text-[10px] font-bold text-slate-400 uppercase tracking-wider">Topik atau Ide Video Esai</label>
          <textarea
            value={prompt}
            onChange={(e) => setPrompt(e.target.value)}
            disabled={isLoading}
            placeholder="Contoh: Mengapa Kerajaan Majapahit runtuh?, Misteri Segitiga Bermuda secara sains, Sejarah lahirnya internet..."
            rows={4}
            required
            className="w-full px-4 py-3 bg-slate-950/60 border border-slate-850 rounded-xl text-xs placeholder:text-slate-650 focus:outline-none focus:ring-1 focus:ring-indigo-500 focus:border-indigo-500 disabled:opacity-50 resize-none transition-all hover:border-slate-800"
          />
        </div>

        {/* Quick Options Grid */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-6 pt-2">
          {/* A. Visual Aspect Ratio */}
          <div className="space-y-2.5">
            <label className="block text-[10px] font-bold text-slate-400 uppercase tracking-wider">Format Layar (Rasio Aspek)</label>
            <div className="grid grid-cols-3 gap-2">
              {[
                {
                  label: 'Vertikal 9:16',
                  value: '9:16',
                  icon: (
                    <div className="w-5 h-8 border border-slate-700/60 rounded flex items-center justify-center relative bg-slate-900 group-hover:border-indigo-400 transition-colors">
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

          {/* B. Voice Over Engine */}
          <div className="space-y-2.5">
            <label className="block text-[10px] font-bold text-slate-400 uppercase tracking-wider">Suara Narator (TTS)</label>
            <div className="bg-slate-950/40 border border-slate-850 p-2 rounded-xl grid grid-cols-2 gap-2 h-[52px] items-center">
              <select
                value={ttsEngine}
                onChange={(e) => setTtsEngine(e.target.value)}
                disabled={isLoading}
                className="w-full bg-slate-900 text-xs py-1.5 px-2 rounded-lg border border-slate-800 text-slate-300 focus:outline-none cursor-pointer"
              >
                <option value="edge">Edge (Gratis)</option>
                <option value="openai">OpenAI (Berbayar)</option>
                <option value="google">Google Cloud</option>
              </select>
              <select
                value={ttsGender}
                onChange={(e) => setTtsGender(e.target.value)}
                disabled={isLoading}
                className="w-full bg-slate-900 text-xs py-1.5 px-2 rounded-lg border border-slate-800 text-slate-300 focus:outline-none cursor-pointer"
              >
                <option value="male">Laki-laki ♂</option>
                <option value="female">Perempuan ♀</option>
              </select>
            </div>
          </div>
        </div>

        {/* Collapsible Advanced Settings */}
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
            <span className="text-[9px] font-medium text-slate-500">Gaya Subtitle &amp; Preset Visual</span>
          </button>

          {showAdvanced && (
            <div className="mt-4 border border-slate-850 bg-slate-950/20 rounded-xl p-5 md:p-6 space-y-6 transition-all duration-300">
              {/* Gaya Subtitle Preset */}
              <div className="space-y-2">
                <label className="block text-[9px] font-bold text-slate-400 uppercase tracking-wider">Desain Gaya Subtitle (Preset)</label>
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
                      onClick={() => setSubtitleStyle(opt.value)}
                      disabled={isLoading}
                      className={`py-2 px-1 text-[9px] font-bold rounded-lg border transition-all cursor-pointer ${
                        subtitleStyle === opt.value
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
          )}
        </div>

        {/* Submit Button */}
        <button
          type="submit"
          disabled={isLoading || !prompt.trim()}
          className="w-full py-3 bg-gradient-to-r from-indigo-650 via-indigo-600 to-purple-650 hover:from-indigo-600 hover:to-purple-600 disabled:from-slate-800 disabled:to-slate-800 disabled:text-slate-500 text-white rounded-xl text-xs font-black uppercase tracking-wider transition-all duration-300 flex items-center justify-center gap-2 cursor-pointer shadow-lg shadow-indigo-650/15 active:scale-[0.99]"
        >
          {isLoading ? (
            <>
              <svg className="animate-spin h-4 w-4 text-white" viewBox="0 0 24 24">
                <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" fill="none" />
                <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z" />
              </svg>
              Sedang Memproduksi Video Esai Animasi...
            </>
          ) : (
            <>
              <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24" strokeWidth="2.5">
                <path strokeLinecap="round" strokeLinejoin="round" d="M13 10V3L4 14h7v7l9-11h-7z" />
              </svg>
              Mulai Generate Video Esai AI
            </>
          )}
        </button>
      </form>
    </section>
  )
}
