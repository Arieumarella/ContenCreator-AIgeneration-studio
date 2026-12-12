import cron from 'node-cron'
import { existsSync, readdirSync, statSync, unlinkSync } from 'fs'
import { join, dirname } from 'path'
import { fileURLToPath } from 'url'

const __dirname = dirname(fileURLToPath(import.meta.url))
const UPLOAD_DIR = join(__dirname, '..', '..', 'uploads')

// Raw/intermediate media only. Job rows, clips, and published outputs are never deleted here.
const PURGE_SUBDIRS = ['raw_videos']

export function startCleanupJob() {
  const interval = process.env.CLEANUP_INTERVAL || '0 */6 * * *'

  cron.schedule(interval, () => {
    cleanup().catch((err) => console.error('[Cleanup] Error:', err.message))
  })

  console.log(`[Cleanup] Jadwal pembersihan: ${interval}`)
}

async function cleanup() {
  try {
    const retentionDays = Math.max(1, parseInt(process.env.MEDIA_RETENTION_DAYS, 10) || 7)
    const cutoff = Date.now() - retentionDays * 24 * 60 * 60 * 1000
    let removed = 0
    let freedBytes = 0

    for (const sub of PURGE_SUBDIRS) {
      const dir = join(UPLOAD_DIR, sub)
      if (!existsSync(dir)) continue
      for (const file of readdirSync(dir)) {
        const full = join(dir, file)
        try {
          const stat = statSync(full)
          if (!stat.isFile() || stat.mtimeMs >= cutoff) continue
          freedBytes += stat.size
          unlinkSync(full)
          removed++
        } catch {}
      }
    }

    if (removed > 0) {
      const mb = (freedBytes / (1024 * 1024)).toFixed(1)
      console.log(`[Cleanup] ${removed} berkas media mentah > ${retentionDays} hari dihapus (${mb} MB)`)
    }
  } catch (err) {
    console.error('[Cleanup] Error:', err.message)
  }
}
