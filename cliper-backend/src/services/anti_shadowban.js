import { createHash } from 'crypto'
import { createReadStream, existsSync, mkdirSync, unlinkSync } from 'fs'
import { resolve } from 'path'
import { spawn } from 'child_process'
import axios from 'axios'
import { PUBLISH_VARIANTS_DIR } from '../middleware/upload.js'

const HOOK_PREFIXES = [
  'Fakta menarik:',
  'Jangan lewatkan:',
  'Wajib tahu:',
  'Insight singkat:',
  'Rekomendasi spesial:',
  'Sorotan utama:',
  'Update penting:',
  'Simak penjelasan ini:',
]

const CTA_TAILS = [
  'Simpan konten ini supaya mudah dicari lagi nanti.',
  'Bagikan ke teman yang membutuhkan info ini!',
  'Tulis pendapat atau pertanyaanmu di kolom komentar.',
  'Pantau terus update konten terbaru dari kami.',
]

function sanitizeTag(text) {
  const clean = String(text || '')
    .toLowerCase()
    .replace(/[^a-z0-9]/g, '')
  return clean.length >= 3 ? clean.slice(0, 24) : ''
}

function computeFileSha256(filePath) {
  return new Promise((resolveFn, rejectFn) => {
    const hash = createHash('sha256')
    const stream = createReadStream(filePath)
    stream.on('data', (chunk) => hash.update(chunk))
    stream.on('end', () => resolveFn(hash.digest('hex')))
    stream.on('error', rejectFn)
  })
}

function runFFmpeg(args) {
  return new Promise((resolveFn, rejectFn) => {
    const proc = spawn('ffmpeg', args)
    let stderr = ''
    proc.stderr.on('data', (d) => { stderr += d.toString() })
    proc.on('close', (code) => {
      if (code === 0) resolveFn()
      else rejectFn(new Error(`FFmpeg light variant gagal (code ${code}): ${stderr.slice(-400)}`))
    })
    proc.on('error', rejectFn)
  })
}

/**
 * Compute staggered publish timestamps so multi-account uploads never hit platforms simultaneously.
 */
export function computeStaggeredTimestamps({
  startAt = new Date(),
  count = 1,
  staggerMinutes = 120,
  jitterMinutes = 15,
} = {}) {
  const parsed = startAt instanceof Date ? startAt : new Date(startAt)
  const baseMs = Number.isNaN(parsed.getTime()) ? Date.now() : parsed.getTime()
  const safeCount = Math.max(1, Number(count) || 1)
  const stepMin = Math.max(0, Number(staggerMinutes) || 0)
  const maxJitter = Math.max(0, Number(jitterMinutes) || 0)

  const dates = []
  for (let i = 0; i < safeCount; i++) {
    if (i === 0) {
      dates.push(new Date(baseMs))
    } else {
      const jitter = stepMin > 0 && maxJitter > 0 ? ((i * 7 + 3) % (maxJitter + 1)) : 0
      dates.push(new Date(baseMs + (i * stepMin + jitter) * 60 * 1000))
    }
  }
  return dates
}

