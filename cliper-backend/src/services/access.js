import { getDb } from '../db/index.js'

export async function findOwnedBrand(userId, brandId) {
  if (!brandId) return null
  const [rows] = await getDb().execute(`SELECT * FROM brands WHERE id = ? AND user_id = ?`, [brandId, userId])
  return rows[0] || null
}

export async function findOwnedProduct(userId, productId) {
  if (!productId) return null
  const [rows] = await getDb().execute(
    `SELECT p.* FROM brand_products p JOIN brands b ON b.id = p.brand_id WHERE p.id = ? AND b.user_id = ?`,
    [productId, userId]
  )
  return rows[0] || null
}

export async function findOwnedJob(userId, jobId) {
  const [rows] = await getDb().execute(`SELECT * FROM jobs WHERE id = ? AND user_id = ?`, [jobId, userId])
  return rows[0] || null
}

export async function findOwnedClip(userId, clipId) {
  const [rows] = await getDb().execute(
    `SELECT c.* FROM clips c JOIN jobs j ON j.id = c.job_id WHERE c.id = ? AND j.user_id = ?`,
    [clipId, userId]
  )
  return rows[0] || null
}

export async function findOwnedPost(userId, postId) {
  const [rows] = await getDb().execute(`SELECT * FROM content_posts WHERE id = ? AND user_id = ?`, [postId, userId])
  return rows[0] || null
}

export async function findOwnedAsset(userId, assetId) {
  const [rows] = await getDb().execute(`SELECT * FROM assets WHERE id = ? AND user_id = ?`, [assetId, userId])
  return rows[0] || null
}

export async function findOwnedSchedule(userId, scheduleId) {
  const [rows] = await getDb().execute(`SELECT * FROM publish_schedules WHERE id = ? AND user_id = ?`, [scheduleId, userId])
  return rows[0] || null
}

export async function findOwnedVoiceProfile(userId, voiceId) {
  const [rows] = await getDb().execute(`SELECT * FROM voice_profiles WHERE id = ? AND user_id = ?`, [voiceId, userId])
  return rows[0] || null
}

export async function findOwnedBrandAccount(userId, accountId) {
  const [rows] = await getDb().execute(
    `SELECT ba.* FROM brand_accounts ba JOIN brands b ON b.id = ba.brand_id WHERE ba.id = ? AND b.user_id = ?`,
    [accountId, userId]
  )
  return rows[0] || null
}

export async function findOwnedStyle(userId, styleId) {
  const [rows] = await getDb().execute(
    `SELECT * FROM video_styles WHERE id = ? AND (is_system = 1 OR user_id = ?)`,
    [styleId, userId]
  )
  return rows[0] || null
}
