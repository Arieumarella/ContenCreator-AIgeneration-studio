import { join, dirname, relative } from 'path'
import { fileURLToPath } from 'url'
import { existsSync, writeFileSync, unlinkSync, mkdirSync } from 'fs'
import { spawn, exec } from 'child_process'
import axios from 'axios'
import { getDb } from '../db/index.js'
import { generateSpeech } from './tts.js'
import { generateImage } from './image_gen.js'
import { transcribeAudio, getAudioDuration } from './transcription.js'
import { generateSubtitle, selectRandomBacksound } from './renderer.js'

const __dirname = dirname(fileURLToPath(import.meta.url))
const UPLOAD_DIR = join(__dirname, '..', '..', 'uploads')
const RAW_DIR = join(UPLOAD_DIR, 'raw_videos')
const CLIPS_DIR = join(UPLOAD_DIR, 'clips')
const THUMBS_DIR = join(UPLOAD_DIR, 'thumbnails')
const SUBS_DIR = join(UPLOAD_DIR, 'subtitles')

// Ensure directories exist
for (const dir of [RAW_DIR, CLIPS_DIR, THUMBS_DIR, SUBS_DIR]) {
  if (!existsSync(dir)) {
    mkdirSync(dir, { recursive: true })
  }
}

function esc(p) {
  return p.replace(/\\/g, '/')
}

async function updateJobStatus(jobId, status, errorMsg = null) {
  const db = getDb()
  if (errorMsg) {
    await db.execute(
      `UPDATE jobs SET status = ?, error_message = ?, updated_at = NOW() WHERE id = ?`,
      [status, errorMsg, jobId]
    )
  } else {
    await db.execute(
      `UPDATE jobs SET status = ?, updated_at = NOW() WHERE id = ?`,
      [status, jobId]
    )
  }
}

async function finalizeEssayJob(jobId, headline, videoPath, thumbPath, subPath, duration) {
  const db = getDb()
  // Add to clips table for index 0
  await db.execute(
    `INSERT INTO clips (job_id, clip_index, start_time, end_time, headline, score, reason, video_path, thumbnail_path, subtitle_path, youtube_title, youtube_description, tiktok_caption, recommended_cover_time, cta_text)
     VALUES (?, 0, '00:00', ?, ?, 10.0, 'Video Esai AI', ?, ?, ?, ?, ?, ?, '0.0', ?)`,
    [
      jobId, 
      formatDurationString(duration), 
      headline, 
      videoPath, 
      thumbPath, 
      subPath, 
      `Pembahasan mendalam tentang ${headline}. Tonton video esai lengkap ini untuk memahami detail sejarah dan sains di baliknya secara tuntas!`,
      `Video esai dokumenter edukatif yang membahas secara komprehensif tentang ${headline}. Disusun secara otomatis menggunakan kecerdasan buatan.`,
      `Tonton video esai dokumenter lengkap tentang ${headline} di sini. Bagikan pendapat Anda di kolom komentar!`,
      `Bagaimana pendapat kalian mengenai pembahasan ini? Sampaikan cerita atau opini Anda di kolom komentar 👇`
    ]
  )
  await updateJobStatus(jobId, 'complete')
}

