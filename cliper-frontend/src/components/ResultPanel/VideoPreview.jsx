export default function VideoPreview({ clips, selected, onSelect, onDownload }) {
  const clip = clips[selected]

  if (!clip) return null

  return (
    <div className="bg-slate-900/60 border border-slate-800 rounded-xl p-6">
      <div className="flex items-center justify-between mb-4">
        <h3 className="font-semibold">Preview Klip</h3>
        <div className="flex gap-1">
          {clips.map((_, i) => (
            <button
              key={i}
              onClick={() => onSelect(i)}
              className={`w-2 h-2 rounded-full transition-colors ${i === selected ? 'bg-indigo-500' : 'bg-slate-700 hover:bg-slate-500'}`}
            />
          ))}
        </div>
      </div>

      <div className="aspect-[9/16] max-h-[60vh] bg-slate-800 rounded-lg overflow-hidden flex items-center justify-center mb-4">
        {clip.videoUrl ? (
          <video
            key={selected}
            src={clip.videoUrl}
            controls
            autoPlay
            className="w-full h-full object-contain"
          />
        ) : (
          <div className="text-center text-slate-600">
            <svg className="w-16 h-16 mx-auto mb-2" fill="none" stroke="currentColor" viewBox="0 0 24 24" strokeWidth="1.5">
              <path strokeLinecap="round" strokeLinejoin="round" d="M15.75 10.5l4.72-4.72a.75.75 0 011.28.53v11.38a.75.75 0 01-1.28.53l-4.72-4.72M4.5 18.75h9a2.25 2.25 0 002.25-2.25v-9a2.25 2.25 0 00-2.25-2.25h-9A2.25 2.25 0 002.25 7.5v9a2.25 2.25 0 002.25 2.25z" />
            </svg>
            <p className="text-sm">Video akan tampil setelah rendering selesai</p>
          </div>
        )}
      </div>

      <div className="space-y-3">
        <h4 className="text-sm font-medium">{clip.headline}</h4>
        <div className="flex items-center gap-3 text-xs text-slate-400">
          <span className="font-mono">{clip.start} &ndash; {clip.end}</span>
          <span className="w-1 h-1 rounded-full bg-slate-600" />
          <span>Klip {selected + 1} dari {clips.length}</span>
        </div>
        <button
          onClick={() => onDownload(selected)}
          className="w-full py-2.5 bg-indigo-600 hover:bg-indigo-700 rounded-lg text-sm font-medium transition-colors flex items-center justify-center gap-2"
        >
          <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24" strokeWidth="2">
            <path strokeLinecap="round" strokeLinejoin="round" d="M12 10v6m0 0l-3-3m3 3l3-3m2 8H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z" />
          </svg>
          Unduh Video
        </button>
      </div>
    </div>
  )
}
