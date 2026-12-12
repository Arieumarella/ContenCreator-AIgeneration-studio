import { execSync, spawn } from 'child_process'
import { existsSync } from 'fs'

function runFFmpeg(args) {
  return new Promise((resolvePromise, rejectPromise) => {
    const proc = spawn('ffmpeg', args)
    let stderr = ''
    proc.stderr.on('data', (d) => { stderr += d.toString() })
    proc.on('close', (code) => {
      if (code === 0) resolvePromise()
      else rejectPromise(new Error(`FFmpeg Local Adapter gagal (code ${code}): ${stderr.slice(-400)}`))
    })
    proc.on('error', rejectPromise)
  })
}

function resolveDimensions(aspectRatio) {
  if (aspectRatio === '16:9') return { width: 1280, height: 720 }
  if (aspectRatio === '1:1') return { width: 720, height: 720 }
  return { width: 720, height: 1280 }
}

/**
 * Standalone Local CPU FFmpeg Engine Adapter.
 * Generates Ken Burns animated MP4 clips without importing studio_pipeline (avoids circular deps).
 */
export const localFfmpegAdapter = {
  provider: 'local_ffmpeg',
  renderMode: 'scene_based',

  async generateVideo({
    imagePath,
    audioPath = null,
    aspectRatio = '9:16',
    duration = 5,
    outputPath,
  } = {}) {
    if (!imagePath || !existsSync(imagePath)) {
      throw new Error('imagePath wajib diisi dan harus mengarah ke berkas gambar yang valid')
    }
    if (!outputPath) {
      throw new Error('outputPath wajib diisi untuk merender video lokal')
    }

    const { width, height } = resolveDimensions(aspectRatio)
    const safeDur = Math.max(2, Number(duration) || 5)
    const fps = 24
    const totalFrames = Math.max(fps * 2, Math.ceil(safeDur * fps))
    const zpW = Math.round(width * 1.2)
    const zpH = Math.round(height * 1.2)
    const vf = `scale=${zpW}:${zpH},setsar=1,zoompan=z='min(zoom+0.0012,1.14)':x='iw/2-(iw/zoom/2)':y='ih/2-(ih/zoom/2)':d=${totalFrames}:s=${width}x${height}:fps=${fps},format=yuv420p`

    const args = ['-y', '-loop', '1', '-i', imagePath]
    if (audioPath && existsSync(audioPath)) {
      args.push('-i', audioPath)
    } else {
      args.push('-f', 'lavfi', '-i', 'anullsrc=r=44100:cl=stereo')
    }

    args.push(
      '-map', '0:v:0',
      '-map', '1:a:0',
      '-vf', vf,
      '-c:v', 'libx264',
      '-preset', 'ultrafast',
      '-t', safeDur.toFixed(3),
      '-pix_fmt', 'yuv420p',
      '-r', String(fps),
      '-c:a', 'aac',
      '-b:a', '128k',
      '-ar', '44100',
      '-ac', '2',
      '-shortest',
      outputPath
    )

    await runFFmpeg(args)
    return {
      videoPath: outputPath,
      duration: safeDur,
      metadata: {
        provider: 'local_ffmpeg',
        modelId: 'ffmpeg-kenburns',
        aspectRatio,
      },
    }
  },

  async testConnection() {
    try {
      execSync('ffmpeg -version', { stdio: 'ignore', timeout: 5000 })
      return { valid: true, message: 'FFmpeg lokal siap digunakan (Gratis & CPU-Optimized)' }
    } catch {
      return { valid: false, message: 'FFmpeg tidak ditemukan di PATH sistem' }
    }
  },
}
