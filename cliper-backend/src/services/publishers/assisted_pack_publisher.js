import { existsSync, readFileSync } from 'fs'
import { basename } from 'path'

const PLATFORM_LABELS = {
  shopee: 'Shopee Video',
  tokopedia: 'Tokopedia Play',
  tiktok_shop: 'TikTok Shop',
  instagram: 'Instagram',
  facebook: 'Facebook',
  x: 'X (Twitter)',
  threads: 'Threads',
  linkedin: 'LinkedIn',
  youtube: 'YouTube',
  tiktok: 'TikTok',
}

function getPlatformChecklist(platform, hasProductLink) {
  const p = String(platform || '').toLowerCase()
  if (p === 'shopee') {
    return [
      'Unduh video (atau terima lewat Telegram Handoff) ke galeri HP.',
      'Buka aplikasi Shopee -> tab Live & Video -> (+) Posting Video.',
      'Salin & tempel caption promosi unik yang sudah disiapkan.',
      hasProductLink ? 'Tambahkan Keranjang Oranye / tautan produk affiliate lalu Publikasikan.' : 'Tambahkan tag produk toko Anda lalu Publikasikan.',
    ]
  }
  if (p === 'tokopedia') {
    return [
      'Unduh media siap upload ke HP.',
      'Buka Tokopedia Seller / Tokopedia Play -> Buat Video Singkat.',
      'Tempel judul & deskripsi unik beserta tautan produk etalase.',
    ]
  }
  if (p === 'tiktok_shop') {
    return [
      'Unggah video (atau pilih video hasil Auto-Post TikTok).',
      'Ketuk "Add Link" -> pilih Produk Etalase / Affiliate TikTok Shop.',
      'Tempel caption & hashtag unik agar aman dari duplikat.',
    ]
  }
  return [
    'Unduh file video atau seluruh slide gambar carousel ke perangkat.',
    'Salin judul & caption unik dengan 1 klik.',
    'Buka aplikasi target dan tempel saat membuat postingan baru.',
  ]
}

/**
 * Build a safe mobile-ready Assisted Publish Pack for marketplace / manual channels.
 */
export function buildAssistedPack({
  schedule,
  clip = null,
  post = null,
  brand = null,
  account = null,
  publicBaseUrl = '',
} = {}) {
  const prefix = publicBaseUrl && /^https?:\/\//i.test(publicBaseUrl)
    ? publicBaseUrl.trim().replace(/\/+$/, '')
    : ''

  const downloadUrls = []
  if (schedule.content_type === 'clip' && clip) {
    if (schedule.variant_media_path && existsSync(schedule.variant_media_path)) {
      downloadUrls.push(`${prefix}/api/schedules/${schedule.id}/variant-media`)
    } else {
      downloadUrls.push(`${prefix}/api/jobs/${clip.job_id}/download/${clip.clip_index}`)
    }
  } else if (schedule.content_type === 'post' && post) {
    const count = Math.max(1, Number(post.slide_count) || 1)
    for (let i = 0; i < count; i++) {
      downloadUrls.push(`${prefix}/api/posts/${post.id}/slides/${i}`)
    }
  }

  return {
    scheduleId: schedule.id,
    platform: schedule.platform,
    platformLabel: PLATFORM_LABELS[schedule.platform] || schedule.platform,
    accountName: account?.account_name || '',
    accountHandle: account?.account_handle || '',
    brandName: brand?.name || '',
    contentType: schedule.content_type,
    title: schedule.title || '',
    caption: schedule.caption || '',
    productLink: schedule.product_link || '',
    hasHashVariant: Boolean(schedule.variant_media_path && existsSync(schedule.variant_media_path)),
    downloadUrls,
    checklist: getPlatformChecklist(schedule.platform, Boolean(schedule.product_link)),
  }
}

/**
 * Send Assisted Publish Pack video/images + copyable caption via Telegram Bot API.
 */
