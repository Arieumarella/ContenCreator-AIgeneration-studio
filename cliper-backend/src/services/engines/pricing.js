import { ENGINE_CATALOG, findEngineMeta } from './registry.js'

export const IDR_PER_USD = 16000

const DURATION_ESTIMATES = {
  '15-30s': { sceneCount: 3, secPerScene: 8, totalSec: 25 },
  '30-60s': { sceneCount: 5, secPerScene: 9, totalSec: 45 },
  '1-3m': { sceneCount: 8, secPerScene: 15, totalSec: 120 },
  '5-15m': { sceneCount: 12, secPerScene: 40, totalSec: 480 },
}

const TTS_USD_PER_1K_CHARS = {
  edge: 0,
  openai: 0.015,
  google: 0.004,
}

/**
 * Look up pricing metadata for a given provider + modelId.
 * Falls back gracefully to the provider's first model if a custom slug is used.
 */
export function findModelPricing(provider = 'local_ffmpeg', modelId = '') {
  const meta = findEngineMeta(provider) || ENGINE_CATALOG[0]
  if (!meta || meta.provider === 'local_ffmpeg') {
    return {
      provider: 'local_ffmpeg',
      modelId: modelId || 'ffmpeg-kenburns',
      modelName: 'FFmpeg Ken Burns (Lokal)',
      unit: 'free',
      usdPerUnit: 0,
      costTier: 'free',
      speedTier: 'fast',
    }
  }

  const matched = meta.models.find((m) => m.id === modelId) || meta.models[0]
  const p = matched?.pricing || { unit: 'per_sec', usdPerUnit: 0.05, costTier: 'medium', speedTier: 'medium' }
  return {
    provider: meta.provider,
    modelId: modelId || matched?.id || '',
    modelName: matched?.name || modelId || meta.name,
    unit: p.unit,
    usdPerUnit: Number(p.usdPerUnit) || 0,
    costTier: p.costTier || 'medium',
    speedTier: p.speedTier || 'medium',
  }
}

function computeVideoCostUsd(pricing, durationSec) {
  if (!pricing || pricing.unit === 'free' || pricing.usdPerUnit <= 0) return 0
  const dur = Math.max(0, Number(durationSec) || 0)
  if (pricing.unit === 'per_min') {
    return (dur / 60) * pricing.usdPerUnit
  }
  return dur * pricing.usdPerUnit
}

function resolveCostTier(totalUsd) {
  if (totalUsd <= 0) return 'free'
  if (totalUsd < 0.5) return 'low'
  if (totalUsd < 2.5) return 'medium'
  return 'premium'
}

/**
 * Estimate pre-render project cost (USD & IDR) across single-engine, turnkey, and hybrid per-scene mixes.
 */
