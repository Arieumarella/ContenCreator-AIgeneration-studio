import { useState, useEffect } from 'react'
import { estimateStudioCost } from '../../services/api'

const TIER_META = {
  free: { label: 'GRATIS', cls: 'bg-emerald-500/15 text-emerald-300 border-emerald-500/30' },
  low: { label: 'HEMAT', cls: 'bg-sky-500/15 text-sky-300 border-sky-500/30' },
  medium: { label: 'MENENGAH', cls: 'bg-amber-500/15 text-amber-300 border-amber-500/30' },
  premium: { label: 'PREMIUM', cls: 'bg-pink-500/15 text-pink-300 border-pink-500/30' },
}

function formatIdr(num) {
  return new Intl.NumberFormat('id-ID', { style: 'currency', currency: 'IDR', maximumFractionDigits: 0 }).format(num || 0)
}

export default function EngineCostCard({
  renderMode = 'scene_based',
  engineProvider = 'local_ffmpeg',
  engineModel = '',
  durationPreset = '30-60s',
  scenes = [],
  ttsEngine = 'edge',
  useNativeAudio = false,
  showBreakdown = false,
}) {
  const [estimate, setEstimate] = useState(null)
  const [expanded, setExpanded] = useState(false)

  const sceneSummaryPayload = scenes.map((s) => ({
    visualSource: s.visualSource || 'ai_image',
    engineProvider: s.engineProvider || engineProvider,
    engineModel: s.engineModel || engineModel,
    durationSec: Number(s.durationSec) || 5,
    narrationText: s.narrationText || '',
  }))

  const payloadKey = JSON.stringify({
    renderMode,
    engineProvider,
    engineModel,
    durationPreset,
    ttsEngine,
    useNativeAudio,
    scenes: sceneSummaryPayload,
  })

  useEffect(() => {
    let active = true
    const parsed = JSON.parse(payloadKey)
    const timer = setTimeout(() => {
      estimateStudioCost(parsed)
        .then((res) => {
          if (active) setEstimate(res.data.estimate || null)
        })
        .catch(() => {
          // keep previous estimate quietly on transient error
        })
    }, 180)

    return () => {
      active = false
      clearTimeout(timer)
    }
  }, [payloadKey])

  if (!estimate) return null

  const tier = TIER_META[estimate.costTier] || TIER_META.low

  return (
    <div className="p-3.5 rounded-xl bg-slate-950/70 border border-slate-800 space-y-2">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2 flex-wrap">
          <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
            Estimasi Biaya Render
          </span>
          <span className={`px-2 py-0.5 rounded text-[10px] font-bold border ${tier.cls}`}>
            {tier.label}
          </span>
          <span className="text-[11px] font-bold text-slate-100">
            {estimate.isFree
              ? 'Gratis ($0.00)'
              : `~$${estimate.totalUsd} USD (≈ ${formatIdr(estimate.totalIdr)})`}
          </span>
        </div>

        <div className="flex items-center gap-2 text-[10px] text-slate-400">
          <span>Durasi: ~{estimate.estimatedTotalSec}s</span>
          {estimate.billableAiSec > 0 && estimate.freeLocalSec > 0 && (
            <span className="px-2 py-0.5 rounded bg-indigo-500/15 text-indigo-300 border border-indigo-500/30 font-semibold">
              Lokal Gratis {estimate.freeLocalSec}s • AI {estimate.billableAiSec}s
            </span>
          )}
          {showBreakdown && estimate.breakdown?.length > 1 && (
            <button
              type="button"
              onClick={() => setExpanded((v) => !v)}
              className="text-indigo-400 hover:underline font-semibold cursor-pointer"
            >
              {expanded ? 'Sembunyikan Rincian' : 'Rincian Per Scene'}
            </button>
          )}
        </div>
      </div>

      <p className="text-[11px] text-slate-400 leading-relaxed">{estimate.savingTip}</p>

      {showBreakdown && expanded && estimate.breakdown?.length > 0 && (
        <div className="pt-2 border-t border-slate-800/80 grid grid-cols-1 sm:grid-cols-2 gap-1.5">
          {estimate.breakdown.map((b, i) => (
            <div key={i} className="px-2.5 py-1.5 rounded-lg bg-slate-900/70 border border-slate-800 flex items-center justify-between gap-2 text-[10px]">
              <span className="text-slate-300 truncate">{b.label} ({b.durationSec}s)</span>
              <span className={`font-bold shrink-0 ${b.isFree ? 'text-emerald-400' : 'text-amber-300'}`}>
                {b.isFree ? 'Gratis' : `~$${b.usd}`}
              </span>
            </div>
          ))}
        </div>
      )}
    </div>
  )
}
