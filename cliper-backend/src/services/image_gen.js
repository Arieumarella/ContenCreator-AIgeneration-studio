import axios from 'axios'
import { writeFileSync } from 'fs'
import sharp from 'sharp'

function escapeHtml(str) {
  return str
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;')
}

function wrapText(text, maxChars = 55) {
  const words = text.split(' ')
  const lines = []
  let currentLine = ''

  for (const word of words) {
    if ((currentLine + ' ' + word).trim().length <= maxChars) {
      currentLine = (currentLine + ' ' + word).trim()
    } else {
      lines.push(currentLine)
      currentLine = word
    }
  }
  if (currentLine) {
    lines.push(currentLine)
  }
  return lines
}

async function createLocalPlaceholderImage(prompt, outputPath) {
  const width = 1024
  const height = 1024
  const lines = wrapText(prompt, 55)
  
  const tspans = lines.map((line, idx) => {
    return `<tspan x="350" dy="${idx === 0 ? 0 : 30}">${escapeHtml(line)}</tspan>`
  }).join('\n')

  const svgString = `
    <svg width="${width}" height="${height}" viewBox="0 0 ${width} ${height}" xmlns="http://www.w3.org/2000/svg">
      <defs>
        <linearGradient id="bgGrad" x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stop-color="#0f172a" />
          <stop offset="50%" stop-color="#1e1b4b" />
          <stop offset="100%" stop-color="#311042" />
        </linearGradient>
        
        <radialGradient id="glow" cx="50%" cy="50%" r="50%">
          <stop offset="0%" stop-color="#6366f1" stop-opacity="0.12" />
          <stop offset="100%" stop-color="#6366f1" stop-opacity="0" />
        </radialGradient>

        <pattern id="grid" width="40" height="40" patternUnits="userSpaceOnUse">
          <path d="M 40 0 L 0 0 0 40" fill="none" stroke="rgba(99, 102, 241, 0.03)" stroke-width="1"/>
        </pattern>
      </defs>

      <rect width="100%" height="100%" fill="url(#bgGrad)" />
      <rect width="100%" height="100%" fill="url(#grid)" />
      <circle cx="512" cy="512" r="512" fill="url(#glow)" />

      <!-- Borders & Accents -->
      <rect x="60" y="60" width="904" height="904" fill="none" stroke="rgba(99, 102, 241, 0.08)" stroke-width="1" rx="20" />
      <rect x="50" y="50" width="924" height="924" fill="none" stroke="rgba(236, 72, 153, 0.04)" stroke-width="1" rx="24" />

      <!-- Top Badge -->
      <g transform="translate(422, 120)">
        <rect x="0" y="0" width="180" height="34" rx="17" fill="rgba(99, 102, 241, 0.1)" stroke="rgba(99, 102, 241, 0.2)" stroke-width="1" />
        <text x="90" y="21" font-family="system-ui, -apple-system, sans-serif" font-size="10" font-weight="900" fill="#818cf8" text-anchor="middle" letter-spacing="2">CLIPER STUDIO AI</text>
      </g>

      <!-- Center Typography -->
      <text x="512" y="380" font-family="system-ui, -apple-system, sans-serif" font-size="42" font-weight="900" fill="#f8fafc" text-anchor="middle" letter-spacing="1">VISUALISASI ADEGAN</text>
      <line x1="412" y1="420" x2="612" y2="420" stroke="rgba(99, 102, 241, 0.25)" stroke-width="2" stroke-linecap="round" />

      <!-- Prompt text panel -->
      <g transform="translate(162, 480)">
        <rect x="0" y="0" width="700" height="260" fill="rgba(15, 23, 42, 0.65)" rx="16" stroke="rgba(99, 102, 241, 0.15)" stroke-width="1" />
        
        <!-- Decorative brackets -->
        <path d="M 20 40 L 20 20 L 40 20" fill="none" stroke="#6366f1" stroke-width="2" />
        <path d="M 680 40 L 680 20 L 660 20" fill="none" stroke="#6366f1" stroke-width="2" />
        <path d="M 20 220 L 20 240 L 40 240" fill="none" stroke="#6366f1" stroke-width="2" />
        <path d="M 680 220 L 680 240 L 660 240" fill="none" stroke="#6366f1" stroke-width="2" />

        <text x="350" y="80" font-family="system-ui, -apple-system, sans-serif" font-size="16" font-style="italic" font-weight="500" fill="#94a3b8" text-anchor="middle" line-height="1.6">
          ${tspans}
        </text>
      </g>

      <!-- Bottom Status -->
      <text x="512" y="860" font-family="system-ui, -apple-system, sans-serif" font-size="11" font-weight="700" fill="#64748b" text-anchor="middle" letter-spacing="1">NASKAH DITERJEMAHKAN MENJADI VISUAL</text>
    </svg>
  `

  const isJpg = outputPath.toLowerCase().endsWith('.jpg') || outputPath.toLowerCase().endsWith('.jpeg')
  let sharpInstance = sharp(Buffer.from(svgString))
  if (isJpg) {
    await sharpInstance.jpeg().toFile(outputPath)
  } else {
    await sharpInstance.png().toFile(outputPath)
  }

  console.log(`[ImageGen] Berhasil membuat gambar placeholder lokal premium menggunakan Sharp: ${outputPath}`)
}