function buildDeterministicVariation({
  acc,
  idx,
  baseTitle,
  baseCaption,
  baseDescription,
  ctaText,
  productLink,
  brand,
}) {
  const platform = String(acc.platform || 'other').toLowerCase()
  const hook = HOOK_PREFIXES[idx % HOOK_PREFIXES.length]
  const cta = ctaText || brand?.default_cta || CTA_TAILS[idx % CTA_TAILS.length]
  const nicheTag = sanitizeTag(brand?.niche) || sanitizeTag(brand?.name)
  const cleanTitle = (baseTitle || baseCaption || brand?.name || 'Konten Terbaru').trim()
  const coreBody = (baseCaption || baseDescription || cleanTitle).trim()
  const linkLine = productLink ? `\n\nCek selengkapnya di sini: ${productLink}` : ''
  const handleNote = acc.account_handle ? ` (${acc.account_handle})` : ` (${acc.account_name || `#${idx + 1}`})`

  if (platform === 'x' || platform === 'threads') {
    const shortLink = productLink ? ` ${productLink}` : ''
    const suffix = idx > 0 ? ` — ${CTA_TAILS[idx % CTA_TAILS.length].slice(0, 38)}` : ''
    const maxMain = Math.max(80, 250 - hook.length - shortLink.length - suffix.length)
    const snippet = coreBody.slice(0, maxMain).trim()
    return {
      title: cleanTitle.slice(0, 120),
      caption: `${hook} ${snippet}${suffix}${shortLink}`.trim(),
    }
  }

  if (platform === 'youtube') {
    const title = idx === 0 ? cleanTitle.slice(0, 95) : `${hook} ${cleanTitle}`.slice(0, 95)
    const caption = `${coreBody}${linkLine}\n\n${cta}${nicheTag ? ` #${nicheTag}` : ''}${handleNote}`.trim()
    return { title, caption }
  }

  if (platform === 'tiktok') {
    const tagBlock = `#fyp ${nicheTag ? `#${nicheTag}` : '#edukasi'} #kontenkreator`
    return {
      title: cleanTitle.slice(0, 120),
      caption: `${hook} ${coreBody}${productLink ? `\nLink produk: ${productLink}` : ''}\n${cta} ${tagBlock}`.trim(),
    }
  }

  if (platform === 'shopee' || platform === 'tokopedia' || platform === 'tiktok_shop') {
    const promoPrefix = ['Spill rekomendasi terbaik:', 'Cek promo pilihan hari ini:', 'Review singkat wajib lihat:'][idx % 3]
    const shopCta = productLink
      ? `\nKlik keranjang / tautan resmi: ${productLink}`
      : `\n${cta}`
    return {
      title: `${promoPrefix} ${cleanTitle}`.slice(0, 120),
      caption: `${promoPrefix} ${coreBody}${shopCta}\n#${platform} #racunbelanja ${nicheTag ? `#${nicheTag}` : ''}`.trim(),
    }
  }

  if (platform === 'linkedin') {
    return {
      title: cleanTitle.slice(0, 150),
      caption: `${hook} ${cleanTitle}\n\n${coreBody}${linkLine}\n\nBagaimana pandangan Anda?${nicheTag ? ` #${nicheTag}` : ''}`.trim(),
    }
  }

  // Instagram, Facebook, & others
  const tagList = [nicheTag ? `#${nicheTag}` : '#insight', `#konten${idx + 1}`, '#reels', '#carousel'].join(' ')
  return {
    title: cleanTitle.slice(0, 150),
    caption: `${hook} ${coreBody}${linkLine}\n\n${cta}\n\n${tagList}`.trim(),
  }
}

/**
 * Generate unique per-account & platform-adapted titles + captions.
 * Uses DeepSeek when an API key is provided and always enforces offline uniqueness across accounts.
 */