export async function sendAssistedPackToTelegram({
  pack,
  localVideoPath = null,
  localImagePaths = [],
  botToken,
  chatId,
} = {}) {
  if (!botToken || !String(botToken).trim()) {
    throw new Error('Telegram Bot Token belum dikonfigurasi')
  }
  if (!chatId || !String(chatId).trim()) {
    throw new Error('Telegram Chat ID tujuan belum diisi')
  }

  const token = String(botToken).trim()
  const targetChat = String(chatId).trim()
  const fullText = [
    `📦 *PAKET PUBLISH HP — ${pack.platformLabel.toUpperCase()}*`,
    pack.accountName ? `Akun: ${pack.accountName}${pack.accountHandle ? ` (${pack.accountHandle})` : ''}` : '',
    pack.title ? `\n*Judul:* ${pack.title}` : '',
    pack.caption ? `\n*Caption Siap Tempel:*\n${pack.caption}` : '',
    pack.productLink ? `\n🔗 *Link Produk / Affiliate:*\n${pack.productLink}` : '',
  ].filter(Boolean).join('\n')

  const shortCaption = fullText.slice(0, 1020)
  const overflowText = fullText.length > 1020 ? fullText : null

  if (localVideoPath && existsSync(localVideoPath)) {
    const buf = readFileSync(localVideoPath)
    const form = new FormData()
    form.append('chat_id', targetChat)
    form.append('caption', shortCaption)
    form.append('video', new Blob([buf], { type: 'video/mp4' }), basename(localVideoPath))

    const res = await fetch(`https://api.telegram.org/bot${token}/sendVideo`, {
      method: 'POST',
      body: form,
      signal: AbortSignal.timeout(120000),
    })
    const data = await res.json()
    if (!res.ok || !data.ok) {
      throw new Error(data.description || `Telegram sendVideo gagal (HTTP ${res.status})`)
    }
  } else if (Array.isArray(localImagePaths) && localImagePaths.length > 0 && existsSync(localImagePaths[0])) {
    for (let i = 0; i < localImagePaths.length; i++) {
      const imgPath = localImagePaths[i]
      if (!existsSync(imgPath)) continue
      const buf = readFileSync(imgPath)
      const form = new FormData()
      form.append('chat_id', targetChat)
      if (i === 0) form.append('caption', shortCaption)
      form.append('photo', new Blob([buf], { type: 'image/jpeg' }), basename(imgPath))

      const res = await fetch(`https://api.telegram.org/bot${token}/sendPhoto`, {
        method: 'POST',
        body: form,
        signal: AbortSignal.timeout(60000),
      })
      const data = await res.json()
      if (!res.ok || !data.ok) {
        throw new Error(data.description || `Telegram sendPhoto gagal (HTTP ${res.status})`)
      }
    }
  } else {
    const res = await fetch(`https://api.telegram.org/bot${token}/sendMessage`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ chat_id: targetChat, text: fullText }),
      signal: AbortSignal.timeout(15000),
    })
    const data = await res.json()
    if (!res.ok || !data.ok) {
      throw new Error(data.description || `Telegram sendMessage gagal (HTTP ${res.status})`)
    }
  }

  if (overflowText) {
    await fetch(`https://api.telegram.org/bot${token}/sendMessage`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ chat_id: targetChat, text: overflowText }),
      signal: AbortSignal.timeout(15000),
    }).catch(() => {})
  }

  return { sent: true, chatId: targetChat }
}

export async function testTelegramConnection({ botToken, chatId } = {}) {
  if (!botToken || !String(botToken).trim()) {
    return { valid: false, message: 'Telegram Bot Token wajib diisi' }
  }
  const token = String(botToken).trim()
  try {
    const meRes = await fetch(`https://api.telegram.org/bot${token}/getMe`, { signal: AbortSignal.timeout(10000) })
    const meData = await meRes.json()
    if (!meRes.ok || !meData.ok) {
      return { valid: false, message: meData.description || 'Token Bot Telegram tidak valid' }
    }
    const botUser = meData.result?.username ? `@${meData.result.username}` : 'Bot Aktif'
    if (chatId && String(chatId).trim()) {
      const chatRes = await fetch(
        `https://api.telegram.org/bot${token}/getChat?chat_id=${encodeURIComponent(String(chatId).trim())}`,
        { signal: AbortSignal.timeout(10000) }
      )
      const chatData = await chatRes.json()
      if (!chatRes.ok || !chatData.ok) {
        return { valid: false, message: `${botUser} valid, tetapi Chat ID tidak terjangkau: ${chatData.description}` }
      }
    }
    return { valid: true, message: `Telegram Bot terhubung (${botUser})` }
  } catch (err) {
    return { valid: false, message: `Gagal menghubungi Telegram API: ${err.message}` }
  }
}