export function estimateStudioCost({
  renderMode = 'scene_based',
  engineProvider = 'local_ffmpeg',
  engineModel = '',
  durationPreset = '30-60s',
  scenes = [],
  ttsEngine = 'edge',
  useNativeAudio = false,
} = {}) {
  const preset = DURATION_ESTIMATES[durationPreset] || DURATION_ESTIMATES['30-60s']
  const effectiveEngineMeta = findEngineMeta(engineProvider)
  const effectiveRenderMode = renderMode || effectiveEngineMeta?.renderMode || 'scene_based'

  const breakdown = []
  let videoUsd = 0
  let billableAiSec = 0
  let freeLocalSec = 0
  let estimatedTotalSec = 0
  let ttsChars = 0

  const hasExplicitScenes = Array.isArray(scenes) && scenes.length > 0

  if (effectiveRenderMode === 'turnkey_full_video' && engineProvider !== 'local_ffmpeg') {
    const pricing = findModelPricing(engineProvider, engineModel)
    estimatedTotalSec = hasExplicitScenes
      ? scenes.reduce((acc, s) => acc + Math.max(2, Number(s.durationSec ?? s.duration_sec) || 5), 0)
      : preset.totalSec
    const segUsd = computeVideoCostUsd(pricing, estimatedTotalSec)
    videoUsd += segUsd
    billableAiSec = estimatedTotalSec

    breakdown.push({
      label: 'Video Utuh Turnkey / Cloud',
      provider: engineProvider,
      modelId: pricing.modelId,
      visualSource: 'turnkey_full_video',
      durationSec: Number(estimatedTotalSec.toFixed(1)),
      usd: Number(segUsd.toFixed(3)),
      idr: Math.round(segUsd * IDR_PER_USD),
      isFree: segUsd === 0,
    })
  } else if (hasExplicitScenes) {
    scenes.forEach((sc, idx) => {
      const dur = Math.max(2, Number(sc.durationSec ?? sc.duration_sec) || 5)
      estimatedTotalSec += dur
      const visualSource = sc.visualSource || sc.visual_source || 'ai_image'
      const sceneProvider = sc.engineProvider || sc.engine_provider || engineProvider || 'local_ffmpeg'
      const sceneModel = sc.engineModel || sc.engine_model || engineModel || ''
      const isPaidAiClip = visualSource === 'ai_video' && sceneProvider !== 'local_ffmpeg'

      if (isPaidAiClip) {
        const pricing = findModelPricing(sceneProvider, sceneModel)
        const segUsd = computeVideoCostUsd(pricing, dur)
        videoUsd += segUsd
        billableAiSec += dur
        if (!useNativeAudio) {
          const textLen = String(sc.narrationText ?? sc.narration_text ?? '').length || dur * 14
          ttsChars += textLen
        }
        breakdown.push({
          sceneIndex: idx,
          label: `Scene #${idx + 1} (${pricing.modelName})`,
          provider: sceneProvider,
          modelId: pricing.modelId,
          visualSource,
          durationSec: Number(dur.toFixed(1)),
          usd: Number(segUsd.toFixed(3)),
          idr: Math.round(segUsd * IDR_PER_USD),
          isFree: segUsd === 0,
        })
      } else {
        freeLocalSec += dur
        const textLen = String(sc.narrationText ?? sc.narration_text ?? '').length || dur * 14
        ttsChars += textLen
        breakdown.push({
          sceneIndex: idx,
          label: `Scene #${idx + 1} (Lokal Gratis: ${visualSource})`,
          provider: 'local_ffmpeg',
          modelId: 'ffmpeg-kenburns',
          visualSource,
          durationSec: Number(dur.toFixed(1)),
          usd: 0,
          idr: 0,
          isFree: true,
        })
      }
    })
  } else {
    // Pre-storyboard estimate based on durationPreset
    estimatedTotalSec = preset.totalSec
    const isPaidProvider = engineProvider && engineProvider !== 'local_ffmpeg'
    const pricing = findModelPricing(engineProvider, engineModel)

    if (isPaidProvider) {
      videoUsd = computeVideoCostUsd(pricing, estimatedTotalSec)
      billableAiSec = estimatedTotalSec
      if (!useNativeAudio) {
        ttsChars = estimatedTotalSec * 14
      }
    } else {
      freeLocalSec = estimatedTotalSec
      ttsChars = estimatedTotalSec * 14
    }

    breakdown.push({
      label: `Estimasi ${preset.sceneCount} Scene (~${preset.totalSec}s)`,
      provider: engineProvider || 'local_ffmpeg',
      modelId: pricing.modelId,
      visualSource: isPaidProvider ? 'ai_video' : 'ai_image',
      durationSec: estimatedTotalSec,
      usd: Number(videoUsd.toFixed(3)),
      idr: Math.round(videoUsd * IDR_PER_USD),
      isFree: videoUsd === 0,
    })
  }

  const ttsRate = TTS_USD_PER_1K_CHARS[ttsEngine] || 0
  const ttsUsd = ttsRate > 0 ? (ttsChars / 1000) * ttsRate : 0
  const totalUsd = Number((videoUsd + ttsUsd).toFixed(3))
  const totalIdr = Math.round(totalUsd * IDR_PER_USD)

  let savingTip = '100% Gratis — seluruh scene dirender di CPU lokal menggunakan FFmpeg + Sharp.'
  if (billableAiSec > 0 && freeLocalSec > 0) {
    savingTip = `Mode Hybrid Hemat: ${Math.round(freeLocalSec)} detik dirender GRATIS secara lokal, dan hanya ${Math.round(billableAiSec)} detik memakai AI Video.`
  } else if (billableAiSec > 0) {
    savingTip = effectiveRenderMode === 'turnkey_full_video'
      ? 'Mode Video Utuh / Cloud memproses video penuh di server API tanpa beban CPU lokal.'
      : 'Tips Hemat: Ganti visual beberapa scene penjelas ke AI Image atau Aset Workspace/B-Roll agar hanya Hook yang memakai kuota AI Video!'
  }

  return {
    currency: 'USD',
    idrPerUsd: IDR_PER_USD,
    renderMode: effectiveRenderMode,
    engineProvider,
    engineModel,
    totalUsd,
    totalIdr,
    videoUsd: Number(videoUsd.toFixed(3)),
    ttsUsd: Number(ttsUsd.toFixed(4)),
    isFree: totalUsd === 0,
    costTier: resolveCostTier(totalUsd),
    estimatedTotalSec: Number(estimatedTotalSec.toFixed(1)),
    billableAiSec: Number(billableAiSec.toFixed(1)),
    freeLocalSec: Number(freeLocalSec.toFixed(1)),
    breakdown,
    savingTip,
  }
}
