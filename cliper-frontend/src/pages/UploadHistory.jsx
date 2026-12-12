import { useState, useEffect } from 'react'
import { getPublishHistory } from '../services/api'

const STATUS_MAP = {
  idle: { label: 'Idle', color: 'text-slate-500 bg-slate-500/10 border-slate-500/20' },
  processing: { label: 'Memproses', color: 'text-amber-400 bg-amber-500/10 border-amber-500/20' },
  success: { label: 'Berhasil', color: 'text-emerald-400 bg-emerald-500/10 border-emerald-500/20' },
  failed: { label: 'Gagal', color: 'text-red-400 bg-red-500/10 border-red-500/20' },
}

function StatusBadge({ status }) {
  const s = STATUS_MAP[status] || STATUS_MAP.idle
  return (
    <span className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[10px] font-bold border ${s.color}`}>
      <span className={`w-1.5 h-1.5 rounded-full ${status === 'success' ? 'bg-emerald-400' : status === 'failed' ? 'bg-red-400' : status === 'processing' ? 'bg-amber-400 animate-pulse' : 'bg-slate-500'}`} />
      {s.label}
    </span>
  )
}

export default function UploadHistory() {
  const [history, setHistory] = useState([])
  const [loading, setLoading] = useState(true)

  const loadHistory = async () => {
    setLoading(true)
    try {
      const res = await getPublishHistory()
      setHistory(res.data.history || [])
    } catch {
      // silent
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    let active = true
    getPublishHistory()
      .then((res) => {
        if (active) setHistory(res.data.history || [])
      })
      .catch(() => {
        // silent
      })
      .finally(() => {
        if (active) setLoading(false)
      })
    return () => { active = false }
  }, [])

  return (
    <div className="max-w-5xl mx-auto space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-extrabold tracking-tight bg-gradient-to-r from-indigo-400 via-purple-300 to-pink-400 bg-clip-text text-transparent">
            Riwayat Upload
          </h1>
          <p className="text-sm text-slate-400 mt-1">Daftar semua video yang sudah dipublikasikan ke YouTube / TikTok.</p>
        </div>
        <button
          type="button"
          onClick={loadHistory}
          disabled={loading}
          className="px-4 py-2 bg-slate-800 hover:bg-slate-700 border border-slate-700 rounded-xl text-xs font-medium text-slate-300 transition-all cursor-pointer flex items-center gap-2 disabled:opacity-50"
        >
          <svg className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} fill="none" stroke="currentColor" viewBox="0 0 24 24" strokeWidth="2">
            <path strokeLinecap="round" strokeLinejoin="round" d="M4 4v5h.582m15.356 2A8.001 8.001 0 004.582 9m0 0H9m11 11v-5h-.581m0 0a8.003 8.003 0 01-15.357-2m15.357 2H15" />
          </svg>
          Refresh
        </button>
      </div>

      {loading ? (
        <div className="text-center py-20 text-slate-500 text-sm">Memuat...</div>
      ) : history.length === 0 ? (
        <div className="text-center py-20 text-slate-500">
          <svg className="w-12 h-12 mx-auto mb-4 text-slate-700" fill="none" stroke="currentColor" viewBox="0 0 24 24" strokeWidth="1.5">
            <path strokeLinecap="round" strokeLinejoin="round" d="M3 16.5v2.25A2.25 2.25 0 005.25 21h13.5A2.25 2.25 0 0021 18.75V16.5M16.5 12L12 16.5m0 0L7.5 12m4.5 4.5V3" />
          </svg>
          <p className="text-sm font-medium">Belum ada riwayat upload</p>
          <p className="text-xs text-slate-600 mt-1">Video yang sudah diupload akan muncul di sini.</p>
        </div>
      ) : (
        <div className="bg-slate-900/30 border border-slate-800/80 rounded-2xl overflow-hidden backdrop-blur-md shadow-xl">
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-slate-800/80 bg-slate-950/40">
                  <th className="text-left py-3.5 px-4 text-[10px] font-bold text-slate-400 uppercase tracking-wider">Klip</th>
                  <th className="text-left py-3.5 px-4 text-[10px] font-bold text-slate-400 uppercase tracking-wider">Judul</th>
                  <th className="text-center py-3.5 px-4 text-[10px] font-bold text-slate-400 uppercase tracking-wider">YouTube</th>
                  <th className="text-center py-3.5 px-4 text-[10px] font-bold text-slate-400 uppercase tracking-wider">TikTok</th>
                  <th className="text-left py-3.5 px-4 text-[10px] font-bold text-slate-400 uppercase tracking-wider">Tanggal</th>
                  <th className="text-right py-3.5 px-4 text-[10px] font-bold text-slate-400 uppercase tracking-wider">Link</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800/60">
                {history.map((item) => (
                  <tr key={item.id} className="hover:bg-slate-800/20 transition-colors">
                    <td className="py-3.5 px-4">
                      <span className="text-xs font-mono text-slate-400 bg-slate-950 px-2 py-0.5 rounded border border-slate-800">
                        #{item.clipIndex + 1}
                      </span>
                    </td>
                    <td className="py-3.5 px-4">
                      <p className="text-xs text-slate-200 font-medium line-clamp-2 max-w-[240px]">{item.headline}</p>
                      <p className="text-[10px] text-slate-500 mt-0.5">{item.startTime} &ndash; {item.endTime}</p>
                    </td>
                    <td className="py-3.5 px-4 text-center">
                      <StatusBadge status={item.youtube.status} />
                    </td>
                    <td className="py-3.5 px-4 text-center">
                      <StatusBadge status={item.tiktok.status} />
                    </td>
                    <td className="py-3.5 px-4">
                      <span className="text-[11px] text-slate-500">
                        {new Date(item.createdAt).toLocaleDateString('id-ID', { day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' })}
                      </span>
                    </td>
                    <td className="py-3.5 px-4 text-right">
                      {item.youtube.url ? (
                        <a
                          href={item.youtube.url}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1 px-2.5 py-1 bg-red-500/10 border border-red-500/30 rounded-lg text-[10px] font-bold text-red-400 hover:bg-red-500/20 transition-colors"
                        >
                          <svg className="w-3 h-3 fill-current" viewBox="0 0 24 24">
                            <path d="M23.5 6.19a3.02 3.02 0 00-2.12-2.14C19.5 3.5 12 3.5 12 3.5s-7.5 0-9.38.55A3.02 3.02 0 00.5 6.19 31.6 31.6 0 000 12a31.6 31.6 0 00.5 5.81 3.02 3.02 0 002.12 2.14c1.88.55 9.38.55 9.38.55s7.5 0 9.38-.55a3.02 3.02 0 002.12-2.14A31.6 31.6 0 0024 12a31.6 31.6 0 00-.5-5.81zM9.55 15.57V8.43L15.82 12l-6.27 3.57z" />
                          </svg>
                          YouTube
                        </a>
                      ) : item.youtube.status === 'failed' ? (
                        <span className="text-[10px] text-red-400/60">Gagal</span>
                      ) : item.youtube.status === 'processing' ? (
                        <span className="text-[10px] text-amber-400/60 animate-pulse">...</span>
                      ) : null}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  )
}
