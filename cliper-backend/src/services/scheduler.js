import cron from 'node-cron'
import { getDb } from '../db/index.js'
import { dispatchPublishJob } from './publishers/index.js'

let isProcessingQueue = false

async function executeClaimedSchedule(row) {
  const db = getDb()
  try {
    const res = await dispatchPublishJob(row)
    await db.execute(
      `UPDATE publish_schedules
       SET status = ?, published_url = ?, external_post_id = ?, metadata_json = ?, error_log = NULL, updated_at = NOW()
       WHERE id = ?`,
      [
        res.status,
        res.publishedUrl || null,
        res.externalPostId || null,
        JSON.stringify(res.metadata || {}),
        row.id,
      ]
    )
    return { ok: true, status: res.status, result: res }
  } catch (err) {
    const nextRetry = Number(row.retry_count || 0) + 1
    const maxRetries = Math.max(1, Number(row.max_retries || 3))
    const errMsg = err.message || 'Gagal menjalankan jadwal publish'

    if (nextRetry < maxRetries) {
      const backoffMs = nextRetry * 5 * 60 * 1000
      const nextDate = new Date(Date.now() + backoffMs)
      await db.execute(
        `UPDATE publish_schedules
         SET status = 'scheduled', retry_count = ?, scheduled_at = ?, error_log = ?, updated_at = NOW()
         WHERE id = ?`,
        [nextRetry, nextDate, errMsg, row.id]
      )
    } else {
      await db.execute(
        `UPDATE publish_schedules
         SET status = 'failed', retry_count = ?, error_log = ?, updated_at = NOW()
         WHERE id = ?`,
        [nextRetry, errMsg, row.id]
      )
    }
    return { ok: false, error: errMsg }
  }
}

/**
 * Scan due publish_schedules rows (status='scheduled' and scheduled_at <= NOW()) and dispatch atomically.
 */
export async function processDueSchedules({ limit = 5 } = {}) {
  if (isProcessingQueue) return []
  isProcessingQueue = true
  const processed = []

  try {
    const db = getDb()
    const safeLimit = Math.max(1, Math.min(20, parseInt(limit, 10) || 5))
    const [dueRows] = await db.execute(
      `SELECT * FROM publish_schedules
       WHERE status = 'scheduled' AND scheduled_at <= NOW()
       ORDER BY scheduled_at ASC
       LIMIT ${safeLimit}`
    )

    for (const row of dueRows) {
      const [claimRes] = await db.execute(
        `UPDATE publish_schedules SET status = 'processing', updated_at = NOW() WHERE id = ? AND status = 'scheduled'`,
        [row.id]
      )
      if (!claimRes || claimRes.affectedRows !== 1) continue

      const outcome = await executeClaimedSchedule(row)
      processed.push({ id: row.id, platform: row.platform, ...outcome })
    }
    return processed
  } catch (err) {
    console.error('[Scheduler] Error memproses antrean publish:', err.message)
    return processed
  } finally {
    isProcessingQueue = false
  }
}

/**
 * Immediately run or retry a single publish_schedules item regardless of scheduled_at.
 */
export async function runScheduleNow(scheduleId) {
  const db = getDb()
  const [rows] = await db.execute(`SELECT * FROM publish_schedules WHERE id = ?`, [scheduleId])
  if (rows.length === 0) {
    throw new Error('Jadwal publish tidak ditemukan')
  }

  const row = rows[0]
  if (row.status === 'processing') {
    throw new Error('Jadwal ini sedang diproses saat ini')
  }
  if (row.status === 'published') {
    throw new Error('Jadwal ini sudah berhasil dipublikasikan sebelumnya')
  }

  const [claimRes] = await db.execute(
    `UPDATE publish_schedules SET status = 'processing', updated_at = NOW()
     WHERE id = ? AND status IN ('scheduled','failed','assisted_ready','cancelled')`,
    [scheduleId]
  )
  if (!claimRes || claimRes.affectedRows !== 1) {
    throw new Error('Gagal mengunci status jadwal untuk dijalankan')
  }

  return executeClaimedSchedule(row)
}

/**
 * Start background auto-scheduler cron checking due omnichannel schedules every minute.
 */
export function startPublishScheduler() {
  cron.schedule('* * * * *', () => {
    processDueSchedules({ limit: 5 }).catch((err) => {
      console.error('[Scheduler] Cron error:', err.message)
    })
  })
  console.log('[Scheduler] Worker auto-posting omnichannel aktif (setiap menit)')
}