export async function generateAccountVariations({
  baseTitle = '',
  baseCaption = '',
  baseDescription = '',
  ctaText = '',
  productLink = '',
  brand = null,
  accounts = [],
  deepseekKey = '',
} = {}) {
  if (!Array.isArray(accounts) || accounts.length === 0) return []

  const aiMap = new Map()

  if (deepseekKey && String(deepseekKey).trim()) {
    try {
      const accountSpecs = accounts.map((acc, idx) => ({
        index: idx,
        accountId: acc.id,
        platform: acc.platform,
        accountName: acc.account_name || acc.accountName || `Akun ${idx + 1}`,
        accountHandle: acc.account_handle || acc.accountHandle || '',
      }))

      const sysPrompt = `Kamu adalah Ahli Strategi Publikasi Omnichannel & Anti-Shadowban.
Buat variasi judul & caption yang UNIK untuk setiap akun target agar tidak terdeteksi duplikat/spam oleh algoritma sosial media.
Aturan:
- X & Threads maksimal 255 karakter.
- Shopee / Tokopedia fokus persuasif + link produk jika ada.
- YouTube fokus SEO informatif.
- TikTok fokus hook singkat baris pertama + tagar relevan.
- Tidak boleh ada dua akun dengan teks caption yang sama persis.
Kembalikan HANYA JSON array valid: [{"accountId":"...","title":"...","caption":"..."}]`

      const userPrompt = JSON.stringify({
        brandName: brand?.name || 'Cliper Studio',
        brandType: brand?.brand_type || 'content',
        toneOfVoice: brand?.tone_of_voice || 'informatif',
        baseTitle,
        baseCaption,
        baseDescription,
        ctaText: ctaText || brand?.default_cta || '',
        productLink,
        targets: accountSpecs,
      })

      const res = await axios.post(
        'https://api.deepseek.com/chat/completions',
        {
          model: 'deepseek-v4-flash',
          messages: [
            { role: 'system', content: sysPrompt },
            { role: 'user', content: userPrompt },
          ],
          temperature: 0.65,
        },
        {
          headers: {
            Authorization: `Bearer ${deepseekKey.trim()}`,
            'Content-Type': 'application/json',
          },
          timeout: 45000,
        }
      )

      let raw = res.data?.choices?.[0]?.message?.content || ''
      raw = raw.replace(/```json\s*/gi, '').replace(/```\s*/g, '').trim()
      const s = raw.indexOf('[')
      const e = raw.lastIndexOf(']')
      if (s !== -1 && e !== -1) {
        const arr = JSON.parse(raw.slice(s, e + 1))
        if (Array.isArray(arr)) {
          for (const item of arr) {
            if (item?.accountId && item?.caption) {
              aiMap.set(item.accountId, {
                title: String(item.title || baseTitle || '').trim(),
                caption: String(item.caption).trim(),
              })
            }
          }
        }
      }
    } catch {
      // Smoothly fall back to deterministic anti-shadowban engine
    }
  }

  const usedCaptions = new Set()

  return accounts.map((rawAcc, idx) => {
    const acc = {
      id: rawAcc.id,
      platform: rawAcc.platform,
      account_name: rawAcc.account_name || rawAcc.accountName || `Akun ${idx + 1}`,
      account_handle: rawAcc.account_handle || rawAcc.accountHandle || '',
    }

    const aiPicked = aiMap.get(acc.id)
    const fallback = buildDeterministicVariation({
      acc,
      idx,
      baseTitle,
      baseCaption,
      baseDescription,
      ctaText,
      productLink,
      brand,
    })

    const title = (aiPicked?.title || fallback.title || 'Konten Studio').slice(0, 240)
    let caption = aiPicked?.caption || fallback.caption

    // Guarantee strict caption uniqueness across all accounts in the batch
    if (usedCaptions.has(caption)) {
      const marker = acc.account_handle || acc.account_name || `Part ${idx + 1}`
      if (acc.platform === 'x' || acc.platform === 'threads') {
        caption = `${caption.slice(0, Math.max(40, 245 - marker.length))} (${marker})`
      } else {
        caption = `${caption}\n— ${marker}`
      }
    }
    usedCaptions.add(caption)

    return {
      accountId: acc.id,
      platform: acc.platform,
      accountName: acc.account_name,
      accountHandle: acc.account_handle,
      title,
      caption,
    }
  })
}

/**
 * Apply subtle pixel modulation + unique container metadata via FFmpeg
 * so the output MP4 produces a unique SHA-256 hash per account upload.
 */
export async function createLightVideoVariant(sourceVideoPath, outputPath) {
  if (!sourceVideoPath || !existsSync(sourceVideoPath)) {
    throw new Error('Berkas video sumber tidak ditemukan untuk membuat variasi hash')
  }
  if (!existsSync(PUBLISH_VARIANTS_DIR)) {
    mkdirSync(PUBLISH_VARIANTS_DIR, { recursive: true })
  }

  const originalSha256 = await computeFileSha256(sourceVideoPath)
  const uniqueTag = `cliper-var-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`

  await runFFmpeg([
    '-y',
    '-i', sourceVideoPath,
    '-vf', 'eq=brightness=0.008:contrast=1.008',
    '-c:v', 'libx264',
    '-preset', 'ultrafast',
    '-crf', '19',
    '-pix_fmt', 'yuv420p',
    '-c:a', 'copy',
    '-metadata', `comment=${uniqueTag}`,
    outputPath,
  ])

  const variantSha256 = await computeFileSha256(outputPath)
  return { variantPath: outputPath, originalSha256, variantSha256 }
}

/**
 * Safely delete a generated publish variant file inside PUBLISH_VARIANTS_DIR.
 */
export function cleanupVariantFile(variantPath) {
  if (!variantPath) return
  try {
    const resolved = resolve(variantPath)
    if (resolved.startsWith(PUBLISH_VARIANTS_DIR) && existsSync(resolved)) {
      unlinkSync(resolved)
    }
  } catch {}
}