function formatDurationString(sec) {
  const m = Math.floor(sec / 60)
  const s = Math.floor(sec % 60)
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`
}

function runFFmpeg(args) {
  return new Promise((resolve, reject) => {
    const proc = spawn('ffmpeg', args)
    let stderr = ''
    proc.stderr.on('data', (d) => { stderr += d.toString() })
    proc.on('close', (code) => {
      if (code === 0) resolve()
      else reject(new Error(`FFmpeg failed (code ${code}): ${stderr.slice(-300)}`))
    })
    proc.on('error', reject)
  })
}

export async function processEssayJob(jobId, prompt, options, keys) {
  const tempFiles = []
  
  try {
    const { 
      aspectRatio = '9:16', 
      subtitleStyle = 'tiktok-yellow', 
      ttsEngine = 'edge', 
      ttsGender = 'male',
      voiceProfileId = null,
    } = options

    const { openaiKey, deepseekKey, googleTtsKey } = keys

    let width = 720
    let height = 1280
    if (aspectRatio === '16:9') {
      width = 1280
      height = 720
    } else if (aspectRatio === '1:1') {
      width = 720
      height = 720
    }

    // ==========================================
    // STEP 1: Generate Script via DeepSeek
    // ==========================================
    await updateJobStatus(jobId, 'generating_script')
    console.log(`[EssayPipeline] Memulai penulisan skrip esai untuk: "${prompt}"`)

    const systemPrompt = `Kamu adalah seorang Scriptwriter profesional untuk video esai edukatif dan dokumenter kasual berdurasi panjang.
Tugasmu adalah menulis naskah/skrip video mendalam berdasarkan topik dari pengguna, serta mendeskripsikan adegan visual yang cocok untuk masing-masing paragraf skrip tersebut.

PENTING - ATURAN DURASI DAN STRUKTUR SEGMEN:
- Skrip ini harus dirancang untuk menghasilkan video berdurasi panjang (long-form) dengan total durasi MINIMAL 10 menit (minimal 600 detik).
- Skrip wajib dibagi menjadi tepat 12 sampai 15 segmen (paragraf) berurutan secara logis/kronologis.
- Struktur Segmen Wajib:
  * SEGMEN 1 (Segmen Pertama) HARUS berupa "Intro/Pengantar Pembuka" yang detail. Jelaskan topik/cerita apa yang akan kita bahas, poin-poin outline apa saja yang akan dikupas di sepanjang video ini, dan mengapa topik ini menarik atau penting untuk dipelajari. Buat pembuka yang memikat penonton agar memahami isi keseluruhan video sebelum masuk ke alur cerita utama.
  * SEGMEN 2 hingga SEGMEN TERAKHIR adalah pembahasan inti cerita secara detail, kronologis, mendalam, dan terstruktur hingga kesimpulan/penutup.
- Untuk setiap segmen (termasuk Intro), berikan:
  1. "text": Narasi suara yang panjang, detail, dan komprehensif, terdiri dari minimal 8-10 kalimat panjang (sekitar 130-160 kata) untuk dibacakan oleh narator selama kurang lebih 60-70 detik per segmen. Gaya tulisan harus sangat informatif, detail, formal namun kasual, mengalir lancar, dan ber-retensi tinggi. Hindari rangkuman singkat atau penjelasan yang terburu-buru.
  2. "image_prompt": Sebuah prompt deskripsi gambar bahasa Inggris yang sangat detail untuk model AI generator gambar agar dapat melukiskan visual yang merepresentasikan isi narasi segmen tersebut secara akurat. Jangan ada teks/tulisan di dalam gambar.

Format keluaran WAJIB berupa JSON murni dengan skema seperti ini:
{
  "title": "Judul Menarik Video Esai",
  "segments": [
    {
      "text": "Kalimat narasi segmen 1...",
      "image_prompt": "Detailed english description of visual representation for segment 1..."
    },
    ...
  ]
}

PENTING UNTUK MENGHINDARI KESALAHAN PARSING JSON:
- Jangan gunakan tanda kutip ganda (") di dalam nilai string. Jika memerlukan tanda kutip, gunakan tanda kutip tunggal (') saja. Contoh: 'Majapahit' bukan "Majapahit".
- Jangan gunakan karakter baris baru (newline/enter) di dalam nilai string. Tuliskan teks narasi dan prompt gambar secara mendatar/satu baris utuh.
- Pastikan tidak ada koma menggantung (trailing comma) di elemen terakhir array atau objek.
Pastikan hanya mengembalikan JSON yang valid tanpa tanda markdown backticks atau penjelasan tambahan di luar blok JSON.`

    let script = null
    let attempts = 0
    let userPromptMessage = `Tulis naskah esai menarik tentang: "${prompt}"`

    while (attempts < 3) {
      attempts++
      console.log(`[EssayPipeline] Melakukan pemanggilan DeepSeek (Percobaan ${attempts}/3)...`)
      
      const res = await axios.post(
        'https://api.deepseek.com/chat/completions',
        {
          model: 'deepseek-v4-flash',
          messages: [
            { role: 'system', content: systemPrompt },
            { role: 'user', content: userPromptMessage }
          ],
          temperature: 0.5
        },
        {
          headers: {
            Authorization: `Bearer ${deepseekKey}`,
            'Content-Type': 'application/json'
          },
          timeout: 180000
        }
      )

      let content = res.data.choices?.[0]?.message?.content
      if (!content) throw new Error('Respon skrip dari DeepSeek kosong')
      content = content.replace(/```json\s*/gi, '').replace(/```\s*/g, '').trim()
      const jsonStart = content.indexOf('{')
      const jsonEnd = content.lastIndexOf('}')
      if (jsonStart === -1 || jsonEnd === -1) throw new Error('Tidak ditemukan blok JSON dalam naskah')
      let jsonStr = content.substring(jsonStart, jsonEnd + 1)
      
      // Bersihkan trailing commas dan carriage returns jika ada
      jsonStr = jsonStr.replace(/,\s*([}\]])/g, '$1')
      
      try {
        script = JSON.parse(jsonStr)
      } catch (parseErr) {
        if (attempts >= 3) {
          throw new Error('Gagal memproses format JSON naskah setelah 3 kali percobaan: ' + parseErr.message)
        }
        console.warn(`[EssayPipeline] Gagal parse JSON pada percobaan ${attempts}: ${parseErr.message}. Mengulang...`)
        continue
      }

      if (!script.segments || !Array.isArray(script.segments) || script.segments.length === 0) {
        if (attempts >= 3) {
          throw new Error('Naskah tidak memiliki segmen yang valid setelah 3 kali percobaan')
        }
        continue
      }

      // Hitung total kata di seluruh segmen
      let totalWords = 0
      for (const seg of script.segments) {
        totalWords += (seg.text || '').trim().split(/\s+/).filter(Boolean).length
      }

      console.log(`[EssayPipeline] Percobaan ${attempts}: Menghasilkan ${script.segments.length} segmen dengan total ${totalWords} kata.`)

      if (totalWords >= 1600) {
        console.log(`[EssayPipeline] Sukses! Total kata (${totalWords}) memenuhi syarat minimum 1600 kata.`)
        break
      } else {
        if (attempts >= 3) {
          console.warn(`[EssayPipeline] Percobaan terakhir selesai. Melanjutkan dengan total ${totalWords} kata meskipun di bawah 1600 kata agar tidak macet.`);
          break
        }
        console.warn(`[EssayPipeline] Total kata (${totalWords}) di bawah batas minimum 1600 kata. Meminta DeepSeek memperluas naskah...`)
        userPromptMessage = `Naskah sebelumnya yang kamu buat tentang "${prompt}" terlalu pendek (hanya ${totalWords} kata). Untuk menghasilkan video 10 menit, total naskah narasi WAJIB minimal 1600 kata secara keseluruhan. 
Tolong tulis ulang skrip tersebut dengan naskah narasi yang jauh lebih detail, panjang, dan mendalam pada masing-masing segmen (minimal 140-170 kata per segmen, dengan total 12-15 segmen). Berikan penjelasan detail peristiwa sejarah, nama tokoh, tanggal, tempat, sebab-akibat, dan analisis mendalam. Ingat untuk tetap mengembalikan format JSON yang valid.`
      }
    }

    const title = script.title || prompt
    console.log(`[EssayPipeline] Skrip berhasil dibuat: "${title}". Jumlah segmen: ${script.segments.length}`)

    // Simpan file skrip naskah JSON asli ke disk untuk audit debug
    const scriptDebugPath = join(SUBS_DIR, `script-${jobId}.json`)
    writeFileSync(scriptDebugPath, JSON.stringify(script, null, 2), 'utf-8')
    console.log(`[EssayPipeline] File skrip naskah audit berhasil disimpan di: ${scriptDebugPath}`)

    // ==========================================
    // STEP 2: Generate Audio TTS & Images (DALL-E)
    // ==========================================
    await updateJobStatus(jobId, 'generating_images')

    const segmentVideos = []

    for (let i = 0; i < script.segments.length; i++) {
      const seg = script.segments[i]
      console.log(`[EssayPipeline] Memproses segmen ${i + 1}/${script.segments.length}`)

      const segTtsPath = join(RAW_DIR, `essay-${jobId}-${i}.mp3`)
      const segImgPath = join(RAW_DIR, `essay-${jobId}-${i}.jpg`)
      const segVidPath = join(RAW_DIR, `essay-${jobId}-${i}.mp4`)

      tempFiles.push(segTtsPath, segImgPath, segVidPath)

      // 2.1. Voice Over Neural TTS
      console.log(`[EssayPipeline] Generate TTS untuk segmen ${i + 1}`)
      await generateSpeech(seg.text, ttsEngine, ttsGender, { openaiKey, googleTtsKey, voiceProfileId }, segTtsPath)

      // 2.2. Image Generation (OpenAI DALL-E)
      console.log(`[EssayPipeline] Generate Gambar untuk segmen ${i + 1} dengan prompt: "${seg.image_prompt}"`)
      await generateImage(seg.image_prompt, openaiKey, segImgPath)

      // 2.3. Dapatkan durasi TTS audio
      const duration = await getAudioDuration(segTtsPath)
      
      // 2.4. Render segment video
      console.log(`[EssayPipeline] Menggabungkan Gambar & Audio menjadi video segmen ${i + 1} (Durasi: ${duration.toFixed(2)}s)`)
      await renderSegmentVideo(segImgPath, segTtsPath, duration, segVidPath, width, height)

      segmentVideos.push(segVidPath)
    }

    // ==========================================
    // STEP 3: Concat Segments (FFmpeg Concat Demuxer)
    // ==========================================
    await updateJobStatus(jobId, 'rendering')
    console.log(`[EssayPipeline] Menyatukan seluruh video segmen...`)

    const listTxtPath = join(RAW_DIR, `list-${jobId}.txt`)
    tempFiles.push(listTxtPath)

    const listContent = segmentVideos.map(v => `file '${esc(v)}'`).join('\n')
    writeFileSync(listTxtPath, listContent, 'utf-8')

    const rawEssayVideoPath = join(RAW_DIR, `essay-raw-${jobId}.mp4`)
    tempFiles.push(rawEssayVideoPath)

    await runFFmpeg([
      '-y',
      '-f', 'concat',
      '-safe', '0',
      '-i', listTxtPath,
      '-c', 'copy',
      rawEssayVideoPath
    ])

    // ==========================================
    // STEP 4: Subtitle Transcription (Whisper) & Burn Subtitles
    // ==========================================
    console.log(`[EssayPipeline] Mengekstrak audio gabungan untuk transkripsi Whisper...`)
    const rawEssayAudioPath = join(RAW_DIR, `essay-raw-${jobId}.mp3`)
    tempFiles.push(rawEssayAudioPath)

    await runFFmpeg([
      '-y',
      '-i', rawEssayVideoPath,
      '-vn',
      '-acodec', 'libmp3lame',
      '-ar', '16000',
      '-ac', '1',
      '-b:a', '24k',
      rawEssayAudioPath
    ])

    console.log(`[EssayPipeline] Mengirim audio ke OpenAI Whisper untuk transkripsi word-level...`)
    const transcript = await transcribeAudio(rawEssayAudioPath, openaiKey, 'openai')
    const totalDuration = await getAudioDuration(rawEssayAudioPath)

    const subPath = join(SUBS_DIR, `sub-essay-${jobId}.ass`)
    const finalVideoPath = join(CLIPS_DIR, `essay-final-${jobId}.mp4`)
    const finalThumbPath = join(THUMBS_DIR, `essay-thumb-${jobId}.jpg`)

    console.log(`[EssayPipeline] Menulis trek subtitle ASS...`)
    generateSubtitle(transcript.words, subPath, width, height, subtitleStyle, title, totalDuration, `Bagikan pendapatmu tentang ${title}!`)

    // Extract first frame as thumbnail cover
    console.log(`[EssayPipeline] Menangkap frame pertama sebagai cover thumbnail...`)
    await runFFmpeg([
      '-y',
      '-ss', '0.1',
      '-i', rawEssayVideoPath,
      '-vframes', '1',
      '-q:v', '2',
      finalThumbPath
    ])

    // Burn subtitles and apply backsound music if exists
    console.log(`[EssayPipeline] Melakukan render akhir pembakaran subtitle & mixing musik...`)
    const backsoundPath = selectRandomBacksound()
    
    const ffmpegArgs = [
      '-y',
      '-i', rawEssayVideoPath
    ]

    const relativeSubPath = relative(process.cwd(), subPath).replace(/\\/g, '/')
    let filterComplex = `[0:v]subtitles='${relativeSubPath}'[v]`
    if (backsoundPath) {
      ffmpegArgs.push('-i', backsoundPath)
      // Mix voice over (0) and background music (1) with sidechain/ducking or simple amix
      filterComplex = `[0:v]subtitles='${relativeSubPath}'[v];[1:a]volume=0.08[bg_music];[0:a][bg_music]amix=inputs=2:duration=first[a]`
    }

    ffmpegArgs.push('-filter_complex', filterComplex)
    ffmpegArgs.push('-map', '[v]')
    ffmpegArgs.push('-map', backsoundPath ? '[a]' : '0:a')
    
    // Copy/encode
    ffmpegArgs.push(
      '-c:v', 'libx264',
      '-preset', 'ultrafast',
      '-crf', '18',
      '-c:a', 'aac',
      '-ac', '2',
      '-ar', '44100',
      finalVideoPath
    )

    await runFFmpeg(ffmpegArgs)

    // Finalize
    console.log(`[EssayPipeline] Video Esai selesai diproduksi!`)
    await finalizeEssayJob(jobId, title, finalVideoPath, finalThumbPath, subPath, totalDuration)

  } catch (err) {
    console.error(`[EssayPipeline] Gagal memproses job ${jobId}:`, err)
    await updateJobStatus(jobId, 'failed', err.message)
  } finally {
    // Cleanup temporary segment files
    for (const file of tempFiles) {
      if (existsSync(file)) {
        try { unlinkSync(file) } catch {}
      }
    }
  }
}

function renderSegmentVideo(imagePath, audioPath, duration, outputPath, width, height) {
  return new Promise((resolve, reject) => {
    // Generate static video from image and audio
    // We scale & pad image to maintain aspect ratio and prevent distortion
    const proc = spawn('ffmpeg', [
      '-y',
      '-loop', '1',
      '-i', imagePath,
      '-i', audioPath,
      '-c:v', 'libx264',
      '-preset', 'ultrafast',
      '-tune', 'stillimage',
      '-t', String(duration),
      '-pix_fmt', 'yuv420p',
      '-r', '24',
      '-vf', `scale=${width}:${height}:force_original_aspect_ratio=decrease,pad=${width}:${height}:(ow-iw)/2:(oh-ih)/2`,
      '-c:a', 'aac',
      '-b:a', '128k',
      '-ar', '44100',
      '-ac', '2',
      '-shortest',
      outputPath
    ])

    let stderr = ''
    proc.stderr.on('data', (d) => { stderr += d.toString() })
    proc.on('close', (code) => {
      if (code === 0) resolve()
      else reject(new Error(`FFmpeg segment render failed (code ${code}): ${stderr.slice(-200)}`))
    })
    proc.on('error', reject)
  })
}
