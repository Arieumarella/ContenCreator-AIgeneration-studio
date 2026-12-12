import { useState } from 'react'
import VideoPreview from './VideoPreview'
import OmnichannelPublishModal from '../Publish/OmnichannelPublishModal'

function CopyButton({ text }) {
  const [copied, setCopied] = useState(false)

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(text)
      setCopied(true)
      setTimeout(() => setCopied(false), 2000)
    } catch (err) {
      console.error('Gagal menyalin teks: ', err)
    }
  }

  return (
    <button
      onClick={handleCopy}
      type="button"
      className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-all flex items-center gap-1.5 cursor-pointer ${
        copied
          ? 'bg-emerald-500/20 text-emerald-400 border border-emerald-500/35 shadow-lg shadow-emerald-500/5'
          : 'bg-slate-800 hover:bg-slate-700 text-slate-300 hover:text-white border border-slate-700/60'
      }`}
    >
      {copied ? (
        <>
          <svg className="w-3.5 h-3.5 text-emerald-400" fill="none" stroke="currentColor" viewBox="0 0 24 24" strokeWidth="2.5">
            <path strokeLinecap="round" strokeLinejoin="round" d="M5 13l4 4L19 7" />
          </svg>
          Tersalin!
        </>
      ) : (
        <>
          <svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24" strokeWidth="2">
            <path strokeLinecap="round" strokeLinejoin="round" d="M8 5H6a2 2 0 00-2 2v12a2 2 0 002 2h10a2 2 0 002-2v-1M8 5a2 2 0 002 2h2a2 2 0 002-2M8 5a2 2 0 012-2h2a2 2 0 012 2m0 0h2a2 2 0 012 2v3m2 4H10m0 0l3-3m-3 3l3 3" />
          </svg>
          Salin
        </>
      )}
    </button>
  )
}

export default function ResultPanel({ clips, onDownload, onPublish, publishStatus }) {
  const [selected, setSelected] = useState(0)
  const [activeTab, setActiveTab] = useState('youtube')
  const [showOmnichannelModal, setShowOmnichannelModal] = useState(false)

  if (!clips || clips.length === 0) return null

  const clip = clips[selected]
  const currentPublishStatus = publishStatus?.[clip.clipId || clip.id] || {}

  return (
    <section className="mt-12 space-y-6">
      {/* Section Title Header */}
      <div className="flex items-center gap-2 mb-2">
        <div className="w-8 h-8 bg-emerald-500/20 rounded-lg flex items-center justify-center">
          <svg className="w-4 h-4 text-emerald-400" fill="none" stroke="currentColor" viewBox="0 0 24 24" strokeWidth="2">
            <path strokeLinecap="round" strokeLinejoin="round" d="M9 12l2 2 4-4m6 2a9 9 0 11-18 0 9 9 0 0118 0z" />
          </svg>
        </div>
        <div>
          <h2 className="text-lg font-semibold text-slate-100">Hasil Kliping & Copywriting</h2>
          <p className="text-xs text-slate-500">Klip video beserta copywriting siap upload hasil analisis kecerdasan buatan.</p>
        </div>
      </div>

      {/* Main Unified Dashboard Grid Layout */}
      <div className="grid grid-cols-1 lg:grid-cols-5 gap-6">
        
        {/* Left Column: Video Preview Player (occupies 2 of 5 cols) */}
        <div className="lg:col-span-2">
          <VideoPreview
            clips={clips}
            selected={selected}
            onSelect={setSelected}
            onDownload={onDownload}
          />
        </div>

        {/* Right Column: Unified Clip Selector + Copywriting Panel (occupies 3 of 5 cols) */}
        <div className="lg:col-span-3 flex flex-col bg-slate-900/60 border border-slate-800/80 rounded-2xl p-6 backdrop-blur-sm shadow-xl relative overflow-hidden">
          <div className="absolute top-0 left-0 w-full h-[2px] bg-gradient-to-r from-transparent via-indigo-500/40 to-transparent" />

          {/* 1. Horizontal Clip Selector Filmstrip */}
          <div className="space-y-3.5 mb-6">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-1.5">
                <h3 className="text-xs font-bold text-slate-400 uppercase tracking-wider">Pilih Klip Terpilih ({clips.length})</h3>
                <span className="px-1.5 py-0.2 bg-slate-800 text-slate-500 rounded text-[9px] font-bold">
                  SKOR 1-10
                </span>
              </div>
              <span className="text-[10px] text-slate-500 font-medium">Klik thumbnail untuk beralih</span>
            </div>
            
            <div className="flex gap-3.5 overflow-x-auto pb-3 pt-1 scrollbar-thin scrollbar-track-transparent scrollbar-thumb-slate-800 snap-x">
              {clips.map((item, i) => {
                const isSelected = i === selected
                return (
                  <button
                    key={i}
                    onClick={() => setSelected(i)}
                    className="flex-none w-[140px] sm:w-[150px] text-left snap-start group cursor-pointer focus:outline-none"
                  >
                    {/* Thumbnail Card Frame */}
                    <div className={`aspect-[9/16] rounded-xl bg-slate-800/50 relative overflow-hidden transition-all duration-300 ${
                      isSelected
                        ? 'ring-2 ring-indigo-500 ring-offset-2 ring-offset-slate-950 scale-[0.97] shadow-lg shadow-indigo-500/10'
                        : 'border border-slate-800 hover:border-indigo-500/30 hover:scale-[1.02]'
                    }`}>
                      {item.thumbnailUrl ? (
                        <img
                          src={item.thumbnailUrl}
                          alt={item.headline}
                          className="w-full h-full object-cover"
                        />
                      ) : (
                        <div className="w-full h-full flex items-center justify-center">
                          <svg className="w-8 h-8 text-slate-700" fill="none" stroke="currentColor" viewBox="0 0 24 24" strokeWidth="1.5">
                            <path strokeLinecap="round" strokeLinejoin="round" d="M15.75 10.5l4.72-4.72a.75.75 0 011.28.53v11.38a.75.75 0 01-1.28.53l-4.72-4.72M4.5 18.75h9a2.25 2.25 0 002.25-2.25v-9a2.25 2.25 0 00-2.25-2.25h-9A2.25 2.25 0 002.25 7.5v9a2.25 2.25 0 002.25 2.25z" />
                          </svg>
                        </div>
                      )}
                      
                      {/* Gradient overlay */}
                      <div className="absolute inset-0 bg-gradient-to-t from-slate-950/90 via-slate-950/10 to-transparent" />

                      {/* Play overlay on hover */}
                      <div className="absolute inset-0 flex items-center justify-center opacity-0 group-hover:opacity-100 transition-opacity duration-200 bg-slate-950/30">
                        <div className="w-7 h-7 rounded-full bg-indigo-600/90 flex items-center justify-center">
                          <svg className="w-3.5 h-3.5 text-white ml-0.5" fill="currentColor" viewBox="0 0 24 24">
                            <polygon points="8,5 8,19 19,12" />
                          </svg>
                        </div>
                      </div>

                      {/* Badge Top Overlay */}
                      <div className="absolute top-1.5 left-1.5 flex flex-col gap-1">
                        <span className={`px-1.5 py-0.5 rounded text-[8px] font-black tracking-wider leading-none ${
                          isSelected ? 'bg-indigo-600 text-white' : 'bg-slate-900/90 text-slate-350'
                        }`}>
                          #{i + 1}
                        </span>
                        {item.score && (
                          <span className="px-1 py-0.5 rounded text-[8px] font-black leading-none bg-emerald-500 text-white shadow-sm flex items-center gap-0.5">
                            ★{parseFloat(item.score).toFixed(1)}
                          </span>
                        )}
                      </div>

                      {/* Duration stamp bottom overlay */}
                      <div className="absolute bottom-1.5 left-1.5">
                        <span className="text-[8px] text-slate-300 font-mono bg-black/60 px-1 py-0.5 rounded">
                          {item.start}
                        </span>
                      </div>
                    </div>
                    
                    {/* Compact Headline text */}
                    <p className={`text-[10px] font-semibold mt-1.5 line-clamp-2 leading-snug transition-colors ${
                      isSelected ? 'text-indigo-400 font-bold' : 'text-slate-400 group-hover:text-slate-300'
                    }`}>
                      {item.headline}
                    </p>
                  </button>
                )
              })}
            </div>
          </div>

          <div className="border-t border-slate-800/60 my-2" />

          {/* 2. Copywriting & Metadata AI Section */}
          <div className="flex-1 flex flex-col mt-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-5">
              <div>
                <div className="flex items-center gap-2">
                  <div className="w-7 h-7 bg-indigo-500/10 border border-indigo-500/20 rounded-lg flex items-center justify-center">
                    <svg className="w-4 h-4 text-indigo-400 animate-pulse" fill="none" stroke="currentColor" viewBox="0 0 24 24" strokeWidth="2.5">
                      <path strokeLinecap="round" strokeLinejoin="round" d="M9.813 15.904L9 21l8.982-11.795m0 0L17 5l-8.982 11.795m0 0H14.5" />
                    </svg>
                  </div>
                  <h4 className="font-semibold text-sm text-slate-200">Copywriting Pemasaran</h4>
                  <span className="px-1.5 py-0.2 text-[8px] font-black text-indigo-400 bg-indigo-500/10 border border-indigo-500/20 rounded-md">
                    KLIP #{selected + 1}
                  </span>
                </div>
              </div>

              {/* Segmented Tab Buttons */}
              <div className="bg-slate-950/60 p-0.5 rounded-xl border border-slate-850 flex gap-0.5 self-start sm:self-auto">
                <button
                  type="button"
                  onClick={() => setActiveTab('youtube')}
                  className={`py-1.5 px-3 text-[10px] font-bold rounded-lg transition-all cursor-pointer flex items-center gap-1.5 ${
                    activeTab === 'youtube'
                      ? 'bg-indigo-600/90 text-white shadow-sm'
                      : 'text-slate-400 hover:text-slate-200 hover:bg-slate-850/40'
                  }`}
                >
                  YouTube Shorts
                </button>
                <button
                  type="button"
                  onClick={() => setActiveTab('tiktok')}
                  className={`py-1.5 px-3 text-[10px] font-bold rounded-lg transition-all cursor-pointer flex items-center gap-1.5 ${
                    activeTab === 'tiktok'
                      ? 'bg-indigo-600/90 text-white shadow-sm'
                      : 'text-slate-400 hover:text-slate-200 hover:bg-slate-850/40'
                  }`}
                >
                  TikTok
                </button>
                <button
                  type="button"
                  onClick={() => setActiveTab('other')}
                  className={`py-1.5 px-3 text-[10px] font-bold rounded-lg transition-all cursor-pointer flex items-center gap-1.5 ${
                    activeTab === 'other'
                      ? 'bg-indigo-600/90 text-white shadow-sm'
                      : 'text-slate-400 hover:text-slate-200 hover:bg-slate-850/40'
                  }`}
                >
                  Cover & CTA
                </button>
              </div>
            </div>

            {/* Tab Contents */}
            <div className="space-y-4 flex-1">
              {activeTab === 'youtube' && (
                <div className="space-y-4">
                  {/* Title */}
                  <div className="space-y-1.5">
                    <div className="flex justify-between items-center">
                      <div className="flex items-center gap-1.5">
                        <span className="text-[9px] font-bold text-slate-400 uppercase tracking-wider">Judul Shorts</span>
                        <span className={`text-[9px] font-bold px-1.5 py-0.2 rounded-md ${
                          (clip.youtubeTitle || '').length <= 100 
                            ? 'bg-slate-950 text-slate-500' 
                            : 'bg-rose-500/10 text-rose-400 border border-rose-500/20'
                        }`}>
                          {(clip.youtubeTitle || '').length}/100 karakter
                        </span>
                      </div>
                      {clip.youtubeTitle && <CopyButton text={clip.youtubeTitle} />}
                    </div>
                    <div className="bg-slate-950/80 border border-slate-850 rounded-xl p-3 font-sans text-xs text-slate-200 select-all leading-relaxed min-h-[44px]">
                      {clip.youtubeTitle || <span className="text-slate-600 italic">Tidak tersedia</span>}
                    </div>
                  </div>

                  {/* Description */}
                  <div className="space-y-1.5">
                    <div className="flex justify-between items-center">
                      <span className="text-[9px] font-bold text-slate-400 uppercase tracking-wider">Deskripsi & Hashtag</span>
                      {clip.youtubeDescription && <CopyButton text={clip.youtubeDescription} />}
                    </div>
                    <div className="bg-slate-950/80 border border-slate-850 rounded-xl p-3 font-sans text-xs text-slate-200 whitespace-pre-wrap select-all leading-relaxed max-h-[140px] overflow-y-auto">
                      {clip.youtubeDescription || <span className="text-slate-600 italic">Tidak tersedia</span>}
                    </div>
                  </div>
                </div>
              )}

              {activeTab === 'tiktok' && (
                <div className="space-y-1.5">
                  <div className="flex justify-between items-center">
                    <div className="flex items-center gap-2">
                      <span className="text-[9px] font-bold text-slate-400 uppercase tracking-wider">Caption TikTok</span>
                      <span className="px-1.5 py-0.2 bg-teal-500/10 border border-teal-500/25 rounded-md text-[8px] font-bold text-teal-400">
                        ⚡ Hook Baris Pertama Aktif
                      </span>
                    </div>
                    {clip.tiktokCaption && <CopyButton text={clip.tiktokCaption} />}
                  </div>
                  <div className="bg-slate-950/80 border border-slate-850 rounded-xl p-3 font-sans text-xs text-slate-200 whitespace-pre-wrap select-all leading-relaxed max-h-[190px] overflow-y-auto">
                    {clip.tiktokCaption || <span className="text-slate-600 italic">Tidak tersedia</span>}
                  </div>
                </div>
              )}

              {activeTab === 'other' && (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  {/* Recommended Cover Time */}
                  <div className="space-y-1.5">
                    <div className="flex justify-between items-center">
                      <span className="text-[9px] font-bold text-slate-400 uppercase tracking-wider">Rekomendasi Cover</span>
                      {clip.recommendedCoverTime && <CopyButton text={clip.recommendedCoverTime} />}
                    </div>
                    <div className="bg-slate-950/80 border border-slate-850 rounded-xl p-3 font-sans text-xs text-slate-200 select-all leading-relaxed min-h-[70px] flex items-center">
                      {clip.recommendedCoverTime || <span className="text-slate-600 italic">Tidak tersedia</span>}
                    </div>
                  </div>

                  {/* CTA Text */}
                  <div className="space-y-1.5">
                    <div className="flex justify-between items-center">
                      <span className="text-[9px] font-bold text-slate-400 uppercase tracking-wider">Call to Action (CTA)</span>
                      {clip.ctaText && <CopyButton text={clip.ctaText} />}
                    </div>
                    <div className="bg-slate-950/80 border border-slate-850 rounded-xl p-3 font-sans text-xs text-slate-200 select-all leading-relaxed min-h-[70px] flex items-center">
                      {clip.ctaText || <span className="text-slate-600 italic">Tidak tersedia</span>}
                    </div>
                  </div>
                </div>
              )}
            </div>
          </div>

          {/* 3. Auto-Upload Actions */}
          <div className="border-t border-slate-800/60 pt-5 mt-5 space-y-4">
            <div className="flex items-center gap-2">
              <svg className="w-4 h-4 text-emerald-400" fill="none" stroke="currentColor" viewBox="0 0 24 24" strokeWidth="2">
                <path strokeLinecap="round" strokeLinejoin="round" d="M4 16v1a3 3 0 003 3h10a3 3 0 003-3v-1m-4-8l-4-4m0 0L8 8m4-4v12" />
              </svg>
              <span className="text-xs font-bold text-slate-400 uppercase tracking-wider">Publikasi Otomatis</span>
            </div>

            {/* Omnichannel Campaign & Anti-Shadowban */}
            <button
              type="button"
              onClick={() => setShowOmnichannelModal(true)}
              className="w-full py-2.5 px-4 rounded-xl text-xs font-bold bg-gradient-to-r from-emerald-600/25 via-indigo-600/25 to-purple-600/25 hover:from-emerald-600/35 hover:via-indigo-600/35 hover:to-purple-600/35 border border-emerald-500/35 text-emerald-200 transition-all cursor-pointer flex items-center justify-between gap-2 shadow-lg shadow-emerald-950/20"
            >
              <span>🚀 Publish Omnichannel &amp; Jadwalkan (Multi-Akun)</span>
              <span className="px-2 py-0.5 rounded-full text-[9px] font-mono bg-emerald-500/20 text-emerald-300 border border-emerald-500/30 shrink-0">
                Anti-Shadowban
              </span>
            </button>

            {/* YouTube */}
            <div className="space-y-1.5">
              <button
                type="button"
                onClick={() => onPublish && onPublish(clip, 'youtube')}
                disabled={currentPublishStatus?.youtube?.status === 'processing' || currentPublishStatus?.youtube?.status === 'success'}
                className="w-full flex items-center justify-center gap-2 py-2.5 px-4 bg-red-500/10 hover:bg-red-500/20 border border-red-500/30 rounded-xl text-xs font-bold text-red-400 transition-all cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed disabled:hover:bg-red-500/10"
              >
                {currentPublishStatus?.youtube?.status === 'processing' ? (
                  <svg className="animate-spin w-4 h-4" viewBox="0 0 24 24">
                    <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" fill="none" />
                    <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z" />
                  </svg>
                ) : (
                  <svg className="w-4 h-4 fill-current" viewBox="0 0 24 24">
                    <path d="M23.5 6.19a3.02 3.02 0 00-2.12-2.14C19.5 3.5 12 3.5 12 3.5s-7.5 0-9.38.55A3.02 3.02 0 00.5 6.19 31.6 31.6 0 000 12a31.6 31.6 0 00.5 5.81 3.02 3.02 0 002.12 2.14c1.88.55 9.38.55 9.38.55s7.5 0 9.38-.55a3.02 3.02 0 002.12-2.14A31.6 31.6 0 0024 12a31.6 31.6 0 00-.5-5.81zM9.55 15.57V8.43L15.82 12l-6.27 3.57z" />
                  </svg>
                )}
                {currentPublishStatus?.youtube?.status === 'success' ? 'Sudah diupload' :
                 currentPublishStatus?.youtube?.status === 'processing' ? currentPublishStatus?.youtube?.phase || 'Mengupload...' :
                 'Unggah ke YouTube'}
              </button>
              {currentPublishStatus?.youtube?.status === 'processing' && (
                <div className="space-y-1">
                  <div className="w-full h-1.5 bg-slate-800 rounded-full overflow-hidden">
                    <div
                      className="h-full bg-gradient-to-r from-red-500 to-red-400 rounded-full transition-all duration-500"
                      style={{ width: `${currentPublishStatus?.youtube?.progress || 0}%` }}
                    />
                  </div>
                  <div className="flex justify-between text-[9px] text-slate-500">
                    <span>{currentPublishStatus?.youtube?.phase || 'Mengupload...'}</span>
                    <span className="font-mono">{currentPublishStatus?.youtube?.progress || 0}%</span>
                  </div>
                </div>
              )}
            </div>

            {/* TikTok */}
            <div className="space-y-1.5">
              <button
                type="button"
                onClick={() => onPublish && onPublish(clip, 'tiktok')}
                disabled={currentPublishStatus?.tiktok?.status === 'processing' || currentPublishStatus?.tiktok?.status === 'success'}
                className="w-full flex items-center justify-center gap-2 py-2.5 px-4 bg-purple-500/10 hover:bg-purple-500/20 border border-purple-500/30 rounded-xl text-xs font-bold text-purple-400 transition-all cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed disabled:hover:bg-purple-500/10"
              >
                {currentPublishStatus?.tiktok?.status === 'processing' ? (
                  <svg className="animate-spin w-4 h-4" viewBox="0 0 24 24">
                    <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" fill="none" />
                    <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z" />
                  </svg>
                ) : (
                  <svg className="w-4 h-4 fill-current" viewBox="0 0 24 24">
                    <path d="M19.59 6.69a4.83 4.83 0 01-3.77-4.25V2h-3.45v13.67a2.89 2.89 0 01-2.88 2.9 2.89 2.89 0 01-2.88-2.89 2.89 2.89 0 012.88-2.89c.36 0 .69.06 1.01.18V8.24a6.36 6.36 0 00-1.01-.08 6.33 6.33 0 00-6.34 6.33 6.33 6.33 0 006.34 6.34 6.33 6.33 0 006.34-6.34V9.74c.67.43 1.43.73 2.24.84v-3.9c-.32-.02-.63-.07-.94-.17z" />
                  </svg>
                )}
                {currentPublishStatus?.tiktok?.status === 'success' ? 'Sudah diupload' :
                 currentPublishStatus?.tiktok?.status === 'processing' ? currentPublishStatus?.tiktok?.phase || 'Mengupload...' :
                 'Unggah ke TikTok'}
              </button>
              {currentPublishStatus?.tiktok?.status === 'processing' && (
                <div className="space-y-1">
                  <div className="w-full h-1.5 bg-slate-800 rounded-full overflow-hidden">
                    <div
                      className="h-full bg-gradient-to-r from-purple-500 to-purple-400 rounded-full transition-all duration-500"
                      style={{ width: `${currentPublishStatus?.tiktok?.progress || 0}%` }}
                    />
                  </div>
                  <div className="flex justify-between text-[9px] text-slate-500">
                    <span>{currentPublishStatus?.tiktok?.phase || 'Mengupload...'}</span>
                    <span className="font-mono">{currentPublishStatus?.tiktok?.progress || 0}%</span>
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>
      </div>

      {showOmnichannelModal && (
        <OmnichannelPublishModal
          isOpen={showOmnichannelModal}
          onClose={() => setShowOmnichannelModal(false)}
          contentType="clip"
          clip={clip}
        />
      )}
    </section>
  )
}