function extractKeywords(promptText) {
  if (!promptText) return 'history'
  const clean = promptText.toLowerCase()
    .replace(/[^\w\s]/g, '') // buang tanda baca
    .split(/\s+/) // bagi spasi
    .filter(word => {
      return word.length > 3 && !['with', 'their', 'that', 'from', 'this', 'have', 'beautiful', 'cinematic', 'detailed', 'hyperrealistic', 'realistic', 'highly', 'concept', 'render', 'illustration', 'digital', 'painting', 'golden', 'hour', 'background', 'wallpaper'].includes(word);
    });
  const keywords = clean.slice(0, 3).join(',');
  return keywords || 'history';
}

export async function generateImage(prompt, apiKey, outputPath) {
  const modelsToTry = ['dall-e-3', 'dall-e-2', null]
  const errors = []

  // Hanya coba OpenAI DALL-E jika apiKey diisi
  if (apiKey && apiKey.trim()) {
    for (const model of modelsToTry) {
      try {
        console.log(`[ImageGen] Mencoba generate gambar dengan model: ${model || 'default (omitted)'}`)
        const payload = {
          prompt: prompt,
          n: 1,
          size: '1024x1024'
        }
        if (model) {
          payload.model = model
        }

        const response = await axios.post(
          'https://api.openai.com/v1/images/generations',
          payload,
          {
            headers: {
              'Content-Type': 'application/json',
              'Authorization': `Bearer ${apiKey}`
            },
            timeout: 90000
          }
        )

        if (response.data && response.data.data && response.data.data[0]) {
          const imageUrl = response.data.data[0].url
          console.log(`[ImageGen] Mengunduh gambar dari url: ${imageUrl}`)
          const imageRes = await axios.get(imageUrl, { responseType: 'arraybuffer' })
          writeFileSync(outputPath, Buffer.from(imageRes.data))
          console.log(`[ImageGen] Berhasil generate & unduh gambar ke: ${outputPath}`)
          return // Sukses, keluar dari fungsi
        } else {
          throw new Error('Respons API DALL-E kosong')
        }
      } catch (err) {
        const errorMsg = err.response?.data?.error?.message || err.message
        console.warn(`[ImageGen] Gagal dengan model ${model || 'default'}: ${errorMsg}`)
        errors.push(`${model || 'default'}: ${errorMsg}`)
      }
    }
  } else {
    console.log('[ImageGen] API Key OpenAI kosong, melewati DALL-E.')
  }

  // Fallback 1: Lorem Flickr (Gambar nyata CC dinamis berbasis kata kunci)
  try {
    const keywords = extractKeywords(prompt)
    const fallbackUrl = `https://loremflickr.com/1024/1024/${encodeURIComponent(keywords)}`
    console.log(`[ImageGen] Mencoba Fallback Lorem Flickr dengan kata kunci "${keywords}": ${fallbackUrl}`)
    const imageRes = await axios.get(fallbackUrl, { responseType: 'arraybuffer', timeout: 35000 })
    writeFileSync(outputPath, Buffer.from(imageRes.data))
    console.log(`[ImageGen] Berhasil unduh gambar via Fallback Lorem Flickr ke: ${outputPath}`)
    return
  } catch (flickrErr) {
    console.warn(`[ImageGen] Fallback Lorem Flickr gagal (${flickrErr.message})`)
  }

  // Fallback 2: Picsum Photos (Foto acak berkualitas tinggi)
  try {
    const fallbackUrl = `https://picsum.photos/1024/1024`
    console.log(`[ImageGen] Mencoba Fallback Picsum Photos: ${fallbackUrl}`)
    const imageRes = await axios.get(fallbackUrl, { responseType: 'arraybuffer', timeout: 25000 })
    writeFileSync(outputPath, Buffer.from(imageRes.data))
    console.log(`[ImageGen] Berhasil unduh gambar via Fallback Picsum Photos ke: ${outputPath}`)
    return
  } catch (picsumErr) {
    console.warn(`[ImageGen] Fallback Picsum Photos gagal (${picsumErr.message})`)
  }

  // Fallback 3: Sharp local placeholder (Langkah terakhir penyelamat rendering)
  try {
    console.log(`[ImageGen] Seluruh fallback eksternal gagal. Membuat gambar placeholder lokal menggunakan Sharp...`)
    await createLocalPlaceholderImage(prompt, outputPath)
  } catch (localErr) {
    throw new Error(`Seluruh alur pembuatan gambar gagal. DALL-E: ${errors.join('; ') || 'Omitted'} | Local: ${localErr.message}`)
  }
}
