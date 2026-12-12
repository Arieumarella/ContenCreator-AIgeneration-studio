# PRODUCT REQUIREMENT DOCUMENT (PRD)
## SISTEM AUTO-CLIPPING & AUTO-EDITING VIDEO AI (CPU OPTIMIZED - V3)

---

### 1. RINGKASAN EKSEKUTIF & LATAR BELAKANG
Sistem Auto-Clipping & Auto-Editing Video AI adalah sebuah platform otomatisasi berbasis web yang dirancang untuk mengubah video berdurasi panjang (*long-form*) menjadi potongan video pendek (*short-form*) dengan pilihan format orientasi layar, jumlah klip dinamis, penciptaan subtitle karaoke otomatis, serta integrasi modul distribusi konten terpadu.

Sistem dikonfigurasi untuk berjalan optimal di arsitektur CPU (*software encoding*) dengan dukungan penuh terhadap otomatisasi penyiaran (*auto-upload*) langsung ke platform YouTube Shorts dan TikTok melalui integrasi token autentikasi OAuth2 aman berbasis pengguna.

---

### 2. TUJUAN & RUANG LINGKUP SISTEM
* **Optimasi Kecepatan CPU:** Meminimalkan beban render dengan pemotongan instan di awal sebelum menerapkan manipulasi efek visual berat.
* **Kalibrasi Waktu & Visual Presisi:** Mengompensasi pergeseran penanda waktu (*timestamp drifting*) serta menyelaraskan awal klip dengan perpindahan kamera (*scene-cut detection*).
* **Distribusi One-Click Publishing:** Mengeliminasi proses unduh-unggah manual dengan menyediakan fitur pengunggahan otomatis langsung ke akun YouTube Shorts dan TikTok milik pengguna.

---

### 3. KONFIGURASI API KEY & AUTENTIKASI OAUTH2
Sistem menggunakan kombinasi token API internal server dan token hak akses dari pengguna (*User-Granted Tokens*).

#### 3.1. Kredensial API Pihak Ketiga (Core Server)
* **OpenAI / Groq API Key:** Digunakan untuk mengekstrak data penanda waktu. Pengguna dapat memilih mesin transkripsi antara OpenAI (model `whisper-1`) atau Groq (model `whisper-large-v3`). Sistem mendukung pemotongan audio panjang secara otomatis (*audio chunking*) per 10 menit untuk menghindari kegagalan timeout jaringan. API key dilewatkan via header `x-openai-api-key` atau `x-groq-api-key`.
* **DeepSeek API Key:** Dikonfigurasi menggunakan model `deepseek-v4-pro` or `deepseek-v4-flash` untuk ekstraksi naskah viral, skor kelayakan, dan penyusunan metadata teks copywriting pemasaran.

#### 3.2. Integrasi OAuth2 Protokol Publikasi (User Accounts)
* **Google OAuth 2.0 Client Credentials:** Disematkan pada server backend untuk menangani proses login *Grant Access* akun Google milik pengguna. Menghasilkan `access_token` jangka pendek dan `refresh_token` jangka panjang dengan ruang lingkup scope: `https://www.googleapis.com/auth/youtube.upload`.
* **TikTok Commercial API Credentials:** Menggunakan registrasi aplikasi TikTok Developer Portal untuk memicu jabat tangan login OAuth pengguna. Mengamankan token akses dengan scope: `video.upload` dan `video.publish`.
* **Penyimpanan Token:** Kredensial `refresh_token` disimpan secara terenkripsi menggunakan algoritma `AES-256-GBC` pada tabel database internal server.

---

### 4. ALUR KERJA SISTEM (FLOWCHART LENGKAP)

========================================================================================================
                                DIAGRAM PIPELINE EDITING OPTIMAL & AUTO-UPLOAD
========================================================================================================

    [ JALUR A: Link YouTube ]               [ JALUR B: Upload Video Lokal ]
               │                                           │
               ▼                                           ▼
      ( Eksekusi yt-dlp )                         ( Eksekusi Multer Storage )
               │                                           │
               └───────────────────►  ▲  ◄─────────────────┘
                                     │
                           [ File Master Video ] ───► ( Loudness Normalization )
                                     │
                                     ▼
                          ( OpenAI Whisper ) ───► Word-Level Timestamp
                                     │
                                     ▼
                     ( API DeepSeek: deepseek-reasoning )
                        ➔ Formula Naskah Viral & Metadata Copywriting AI
                                     │
                                     ▼
                     ( PySceneDetect CLI: Scene Detection )
                        ➔ Penyelarasan Waktu Mulai Berdasarkan Adegan Cut
                                     │
                                     ▼
             ( TAHAP 1: FFmpeg Fast Slicing via Opsi "-c copy" )
             ➔ Memotong Video Master Menjadi Klip-Klip Kecil Temp (Instan)
                                     │
                                     ▼
                    ( TAHAP 2: Loop Setiap Kepingan Klip Kecil )
                                     │
         ┌───────────────────────────┴───────────────────────────┐
         ▼                                                       ▼
  ( Pemrosesan Video & Audio )                           ( Pemrosesan Cover )
  - Ambil 1 Frame Snapshot (.jpg)                         - Gunakan Gambar Snapshot 
  - Blur Gambar Snapshot via Sharp                        - Sharp: Overlayer Judul 
  - FFmpeg: Tempel Video di Atas Blur Background            Premium & Glassmorphism
  - FFmpeg: Burn-In Subtitle .ass Per Kata                - Ekspor File Cover (.jpg)
  - FFmpeg: Fade-In/Out Visual & Audio (0.5s)
  - Spesifikasi Output: 720x1280, -preset ultrafast              
         │                                                       │
         └───────────────────────────┬───────────────────────────┘
                                     │
                                     ▼
                        [ Dashboard Utama / React ]
                        ➔ Tinjau Hasil & Pilih Jalur Distribusi
                                     │
         ┌───────────────────────────┴───────────────────────────┐
         ▼                                                       ▼
  [ JALUR PUBLIKASI 1: YouTube Shorts ]                  [ JALUR PUBLIKASI 2: TikTok ]
  - Ambil Refresh Token Google                           - Ambil Refresh Token TikTok
  - Refresh Access Token Baru                            - Request Upload URL ke TikTok API
  - Inject Judul + Tagar #Shorts                         - Stream Upload Binary Klip Mp4
  - Upload via googleapis Client                         - Publish Video via TikTok API
  - Update Status: youtube_upload_status                 - Update Status: tiktok_upload_status
========================================================================================================

---

### 5. FITUR & SPESIFIKASI FUNGSIONAL (TEROPTIMASI CPU & AUTO-UPLOAD)

#### 5.1. Ingestion, Pre-Processing & Slicing Engine
* **Dual Input & Normalization:** Mengakomodasi link YouTube (`yt-dlp`) dan berkas lokal (`multer` Maks 500MB) yang langsung dinormalisasi volumenya via filter `loudnorm` FFmpeg.
* **Two-Stage Fast Slicing:** Pemotongan klip dijalankan pada tahap pertama menggunakan perintah `-c copy` (tanpa encoding ulang, instan <1 detik). Proses filter visual berat hanya diaplikasikan pada potongan video kecil hasil Tahap 1 untuk menghemat pemakaian core CPU.
* **Penyelarasan Scene Cut (Multi-Pass):** Sistem menjalankan PySceneDetect dengan strategi tiga lapis untuk akurasi maksimal:
  1. **Pass 1 — `detect-adaptive` (threshold 3.0):** Metode paling presisi, anti false positive, cocok untuk konten umum.
  2. **Pass 2 — `detect-content` (threshold 25):** Fallback dengan threshold lebih ketat dari default (27) jika Pass 1 tidak menghasilkan cut.
  3. **Pass 3 — `detect-content` (threshold 15):** Fallback agresif untuk video dengan pergantian adegan lambat.
  * Sistem berhenti pada pass pertama yang menghasilkan cut. Setelah cut ditemukan, dilakukan **deduplikasi** (cut berjarak < 0.5 detik digabung) untuk mengeliminasi false positive.
  * **Logika Snapping Cerdas:** Window pencarian cut diperlebar ke `[-4.0s, +2.5s]` dari `sliceStart`. Cut yang berada *sebelum* `sliceStart` diprioritaskan (lebih alami secara visual — klip dimulai tepat saat pergantian adegan). Snap hanya diterapkan jika sisa durasi klip ≥ 5.0 detik.
* **Segmentasi Audio Pintar (Audio Chunking):** Membagi audio berdurasi panjang (> 10 menit) menjadi chunk berdurasi 10 menit secara instan menggunakan FFmpeg (opsi `-acodec copy`), memproses transkripsi per segmen secara berurutan ke OpenAI Whisper API untuk menghindari batas timeout koneksi, serta menggabungkan kembali segmen transkripsi dengan koreksi *offset* penanda waktu yang presisi.

#### 5.2. Reframing Visual & Subtitle Typography Preset
* **Metode Visual (Reframe 9:16) — 3 Mode Pilihan:** Pengguna dapat memilih salah satu dari tiga mode komposisi video berikut:

  | Mode | `reframe_mode` | Deskripsi |
  |---|---|---|
  | Blur Background | `blur` | Frame snapshot klip diproses menjadi latar belakang buram penuh `720x1280` via `sharp`. Video asli di-*center-crop* statis dan ditempel di tengah kanvas blur. |
  | Face-Tracked Crop | `face` | Modul Python OpenCV (Haar Cascades) melacak koordinat wajah (X, Y) per detik. Hasil crop 9:16 dinamis langsung menjadi output tanpa blur background; latar belakang hitam digunakan jika ada sisa ruang kanvas. |
  | **Blur + Face (Dinamis)** | `blur+face` | *(Default)* Transisi Dinamis: Dimulai dengan 3 detik awal full screen (tanpa blur), kemudian bergantian secara periodik antara widescreen fit dengan blur background (2 detik) dan full screen (7 detik). |

  * Ketiga mode diproses dalam **satu perintah FFmpeg tunggal** untuk efisiensi CPU maksimal.
* **Subtitle Time Calibration:** Logika backend secara otomatis memotong waktu kemunculan teks subtitle `.ass` sebesar `-0.15 detik` konstan untuk mencegah penundaan teks karaoke dari audio asli. Tersedia 6 pilihan preset visual: *TikTok Yellow, Neon Green, Cyberpunk, Hormozi Box, Classic White,* dan *Hot Pink*.
* **Title Card Overlay (Awal Klip):** Headline klip hasil AI di-burn sebagai overlay teks di **bagian atas video** (detik 0.3 hingga maks 3.8). Menggunakan style ASS terpisah (`Title`) dengan kotak hitam semi-transparan (~67% opacity), font proporsional terhadap resolusi (~4.2% lebar), fade-in 400ms dan fade-out 600ms. Teks panjang di-wrap otomatis (maks 2 baris). Aktif jika durasi klip ≥ 4 detik.
* **CTA Overlay (Akhir Klip):** Teks ajakan diskusi (`cta_text`) dari AI muncul di **bagian bawah video** selama 3 detik terakhir menggunakan style ASS terpisah (`CTA`) — teks kuning dengan kotak gelap semi-transparan. Fade-in 500ms, fade-out 400ms. Aktif jika durasi klip ≥ 6 detik.

#### 5.3. Modul Otomatisasi Distribusi Konten (Auto-Upload Engine)
* **Fitur Integrasi Akun (OAuth Channel Linker):** Antarmuka dashboard menyediakan menu "Integrasi Akun". Pengguna dapat menautkan channel YouTube dan akun TikTok mereka. Sistem menyimpan token penyegaran (*refresh token*) ke dalam database dengan enkripsi aman.
* **YouTube Shorts Auto-Uploader Service:**
  * Sistem memicu fungsi penyegaran token untuk mendapatkan token akses Google yang aktif.
  * Menggunakan pustaka resmi `googleapis` (`youtube.videos.insert`).
  * Sistem secara otomatis menyisipkan judul kreasi AI, deskripsi pemasaran, status privasi (default: *public*), dan memaksa penyematan tagar `#Shorts` pada judul konten.
* **TikTok Auto-Uploader Service:**
  * Memanggil endpoint TikTok API Commercial Content Posting.
  * Backend mengirimkan skema inisialisasi berkas untuk mendapatkan nomor identifikasi unggah berkas (*Upload ID*) dan tautan endpoint unggah biner unik dari server TikTok.
  * Sistem melakukan *chunking stream upload* berkas video dari folder `/uploads/clips` ke server TikTok, lalu menembak endpoint penyelesaian untuk menerbitkan video beserta caption hasil copywriting AI.

#### 5.4. Kriteria Fitur Copywriting & Metadata AI Otomatis
* Bersamaan dengan pencarian klip, DeepSeek diwajibkan menyusun paket teks copywriting **kontekstual dan spesifik terhadap isi klip** — dilarang menggunakan placeholder generik:
  * *`headline`:* Judul clickbait provokatif (maks 80 karakter) — wajib mengandung kata kunci, angka, atau fakta spesifik dari segmen.
  * *`youtube_title`:* Judul YouTube Shorts (maks 100 karakter) dengan struktur `[Trigger emosi] + [Poin inti klip] + #Shorts`. Menggunakan kata power: "Terungkap", "Akhirnya", "Mengejutkan".
  * *`youtube_description`:* 4 baris terstruktur: (1) Fakta spesifik klip, (2) Konteks/detail pendukung, (3) Kalimat CTA interaktif, (4) 3–5 hashtag topik spesifik + `#Shorts` + `#viral`.
  * *`tiktok_caption`:* Hook super singkat di baris pertama (maks 100 karakter, sebelum tombol "more"), 1-2 kalimat konteks spesifik klip, dan `#FYP` + 3-5 hashtag topik sangat spesifik.
  * *`cta_text`:* Pertanyaan terbuka yang memancing debat atau pengalaman personal (bukan "like dan subscribe").
  * *`recommended_cover_time`:* Timestamp spesifik dalam detik relatif dari awal klip disertai alasan mengapa frame tersebut terbaik untuk thumbnail.

#### 5.5. Sistem AI Analisis Klip (DeepSeek Analyzer)
* **User Filter Priority:** Jika pengguna mengisi *Panduan Topik / Prompt AI*, sistem mengaktifkan mode filter ketat:
  * Filter ditempatkan di **awal pesan user** (bukan di akhir) sehingga AI tidak mengabaikannya.
  * System prompt berubah secara dinamis — muncul blok peringatan `⚠️ PERHATIAN KRITIS` yang menegaskan filter sebagai prioritas tertinggi di atas kriteria skor viral.
  * Segmen yang tidak relevan dengan filter wajib dibuang, bahkan jika skor viral-nya tinggi.
* **Temperature Adaptif:**
  * Tanpa user filter: `temperature=0.35`, `top_p=0.95` — menghasilkan variasi kreatif.
  * Dengan user filter: `temperature=0.20`, `top_p=0.85` — presisi tinggi, AI tidak "berkelana" dari topik.
* **Sistem Penilaian Skor Viral (1–10):** Breakdown per komponen — Hook (0–3 poin), Core (0–4 poin), Punchline (0–3 poin). Target minimal ≥ 3 segmen dengan skor ≥ 8.0.
* **Robust JSON Parsing:** Ekstraksi JSON menggunakan `indexOf('{')` + `lastIndexOf('}')` sehingga tidak gagal walau AI menambahkan teks sebelum/sesudah blok JSON.

#### 5.6. Fitur Cover Intro & Voice Over (TTS)
* **Cover Intro:** Jika diaktifkan, video klip akan menampilkan gambar sampul (thumbnail) di 3-5 detik awal video secara statis sebelum klip utama dimulai.
* **Voice Over (TTS):** Menghasilkan narasi suara (voice over) yang membacakan judul menarik (headline) dari klip tersebut selama pemutaran cover intro.
* **Mesin Voice Over:** Mendukung tiga opsi mesin:
  1. **Edge TTS (Gratis - Default):** Menggunakan pustaka neural speech Microsoft Edge (`edge-tts-universal`). Sangat natural, tanpa API key.
  2. **OpenAI TTS (Berbayar):** Menggunakan model `tts-1` OpenAI, membutuhkan `openai_api_key`.
  3. **Google Cloud TTS (Berbayar):** Menggunakan Google Cloud Text-to-Speech API, membutuhkan Google Cloud API Key.
* **Logika Durasi:** Durasi video intro adalah nilai maksimum dari durasi pengisian suara (TTS) dan pilihan konfigurasi pengguna (3, 4, atau 5 detik) untuk memastikan narasi suara tidak terpotong.
* **Integrasi FFmpeg:** Menggunakan filter `concat` FFmpeg untuk menyatukan intro dan klip utama dengan spesifikasi audio (`-ac 2 -ar 44100`) dan video (`-r 24 -pix_fmt yuv420p`) yang disinkronkan sepenuhnya untuk menghindari glitches.

#### 5.7. Manajemen Sesi Kliping (Session History & Hard Delete)
* **Penyimpanan Sesi:** Setiap pekerjaan pemrosesan video disimpan secara otomatis di database MySQL. Pengguna dapat melacak, memantau, dan memuat kembali sesi kliping sebelumnya melalui panel sidebar riwayat sesi di dashboard.
* **Penghapusan Bersih (Hard Delete):** Menyediakan opsi penghapusan sesi yang akan menghapus data di database MySQL secara berantai (`ON DELETE CASCADE` untuk data klip) serta menghapus semua berkas fisik terkait secara permanen dari server (termasuk video klip hasil render, gambar mini cover, trek subtitle `.ass`, dan berkas video mentah asli di direktori `uploads/raw_videos`).

#### 5.8. Arsitektur Multi-Modul (Modular Platform)
* **Selektor Modul Terintegrasi:** Platform dirancang secara modular, memungkinkan pengguna beralih di antara berbagai modul yang berbeda dengan status aktif yang persisten melalui `localStorage` di browser.
* **Modul Terdaftar:**
  1. **Video Clipper:** Modul kliping video otomatis untuk memotong video panjang menjadi klip pendek yang viral.
  2. **Video Esai & Animasi:** Modul khusus untuk menghasilkan video dokumenter esai edukatif berdurasi panjang berbasis scriptwriting AI, sulih suara neural, visualisasi b-roll latar animasi otomatis, dan subtitle karaoke sinematik.
  
#### 5.9. Modul Video Esai & Animasi AI (Pipeline Detail)
Modul ini memproduksi esai/dokumenter video secara utuh dari awal hanya berdasarkan masukan ide atau topik cerita:
* **Penulisan Naskah AI (Scriptwriting):** Menggunakan API DeepSeek (`deepseek-v4-flash`) untuk menyusun naskah suara (Voice Over) berdurasi panjang (minimal 10 menit total) yang terbagi menjadi tepat **12 hingga 15 segmen** cerita yang logis. **Segmen pertama diwajibkan sebagai Intro Pembuka** yang detail. Setiap segmen memiliki narasi suara (`text`) sepanjang **140 hingga 170 kata** (dibacakan oleh TTS sekitar **60-70 detik**). Untuk menjamin total durasi minimal 10 menit secara mutlak, backend menerapkan **Validasi Panjang Naskah & Retry Loop**:
  - Total kata di seluruh segmen dihitung. Jika total kata < **1600 kata** (ambang batas minimal 10 menit pembacaan), backend akan menolak naskah tersebut dan melakukan request ulang (retry) ke DeepSeek dengan pesan koreksi spesifik (maksimal 3 kali percobaan total).
  - Skrip naskah JSON asli yang lolos validasi disimpan ke `uploads/subtitles/script-${jobId}.json` sebagai berkas audit dan debugging.
* **Produksi Aset Paralel (Voice Over & Visual):**
  - **Voice Over (TTS):** Menghasilkan berkas audio MP3 untuk masing-masing segmen menggunakan mesin suara neural pilihan pengguna (Microsoft Edge gratis, OpenAI, Google Cloud).
  - **Visual Gambar AI (Rantai Fallback Bertingkat):** Demi menjamin ketersediaan gambar ilustrasi nyata di setiap render tanpa crash:
    1. **OpenAI DALL-E (dall-e-3 ➔ dall-e-2 ➔ default):** Dicoba jika pengguna memasukkan API Key OpenAI.
    2. **Fallback 1 — Lorem Flickr (NEW):** Jika DALL-E gagal/dilewati, sistem mengekstrak kata kunci visual dan mengunduh gambar nyata dari `loremflickr.com` secara dinamis.
    3. **Fallback 2 — Picsum Photos (NEW):** Jika Lorem Flickr gagal, sistem mengunduh gambar dekoratif berkualitas tinggi dari `picsum.photos`.
    4. **Fallback 3 — Sharp Local Placeholder (UPDATE):** Jika semua layanan eksternal gagal, sistem membuat gambar SVG lokal. Pustaka Sharp dikonfigurasi untuk mengekspor data format JPEG asli jika nama file target berakhiran `.jpg`/`.jpeg`, menghindari bug video layar hitam di Windows.
* **FFmpeg Segmen & Concat:** FFmpeg merangkai gambar dan audio dari masing-masing segmen menjadi klip video kecil MP4 dengan rasio aspek pilihan (9:16, 16:9, 1:1) dengan resolusi target yang terstandarisasi. Seluruh video segmen kemudian digabungkan secara instan menggunakan FFmpeg Concat Demuxer.
* **Subtitle Karaoke & Audio Mixing:**
  - Audio gabungan diekstrak dan ditranskripsi ulang di level kata (*word-level timestamps*) menggunakan OpenAI Whisper untuk presisi penanda waktu.
  - Subtitle karaoke dinamis berpindah per kata di-burn ke dalam video menggunakan filter subtitles trek `.ass` di FFmpeg.
  - Audio dikombinasikan dengan musik latar (*backsound*) pilihan otomatis (rasio volume diperkecil) dengan standardisasi akhir.

#### 5.10. Ekosistem Workspace / Brand / Persona & Multi-Akun (Fase 1)
Platform mendukung pengelolaan multi-identitas berbasis **Workspace / Brand** sehingga satu instalasi dapat mengelola banyak channel/persona maupun banyak toko online secara terpisah:
* **3 Tipe Workspace (`brand_type`):**
  1. **`content` (Konten / Persona / Edukasi):** Untuk sosok/channel non-jualan (contoh: *Lentera* membahas hukum fisika). Fokus pada Brand Kit, karakter persona AI, dan distribusi konten lintas media sosial; menu katalog produk & marketplace disembunyikan secara adaptif.
  2. **`store` (Toko / Affiliate):** Untuk ekosistem toko online/affiliate (contoh: *Toko Sepatu*). Mengaktifkan tab **Katalog Produk** dan pendaftaran akun marketplace (Shopee, Tokopedia, TikTok Shop).
  3. **`hybrid`:** Kombinasi konten edukasi/hiburan sekaligus katalog produk promosi/affiliate.
* **Brand Kit per Workspace:** Menyimpan identitas visual & naskah — nama, niche, deskripsi persona/panduan AI, gaya bahasa (*tone of voice*), logo/watermark (JPG/PNG/WebP/SVG maks 5MB), default CTA, dan default style subtitle.
* **Multi-Akun Media Sosial & Marketplace (`brand_accounts`):**
  - Mendukung penautan **banyak akun YouTube dan TikTok per Workspace** melalui OAuth2 (menggunakan parameter `state` terenkode Base64URL berisi `brandId`, `accountName`, `accountHandle`, dan `accountId`) dengan enkripsi token AES-256-GCM.
  - Mendukung pendaftaran akun manual untuk media sosial lain (Instagram, Facebook, X, Threads, LinkedIn) dan akun toko marketplace (Shopee, Tokopedia, TikTok Shop).
* **Katalog Produk & Multi-Aset (`brand_products`):** Khusus tipe `store` dan `hybrid` — menyimpan nama produk, deskripsi keunggulan, harga normal & harga promo, marketplace, link produk, link affiliate, serta hingga 10 berkas aset per produk (foto produk JPG/PNG/WebP, PDF katalog/spesifikasi, dan klip video pendek MP4/MOV maks 50MB/file).
* **Workspace Switcher & Filter Sesi:** Header aplikasi menyediakan pemilih Workspace aktif (tersimpan di `localStorage`) yang otomatis menyaring riwayat sesi pekerjaan di Dashboard serta menyematkan `brand_id` pada setiap pekerjaan baru (tetap *backward-compatible* dengan mode global tanpa workspace).

#### 5.11. Style Library & Arsitektur Multi-Engine AI Video (Fase 2 — Sprint 2.1)
Sistem mendukung katalog template visual (`video_styles`) serta integrasi multi-provider video AI (`video_engine_configs`) secara *engine-ready*:
* **8 Preset Style Sistem + Custom Style:** Meliputi kategori `affiliate`, `shorts`, `youtube_long`, `explainer`, `listicle`, `ugc`, dan `carousel`, masing-masing dengan preset rasio (`9:16`, `16:9`, `1:1`), durasi, template instruksi naskah DeepSeek, gaya prompt visual, subtitle style, dan `engine_config_json`.
* **Generator Video Preview Otomatis (`style_seeder.js`):** Setiap style secara otomatis menghasilkan thumbnail `.jpg` (`sharp`) dan video preview animasi 5 detik `.mp4` (`ffmpeg` `zoompan` + `fade`), atau menggunakan video contoh `.mp4/.webm/.mov` yang diunggah manual oleh pengguna.
* **2 Pola Render (`render_mode`):**
  1. `scene_based`: Video tersusun dari beberapa adegan (baik dirender lokal via FFmpeg maupun klip AI per adegan via Fal.ai / Gateway / Replicate).
  2. `turnkey_full_video`: Video iklan/presenter utuh langsung dihasilkan dari API pihak ketiga tanpa FFmpeg (HeyGen / Creatify).
* **6 Engine Provider Terdaftar (`cliper-backend/src/services/engines/`):**
  1. `local_ffmpeg`: Render CPU lokal gratis (FFmpeg Ken Burns + Sharp overlay + TTS).
  2. `fal`: **Fal.ai Multi-Model Queue API** (mendukung ByteDance **Seedance 2.5** T2V & I2V, Seedance 2.0, Kling 2.1 Pro, Google Veo 3, Hailuo 02, Wan 2.2, & MAGI-2 endpoint).
  3. `gateway`: **Unified AI Video Gateway** (EvoLink / Sand.ai / Kie.ai / Custom REST URL yang dapat dikonfigurasi — akses utama **MAGI-2** 480B 30s native audio & omni-reference serta **Seedance 2.5**).
  4. `replicate`: **Replicate Cloud Predictions API** (MAGI-2, Seedance 2.5, Seedance 1 Pro, Wan 2.2, MiniMax, atau custom model slug).
  5. `heygen`: **HeyGen AI Avatar** (turnkey full-video presenter/explainer).
  6. `creatify`: **Creatify AI UGC Product Ads** (turnkey iklan produk affiliate).
* **Keamanan Kredensial Engine:** Seluruh API Key provider pihak ketiga disimpan terenkripsi **AES-256-GCM** di tabel `video_engine_configs`, tidak pernah dikembalikan dalam respons API (hanya flag `hasKey` dan 4 digit akhir `keyPreview`), dan dapat diuji koneksinya langsung dari UI `/styles?tab=engines`.

#### 5.12. AI Video Studio & Storyboard Editor (Fase 2 — Sprint 2.2)
Modul tab kedua pada Dashboard berevolusi menjadi **AI Video Studio** yang menyatukan konteks **Workspace aktif (Brand Kit)**, **Katalog Produk**, **Style Library**, dan **Multi-Engine AI Video**:
* **Alur Dua Tahap (Storyboard Mode) + Auto-Pilot:**
  1. **Draft Storyboard (`draft_storyboard`):** DeepSeek menyusun naskah & daftar scene berdasarkan durasi target (`15-30s`, `30-60s`, `1-3m`, `5-15m`), persona/tone Workspace, template Style, dan info harga/keunggulan Produk (otomatis menautkan foto/video produk ke scene terkait).
  2. **Storyboard Editor UI (`StoryboardEditor.jsx`):** Pengguna dapat mengedit teks narasi, judul layar, visual prompt, gerak kamera, memilih aset visual per scene (AI Image, AI Video Clip, atau Aset Produk Katalog), mengurutkan/menambah/menghapus scene, serta mengganti Engine/Model sebelum klik **Render Video**. Mode **Auto-Pilot** tersedia untuk langsung merender 1-klik.
* **Mesin Render Adaptif (`studio_pipeline.js`):**
  - **Turnkey Full Video (`heygen`, `creatify`):** Mengirim naskah/URL produk ke API pihak ketiga untuk menghasilkan video utuh langsung jadi tanpa FFmpeg.
  - **Scene-Based Lokal (`local_ffmpeg`):** Menggunakan Sharp untuk komposisi layar penuh atau *blurred product backdrop*, menempel **Logo/Watermark Workspace**, **Badge Harga Normal vs Promo Affiliate**, **Badge Countdown Listicle (`#5→#1`)**, dan **Headline Card**; lalu merender tiap scene dengan gerak **Ken Burns (`zoompan`)**, menggabungkan hingga 8 scene via **`xfade`/`acrossfade`** (atau *fast concat* untuk >8 scene), serta membakar subtitle karaoke (Whisper atau fallback estimasi waktu kata) & backsound.
  - **Scene-Based AI Video API (`fal`, `gateway` [MAGI-2 & Seedance 2.5], `replicate`):** Memanggil adapter klip per scene (otomatis mengonversi foto produk lokal menjadi Base64 Data URI untuk Image-to-Video) dengan opsi mempertahankan *Native Audio AI* atau menggabungkan TTS + subtitle.
* **Validasi Pra-Render:** Server memeriksa ketersediaan API Key provider pihak ketiga secara *upfront* sebelum memulai proses render agar tidak membuang token TTS/gambar.

#### 5.13. Post & Carousel Studio + 1-Topic Multi-Format (Fase 2 — Sprint 2.3)
Modul tab ketiga pada Dashboard (*Post & Carousel*) menyediakan manajemen konten gambar & narasi non-video lintas platform untuk Workspace edukasi/persona (seperti *Lentera*) maupun toko online:
* **Format & Rasio:** Mendukung **Single Image** (1 gambar) dan **Carousel** (3–7 slide) dalam rasio `4:5` (`1080x1350`), `1:1` (`1080x1080`), dan `16:9` (`1280x720`).
* **4 Tema Grafis (`POST_THEMES`):** *Edu Dark (Lentera)*, *Clean Editorial*, *Shopee / Affiliate Promo*, dan *Bold Viral Highlight*.
* **Mesin Desain Sharp (`post_studio.js`):** Merender slide resolusi penuh dengan pilihan latar gradien geometris tema (`solid_theme`), AI image background (`ai_image`), atau showcase foto produk katalog (`product_asset` lengkap dengan latar blur & kartu harga promo), lengkap dengan label tag, penghitung slide (`1 / 5`), logo Workspace, & petunjuk geser.
* **Narasi Multi-Platform & 1-Topic Multi-Format:** Menghasilkan caption siap salin untuk **Instagram & Facebook**, **X & Threads**, serta **YouTube Community & LinkedIn**, plus tombol pintas **Buat Versi Carousel & Narasi** langsung dari Storyboard Editor Video Studio.

#### 5.14. Multi-Asset Input, Pustaka Aset Universal & Pexels Stock HD (Fase 3)
Sistem mendukung input bahan konten multi-aset yang terkelola per Workspace (baik tipe `content`, `store`, maupun `hybrid`) di menu **Workspace → Pustaka Aset** maupun langsung lewat `AssetPickerBar` pada input AI Video Studio dan Post & Carousel Studio:
* **Dukungan Multi-Format (`uploadWorkspaceAssets`):** Menerima berkas Gambar (`.jpg`, `.png`, `.webp`), Dokumen PDF (`.pdf`), Catatan Teks (`.txt`, `.md`), Klip B-Roll Video (`.mp4`, `.mov`, `.mkv`, `.webm`), dan Audio hingga 100 MB per berkas.
* **PDF & Document Grounding (`asset_processor.js`):** Menggunakan `pdfjs-dist` untuk mengekstrak teks PDF per halaman hingga 250.000 karakter dan menyuntikkannya ke prompt DeepSeek (*SUMBER DOKUMEN / PDF PENGGUNA*) agar naskah Video Studio maupun Carousel tetap faktual. Sistem otomatis mengonversi hingga 12 halaman pertama PDF menjadi slide gambar JPG menggunakan `pdftoppm`, Python `fitz` (PyMuPDF), atau *fallback* kartu tipografi `sharp` bila utilitas OS tidak tersedia.
* **B-Roll Video Mentah & Trim Control (`studio_pipeline.js`):** Mendeteksi durasi via `ffprobe` dan thumbnail via FFmpeg, memungkinkan pengguna memilih aset `workspace_asset` per scene di `StoryboardEditor` beserta **Trim Start (detik)** (`-ss` pra-input disertai filter `tpad` otomatis jika sisa durasi B-Roll lebih pendek dari audio TTS).
* **Pexels Stock Foto & Video HD (`stock_media.js`):** Pengguna dapat menyimpan API Key Pexels gratis secara terenkripsi AES-256-GCM, mencari stok video B-Roll maupun foto HD berdasarkan orientasi/kata kunci, dan mengimpor 1-klik langsung ke Pustaka Aset Workspace.
* **Forward Referensi Visual ke AI Video Engine:** Aset gambar & slide halaman-1 PDF yang dilampirkan diteruskan sebagai Base64 Data URI (`imageUrl` dan array `referenceAssets` hingga 20 aset) ke mesin pihak ketiga seperti MAGI-2 Omni-Reference & Seedance 2.5 Image-to-Video.

#### 5.15. Standarisasi Multi-Engine Adapter, Cloud Renderer & Kalkulator Biaya (Fase 4)
* **Interface Standar `generateVideo()` (`engines/index.js`):** Seluruh adapter engine (`local_ffmpeg_adapter.js`, `fal_adapter.js`, `gateway_adapter.js`, `replicate_adapter.js`, `turnkey_adapters.js`, `cloud_render_adapter.js`) mengekspor kontrak seragam `generateVideo(params) -> { videoPath, duration, metadata }`.
* **Cloud Motion Graphics Renderer (`cloud_render`):** Menambah provider ke-7 yang mendukung **Creatomate Template JSON** (mengisi `templateId` & modifikasi dinamis) dan **Shotstack Cloud Timeline Edit** (`stageUrl` + timeline HTML multi-scene). Model AI pada Fal.ai juga diperluas dengan **Runway Gen-3/4 Turbo I2V**, dan HeyGen mendukung kustomisasi `avatarId` & `voiceId` di `extraConfig`.
* **Kalkulator Estimasi Biaya & Kredit (`pricing.js`):** Setiap model pada katalog dilengkapi metadata tarif (`free`, `per_sec`, `per_min`, `costTier`, `speedTier`). Endpoint `POST /api/engines/estimate` bersama komponen UI `EngineCostCard.jsx` menghitung proyeksi USD & IDR pra-render secara realtime — termasuk pemisahan biaya **Mode Hybrid** antara scene lokal gratis (`FFmpeg`, `ai_image`, `workspace_asset`) vs scene `ai_video` berbayar, lengkap dengan rincian per scene & tips penghematan.
* **Kontrol Tier & Override Per Scene:** `StudioInputPanel` menyediakan pemilih tier cepat (*Lokal Gratis / AI Motion / Avatar & Cloud*), sementara `StoryboardEditor` mendukung override Engine & Model AI Video berbeda per scene dengan validasi API key *upfront*.

#### 5.16. Omnichannel Auto-Posting, Anti-Shadowban Engine & Kalender Publish (Fase 5)
Sistem mendukung publikasi multi-akun serentak ke 7 platform sosial (`youtube`, `tiktok`, `instagram`, `facebook`, `x`, `threads`, `linkedin`) dan 3 marketplace (`shopee`, `tokopedia`, `tiktok_shop`) baik dari hasil **Video Klip** (`ResultPanel.jsx`) maupun **Post & Carousel** (`PostEditorView.jsx`), dikelola secara terpusat di menu **Kalender Publish** (`/kalender`):
* **Anti-Shadowban Engine (`anti_shadowban.js`):**
  * **Staggered Scheduling (`computeStaggeredTimestamps`):** Menjarakkan jadwal tayang antar akun (konfigurabel 0–360 menit) dengan jitter pseudorandom agar unggahan multi-akun tidak muncul bersamaan.
  * **Unique Caption Per Akun (`generateAccountVariations`):** Menggunakan DeepSeek API (opsional) atau generator deterministik adaptif per platform untuk memastikan setiap akun menerima judul & caption unik dengan penyesuaian batas karakter (`x`/`threads` <= 255 karakter).
  * **Light Media Hash Variation (`createLightVideoVariant`):** Opsional memproses ulang video MP4 via FFmpeg (`eq=brightness=0.008:contrast=1.008` + `-metadata comment=<uniqueTag>`) di `uploads/publish_variants/` agar setiap akun mengunggah berkas dengan SHA-256 hash berbeda. Varian sementara otomatis dihapus oleh `cleanupVariantFile` pasca pengiriman langsung atau saat jadwal dihapus.
* **Arsitektur Multi-Channel Publisher (`services/publishers/`):**
  * `direct_api` (`uploader.js`): Direct OAuth YouTube (otomatis membedakan YouTube Shorts vertikal <= 180s vs Long-Form via `probeVideoMeta`) dan TikTok multi-akun dengan dukungan `overrideVideoPath`, `customTitle`, & `customDescription`.
  * `meta_api` (`meta_publisher.js`): Meta Graph API v21.0 untuk **Instagram** (Reels, Single Image, Carousel) dan **Facebook** (Page Video/Photo) lengkap dengan guard Public HTTPS URL (`validatePublicHttpsUrl`).
  * `aggregator` & `webhook` (`aggregator_webhook_publisher.js`): Unified Social Aggregator API (Ayrshare / Late / Blotato) dan Outbound Automation Webhook (`X-Cliper-Secret` header) untuk n8n, Make, atau Zapier ke X, Threads, LinkedIn, atau platform lainnya.
  * `assisted_pack` (`assisted_pack_publisher.js`): Pengaman tanpa scraping bot untuk **Shopee Video**, **Tokopedia Play**, & **TikTok Shop** — menyediakan daftar periksa upload langkah demi langkah, tombol copy caption/link produk, unduh langsung berkas media/varian, dan kirim paket 1-klik ke **Bot Telegram HP**.
* **Auto-Scheduler Worker (`scheduler.js`):** Worker `node-cron` berjalan tiap menit (`* * * * *`) untuk mengklaim antrean `scheduled` yang jatuh tempo secara atomik (`processing`), melakukan retry backoff otomatis (`nextRetry * 5` menit hingga `max_retries`), atau eksekusi manual via tombol **Kirim Sekarang**.

#### 5.17. Pustaka Sampel Suara & AI Voice Cloning Per Brand/Akun
Sistem mendukung perekaman dan unggahan **contoh suara mentah (15–60 detik)** yang diikat per **Brand / Workspace**, per **Akun Sosmed/Toko tertentu**, atau secara **Global**, sehingga satu sampel suara dapat memproduksi narasi Voice Over otomatis untuk banyak video:
* **Input Sampel Fleksibel (`/voices` — `VoiceStudio.jsx` & `VoiceRecorderWidget.jsx`):** Mendukung rekaman mikrofon langsung di browser (`MediaRecorder` lengkap dengan 3 skrip panduan baca Bahasa Indonesia) maupun upload berkas audio (`.mp3`, `.wav`, `.m4a`, `.ogg`, `.webm`, `.aac`, `.flac` hingga 25 MB).
* **Audio Mastering & Auto-Transkrip (`voice_cloning.js`):** Setiap sampel otomatis dijernihkan dan dinormalisasi via FFmpeg (`highpass=f=80`, `silenceremove` + `loudnorm=I=-16`) menjadi berkas mono 24kHz WAV di `uploads/voice_samples/`, disertai transkripsi opsional Whisper untuk membantu kloning *zero-shot*.
* **Arsitektur Provider 1-Key-First (`VOICE_PROVIDER_CATALOG`):** Berbagi otomatis 1 API Key **Fal.ai** milik AI Video Engine untuk menjalankan **MiniMax Speech-02 HD/Turbo**, **Qwen3-TTS (speaker embedding permanen)**, maupun **F5-TTS**, serta menyediakan slot terenkripsi opsional untuk **Fish Audio**, **ElevenLabs Direct**, dan **Custom HTTP Endpoint**.
* **Pemakaian Lintas Modul Video:** Terintegrasi dengan pilihan Voice Over `voice_clone` pada **AI Video Studio** (`StudioInputPanel.jsx`), **Video Clipper Cover Intro** (`InputPanel.jsx`), dan **Video Esai**, lengkap dengan fitur uji coba sintesis 1 kalimat pra-render dan pelindungan hapus akun vs *cascade cleanup* saat Workspace dihapus.

---

### 6. ARSITEKTUR & STACK TEKNOLOGI
* **Frontend:** React.js, TailwindCSS, Axios (Mendukung panel indikator progress upload dan manajemen tautan akun OAuth).
* **Backend:** Express.js (Node.js) dengan optimasi modul `child_process` untuk eksekusi CLI pihak ketiga.
* **CLI Tools:** FFmpeg (Minimal v5.x), `yt-dlp` (Downloader), dan `PySceneDetect` (Scene Analyzer).
* **Library Node.js:** `fluent-ffmpeg` (Sintaks wrapper), `sharp` (Grafis & Thumbnail), `googleapis` (YouTube API Client), dan `crypto` (Enkripsi Token DB).
* **AI Layer:** DeepSeek API (`deepseek-v4-flash` / `deepseek-v4-pro`) untuk analisis konten, dan OpenAI Whisper API untuk penentuan teks per kata.

---

### 7. KEAMANAN, MANAJEMEN PENYIMPANAN & LOGISTIK DATA
* **Kebijakan Kebersihan Disk (Garbage Collection):** Setiap berkas media mentah, audio sementara, dan skrip subtitle `.ass` wajib dimusnahkan secara permanen dari server via `node-cron` dalam kurun waktu 24 jam setelah status proses selesai ataupun gagal.
* **Logistik Berkas Pasca Upload:** Berkas hasil render klip video (`final_*.mp4`) dan sampul gambar (`final_*.jpg`) yang sudah berhasil diunggah ke YouTube Shorts atau TikTok diizinkan untuk dipertahankan di server maksimal selama 7 hari sebelum dihapus otomatis, guna memberikan waktu bagi pengguna untuk melakukan unduh manual cadangan dari dashboard.

---

### 8. API REFERENCE & ROUTE SPESIFIKASI

#### 8.1. Endpoint Autentikasi Jabat Tangan OAuth2 (Multi-Akun per Workspace)
* **GET /api/auth/google** (`?brandId=&accountName=&accountHandle=&accountId=`) -> Memicu pengalihan (*redirect*) ke server Google Authorization dengan payload `state` Base64URL agar token tersimpan ke `brand_accounts` milik workspace target (sekaligus fallback kompatibel ke `user_tokens`).
* **GET /api/auth/google/callback** -> Menangkap kode callback dari Google, mengekstrak `access_token` & `refresh_token`, mengenkripsi AES-256-GCM, lalu menyimpannya ke `brand_accounts` (jika `brandId` ada) dan `user_tokens`.
* **GET /api/auth/tiktok** (`?brandId=&accountName=&accountHandle=&accountId=`) -> Memicu pengalihan ke TikTok Authorization Center dengan dukungan multi-akun per workspace.
* **GET /api/auth/tiktok/callback** -> Menangkap kode callback dari TikTok dan menyimpan token terenkripsi ke `brand_accounts` & `user_tokens`.
* **GET /api/auth/status** (`?session=&brandId=`) -> Mengembalikan status koneksi Google/TikTok serta daftar akun OAuth terhubung (tanpa membocorkan token terenkripsi).

#### 8.2. Endpoint Eksekusi Publikasi Konten
**POST /api/publish/share**
Memulai proses pengunggahan otomatis berkas video ke platform sosial target. Mendukung pemilihan akun spesifik melalui `brandAccountId` (opsional; otomatis memprioritaskan akun OAuth milik `brand_id` job sebelum fallback ke `user_tokens`).
* *Request Body:*
```json
{
  "clipId": 142,
  "platform": "youtube|tiktok|all",
  "brandAccountId": "uuid-brand-account (opsional)",
  "privacyStatus": "public|unlisted|private",
  "customCaption": "string (opsional, jika kosong menggunakan teks otomatis dari AI)"
}
```

#### 8.3. Endpoint Ekosistem Workspace / Brand, Multi-Akun & Katalog Produk
* **GET /api/brands** -> Mengambil daftar seluruh workspace beserta ringkasan jumlah akun medsos, akun marketplace, produk, dan sesi job.
* **GET /api/brands/:brandId** -> Mengambil detail lengkap workspace, daftar `accounts` (tanpa token mentah), dan daftar `products`.
* **POST /api/brands** -> Membuat workspace baru (JSON atau `multipart/form-data` dengan field file opsional `logo`).
* **PUT /api/brands/:brandId** -> Memperbarui profil Brand Kit / mengganti atau menghapus logo.
* **DELETE /api/brands/:brandId** -> Menghapus workspace, menghapus cascade akun & produk beserta seluruh berkas fisik logo/aset di disk, dan melepaskan referensi `jobs.brand_id` tanpa menghapus riwayat video.
* **GET /api/brands/:brandId/logo** -> Menyajikan berkas logo workspace.
* **GET/POST /api/brands/:brandId/accounts** & **PUT/DELETE /api/brands/:brandId/accounts/:accountId** -> Manajemen akun media sosial & toko marketplace per workspace.
* **GET/POST /api/brands/:brandId/products** & **PUT/DELETE /api/brands/:brandId/products/:productId** -> Manajemen katalog produk (JSON atau `multipart/form-data` dengan field `assets` hingga 10 file & `removeAssetIds`).
* **GET /api/brands/:brandId/products/:productId/assets/:assetId** -> Menyajikan berkas aset produk (foto, PDF, video pendek).
* **GET /api/jobs** (`?brandId=`) -> Mendukung filter daftar sesi pekerjaan berdasarkan workspace aktif.

#### 8.4. Endpoint Style Library (`/api/styles`)
* **GET /api/styles** (`?category=&aspectRatio=&engine=`) -> Mengambil daftar seluruh preset style beserta `previewVideoUrl`, `previewThumbnailUrl`, `defaultEngine`, `defaultModel`, dan `supportedEngines`.
* **GET /api/styles/:styleId** -> Mengambil detail satu style.
* **POST /api/styles** -> Membuat custom style baru (JSON atau `multipart/form-data` dengan field opsional `previewVideo`); jika tidak ada video contoh yang diunggah, server otomatis merender preview 5 detik via Sharp + FFmpeg.
* **PUT /api/styles/:styleId** -> Memperbarui konfigurasi style / mengganti video preview.
* **DELETE /api/styles/:styleId** -> Menghapus custom style & berkas preview terkait (`is_system = 1` ditolak dengan HTTP 400).
* **POST /api/styles/:styleId/regenerate-preview** -> Membuat ulang video & thumbnail preview style.
* **GET /api/styles/:styleId/preview** & **GET /api/styles/:styleId/thumbnail** -> Menyajikan berkas `.mp4` dan `.jpg` preview secara aman.

#### 8.5. Endpoint Integrasi Mesin AI Video (`/api/engines`)
* **GET /api/engines** -> Mengembalikan katalog 7 provider engine (Local FFmpeg, Fal.ai, Unified Gateway, Replicate, HeyGen, Creatify, & Cloud Render Creatomate/Shotstack), daftar model (termasuk **MAGI-2**, **Seedance 2.5**, & **Runway Turbo** beserta metadata `pricing`), status `hasKey`, `keyPreview` tersamar, `baseUrl`, dan `defaultModel` (tanpa membocorkan key mentah/terenkripsi).
* **PUT /api/engines/:provider** -> Menyimpan konfigurasi & mengenkripsi `apiKey` (AES-256-GCM), `baseUrl`, `defaultModel`, `extraConfig` (`avatarId`/`voiceId`, `templateId`/`stageUrl`, `apiId`), dan `isEnabled`.
* **DELETE /api/engines/:provider/key** -> Menghapus API Key tersimpan milik provider tertentu.
* **POST /api/engines/:provider/test** -> Menguji koneksi API provider (menggunakan key pada body atau key terenkripsi yang tersimpan di server).
* **POST /api/engines/estimate** -> Menghitung estimasi biaya & durasi pra-render (USD & IDR) baik untuk mode preset tunggal, turnkey/cloud, maupun hybrid per scene lengkap dengan rincian biaya dan tips hemat.

#### 8.6. Endpoint AI Video Studio & Storyboard (`/api/studio`)
* **POST /api/studio/storyboard** -> Menyusun storyboard multi-scene dari topik/brief (atau menerima `manualScenes`) yang terhubung dengan `brandId`, `productId`, `styleId`, `engineProvider`, `engineModel`, `durationPreset`, & opsi `autoRender`.
* **GET /api/studio/:jobId** -> Mengambil detail proyek Studio beserta Brand Kit, daftar aset produk (URL aman), Style, dan daftar `studio_scenes`.
* **PUT /api/studio/:jobId/scenes** -> Menyimpan perubahan judul, engine/model, maupun daftar scene pada status `draft_storyboard` atau `failed`.
* **POST /api/studio/:jobId/render** -> Memvalidasi kredensial engine & TTS secara *upfront* lalu menjalankan render akhir `executeStudioRender()` secara asinkron.

#### 8.7. Endpoint Post & Carousel Studio (`/api/posts`)
* **GET /api/posts** (`?brandId=`) -> Mengambil daftar seluruh proyek Post/Carousel (dapat difilter per Workspace) beserta metadata tema.
* **GET /api/posts/:postId** -> Mengambil detail Post, Brand Kit, daftar aset produk, daftar `workspaceAssets` (gambar & PDF), serta seluruh slide & narasi multi-platform.
* **POST /api/posts/generate** -> Membuat rancangan slide & narasi multi-platform (mendukung `sourceJobId` beserta pewarisan `attachedAssetIds`, lampiran `attachedAssetIds` untuk *document grounding*, maupun `manualSlides`), dengan opsi `autoRender` langsung ke JPEG.
* **PUT /api/posts/:postId** -> Memperbarui judul, tema desain, rasio, daftar slide (termasuk `workspaceAssetId` & `assetPageIndex`), maupun teks narasi per platform.
* **POST /api/posts/:postId/render** -> Merender seluruh slide menjadi berkas JPEG resolusi penuh via `sharp`.
* **GET /api/posts/:postId/slides/:slideIndex** -> Menyajikan gambar slide hasil render secara aman.
* **DELETE /api/posts/:postId** -> Menghapus record database beserta seluruh folder gambar slide di disk.

#### 8.8. Endpoint Pustaka Aset & Stock Media (`/api/assets`)
* **GET /api/assets** (`?brandId=&type=&includeGlobal=`) -> Mengambil daftar aset lintas workspace atau khusus workspace tertentu lengkap dengan `fileUrl`, `thumbnailUrl`, `durationSec`, `textPreview`, & daftar halaman PDF (`pages`).
* **POST /api/assets/upload** -> Mengunggah hingga 10 berkas (`files`) secara paralel (PDF, TXT/MD, JPG/PNG/WebP, MP4/MOV/MKV/WebM, MP3/WAV), langsung mengekstrak teks, slide PDF, durasi video, & thumbnail.
* **GET /api/assets/:assetId** -> Mengambil detail lengkap aset termasuk `extractedText` penuh dokumen.
* **GET /api/assets/:assetId/file**, **/thumbnail**, & **/pages/:pageIndex** -> Menyajikan berkas asli, thumbnail, maupun gambar slide halaman PDF secara aman (*path-traversal guarded*).
* **DELETE /api/assets/:assetId** -> Menghapus record aset beserta seluruh file fisik, thumbnail, dan folder halaman PDF di disk.
* **GET/PUT/DELETE /api/assets/stock/config** -> Mengelola status & penyimpanan terenkripsi API Key Pexels Stock HD.
* **GET /api/assets/stock/search** (`?q=&type=video|photo&orientation=`) -> Mencari stok foto/video HD dari Pexels API.
* **POST /api/assets/stock/import** -> Mengunduh item stock Pexels terpilih langsung menjadi aset di tabel `assets`.

#### 8.9. Endpoint Kalender Publish Omnichannel & Integrasi Kanal (`/api/schedules`)
* **GET /api/schedules/integrations** -> Mengembalikan katalog 5 konfigurasi kanal (`webhook`, `aggregator`, `meta`, `telegram`, `public_host`), status `configured`, `hasKey`, & `keyPreview` tersamar.
* **PUT /api/schedules/integrations/:provider**, **DELETE /api/schedules/integrations/:provider/key**, & **POST /api/schedules/integrations/:provider/test** -> Menyimpan terenkripsi AES-256-GCM, menghapus key, & menguji konektivitas Webhook/Aggregator/Meta/Telegram/Public HTTPS Host.
* **POST /api/schedules/preview-campaign** -> Membuat rancangan variasi judul/caption unik (`anti_shadowban.js`), timestamp bertahap, serta resolusi kanal publisher terbaik per akun tanpa menulis ke DB.
* **GET /api/schedules** (`?brandId=&status=&platform=`) & **POST /api/schedules/campaign** -> Mengambil daftar antrean jadwal publish beserta statistik status dan menyimpan campaign multi-akun ke `publish_schedules`.
* **PUT /api/schedules/:scheduleId** & **DELETE /api/schedules/:scheduleId** -> Mengedit judul/caption/waktu jadwal atau menghapus jadwal sekaligus membersihkan berkas varian sementara di disk.
* **POST /api/schedules/:scheduleId/run-now** -> Mengeksekusi langsung satu jadwal (`published` atau `assisted_ready`) di luar siklus cron berkala.
* **GET /api/schedules/:scheduleId/assisted-pack**, **GET /api/schedules/:scheduleId/variant-media**, & **POST /api/schedules/:scheduleId/send-telegram** -> Mengambil paket siap upload (checklist + link media + caption), mengunduh file varian FFmpeg, & mengirim paket 1-klik ke Bot Telegram HP.

#### 8.10. Endpoint Pustaka Sampel Suara & Voice Cloning (`/api/voices`)
* **GET /api/voices/guide-script** -> Mengembalikan 3 skrip panduan baca Bahasa Indonesia untuk rekaman sampel suara.
* **GET /api/voices/providers**, **PUT /api/voices/providers/:provider**, **DELETE /api/voices/providers/:provider/key**, & **POST /api/voices/providers/:provider/test** -> Mengelola kredensial terenkripsi AES-256-GCM & tes koneksi provider suara (`fal` mewarisi key AI Video `video_engine_configs`, `fish_audio`, `elevenlabs`, `custom_voice`).
* **GET /api/voices** (`?brandId=&brandAccountId=&includeGlobal=true`) -> Mengambil daftar profil suara beserta relasi Brand & Akun.
* **POST /api/voices** (`multipart/form-data` field `sample`) -> Mengolah sampel audio lewat FFmpeg mastering (`masterVoiceSample`), opsional auto-transkrip Whisper, & menyimpan profil suara baru.
* **PUT /api/voices/:voiceId** & **DELETE /api/voices/:voiceId** -> Memperbarui profil/mengganti sampel audio atau menghapus profil sekaligus membersihkan berkas WAV dari disk.
* **GET /api/voices/:voiceId/sample** & **POST /api/voices/:voiceId/preview** -> Memutar master sampel audio & menjalankan uji coba sintesis kloning 1 kalimat.

---

### 9. STRUKTUR DATABASE (MySQL)
Skema relasional database MySQL menggunakan nama `cliper` terhubung via `mysql2/promise` connection pool.

#### 9.1. Tabel `user_tokens` (Penyimpanan Token OAuth Pihak Ketiga)
* `id` INT AUTO_INCREMENT PRIMARY KEY
* `user_session_id` VARCHAR(100) NOT NULL (Penanda sesi pengguna)
* `google_refresh_token` TEXT DEFAULT NULL (Terenkripsi AES-256)
* `tiktok_refresh_token` TEXT DEFAULT NULL (Terenkripsi AES-256)
* `updated_at` DATETIME

#### 9.2. Tabel `jobs` (Status Kerja)
* `id` VARCHAR(36) PRIMARY KEY (UUID)
* `type` ENUM('youtube', 'upload', 'essay', 'studio')
* `source_url` TEXT
* `aspect_ratio` VARCHAR(10) DEFAULT '9:16'
* `clip_count` INT DEFAULT 5
* `use_subtitle` TINYINT(1) DEFAULT 1
* `deepseek_model` VARCHAR(50) DEFAULT 'deepseek-v4-flash'
* `target_duration` VARCHAR(20) DEFAULT '30-60s'
* `video_quality` VARCHAR(10) DEFAULT '720p'
* `subtitle_style` VARCHAR(50) DEFAULT 'tiktok-yellow'
* `thumbnail_style` VARCHAR(50) DEFAULT 'glass-dark'
* `reframe_mode` VARCHAR(20) DEFAULT 'blur+face' (Nilai: `'blur'` = blur background + center-crop statis; `'face'` = face-tracked crop tanpa blur; `'blur+face'` = komposisi blur background + face-tracked crop gabungan)
* `user_prompt` TEXT DEFAULT NULL
* `transcription_engine` VARCHAR(20) DEFAULT 'openai' (Opsi: 'openai' atau 'groq')
* `use_cover_intro` TINYINT(1) DEFAULT 0 (Opsi untuk menyertakan cover intro & voice over)
* `cover_intro_duration` INT DEFAULT 3 (Durasi dasar cover intro, rentang 3 s.d. 5 detik)
* `tts_engine` VARCHAR(20) DEFAULT 'edge' (Opsi: 'edge', 'openai', atau 'google')
* `brand_id` VARCHAR(36) DEFAULT NULL (Relasi opsional ke `brands.id`, diindeks `idx_jobs_brand_id`)
* `product_id` VARCHAR(36) DEFAULT NULL (Relasi opsional ke `brand_products.id`)
* `style_id` VARCHAR(64) DEFAULT NULL (Relasi ke `video_styles.id`)
* `engine_provider` VARCHAR(50) DEFAULT 'local_ffmpeg'
* `engine_model` VARCHAR(150) DEFAULT NULL
* `render_mode` VARCHAR(30) DEFAULT 'scene_based'
* `duration_preset` VARCHAR(20) DEFAULT '30-60s'
* `use_native_audio` TINYINT(1) DEFAULT 0
* `studio_title` VARCHAR(255) DEFAULT NULL
* `attached_asset_ids_json` JSON DEFAULT NULL (Daftar ID aset PDF/TXT/Gambar/B-Roll terlampir untuk proyek Studio)
* `status` ENUM('pending', 'downloading', 'extracting', 'transcribing', 'analyzing', 'generating_script', 'draft_storyboard', 'generating_images', 'rendering', 'complete', 'failed')
* `created_at` & `updated_at` DATETIME

#### 9.3. Tabel `clips` (Hasil Potongan & Status Publikasi)
* `id` INT AUTO_INCREMENT PRIMARY KEY
* `job_id` VARCHAR(36) FOREIGN KEY REFERENCES jobs(id) ON DELETE CASCADE
* `clip_index` INT
* `start_time` & `end_time` VARCHAR(10)
* `headline` TEXT (Judul dari DeepSeek)
* `score` DECIMAL(3,1) (Skor kelayakan viral dari DeepSeek)
* `reason` TEXT (Alasan pemilihan segmen dari DeepSeek)
* `video_path` & `thumbnail_path` TEXT
* `youtube_title` VARCHAR(255)
* `youtube_description` TEXT
* `tiktok_caption` TEXT
* `recommended_cover_time` VARCHAR(255)
* `cta_text` TEXT
* `youtube_upload_status` ENUM('idle', 'processing', 'success', 'failed') DEFAULT 'idle'
* `tiktok_upload_status` ENUM('idle', 'processing', 'success', 'failed') DEFAULT 'idle'
* `youtube_video_id_callback` VARCHAR(100) DEFAULT NULL
* `tiktok_video_id_callback` VARCHAR(100) DEFAULT NULL
* `created_at` DATETIME

#### 9.4. Tabel `brands` (Workspace / Brand / Persona Kit)
* `id` VARCHAR(36) PRIMARY KEY (UUID)
* `name` VARCHAR(150) NOT NULL
* `brand_type` ENUM('content', 'store', 'hybrid') NOT NULL DEFAULT 'content'
* `niche` VARCHAR(150) DEFAULT NULL
* `persona_description` TEXT DEFAULT NULL
* `tone_of_voice` VARCHAR(100) DEFAULT 'informatif'
* `logo_path` TEXT DEFAULT NULL
* `default_cta` TEXT DEFAULT NULL
* `default_subtitle_style` VARCHAR(50) DEFAULT 'tiktok-yellow'
* `created_at` & `updated_at` DATETIME

#### 9.5. Tabel `brand_accounts` (Multi-Akun Media Sosial & Marketplace per Workspace)
* `id` VARCHAR(36) PRIMARY KEY (UUID)
* `brand_id` VARCHAR(36) NOT NULL FOREIGN KEY REFERENCES brands(id) ON DELETE CASCADE
* `platform` VARCHAR(30) NOT NULL (`youtube`, `tiktok`, `instagram`, `facebook`, `x`, `threads`, `linkedin`, `shopee`, `tokopedia`, `tiktok_shop`, `other`)
* `account_name` VARCHAR(150) NOT NULL
* `account_handle` VARCHAR(150) DEFAULT NULL
* `account_type` ENUM('social', 'marketplace') NOT NULL DEFAULT 'social'
* `encrypted_access_token` TEXT DEFAULT NULL (Terenkripsi AES-256-GCM)
* `encrypted_refresh_token` TEXT DEFAULT NULL (Terenkripsi AES-256-GCM)
* `token_expires_at` DATETIME DEFAULT NULL
* `metadata_json` JSON DEFAULT NULL
* `status` ENUM('connected', 'disconnected', 'manual', 'expired') NOT NULL DEFAULT 'manual'
* `created_at` & `updated_at` DATETIME

#### 9.6. Tabel `brand_products` (Katalog Produk & Multi-Aset untuk Tipe `store`/`hybrid`)
* `id` VARCHAR(36) PRIMARY KEY (UUID)
* `brand_id` VARCHAR(36) NOT NULL FOREIGN KEY REFERENCES brands(id) ON DELETE CASCADE
* `name` VARCHAR(200) NOT NULL
* `description` TEXT DEFAULT NULL
* `price` DECIMAL(15,2) DEFAULT NULL
* `promo_price` DECIMAL(15,2) DEFAULT NULL
* `product_url` TEXT DEFAULT NULL
* `affiliate_url` TEXT DEFAULT NULL
* `marketplace` VARCHAR(50) DEFAULT 'shopee'
* `assets_json` JSON DEFAULT NULL (Array metadata berkas foto/PDF/video produk)
* `created_at` & `updated_at` DATETIME

#### 9.7. Tabel `video_styles` (Katalog Style Video Engine-Ready)
* `id` VARCHAR(64) PRIMARY KEY
* `name` VARCHAR(150) NOT NULL
* `category` ENUM('affiliate', 'shorts', 'youtube_long', 'explainer', 'listicle', 'ugc', 'carousel') NOT NULL DEFAULT 'shorts'
* `description` TEXT DEFAULT NULL
* `aspect_ratio` VARCHAR(10) NOT NULL DEFAULT '9:16'
* `duration_preset` VARCHAR(20) NOT NULL DEFAULT '30-60s'
* `render_mode` ENUM('scene_based', 'turnkey_full_video') NOT NULL DEFAULT 'scene_based'
* `default_engine` VARCHAR(50) NOT NULL DEFAULT 'local_ffmpeg'
* `default_model` VARCHAR(150) DEFAULT NULL
* `supported_engines_json` JSON DEFAULT NULL
* `script_prompt_template` TEXT DEFAULT NULL
* `visual_prompt_style` TEXT DEFAULT NULL
* `engine_config_json` JSON DEFAULT NULL
* `preview_video_path` TEXT DEFAULT NULL
* `preview_thumbnail_path` TEXT DEFAULT NULL
* `is_system` TINYINT(1) NOT NULL DEFAULT 0
* `created_at` & `updated_at` DATETIME

#### 9.8. Tabel `video_engine_configs` (Konfigurasi & API Key Engine Pihak Ketiga)
* `provider` VARCHAR(50) PRIMARY KEY (`local_ffmpeg`, `fal`, `gateway`, `replicate`, `heygen`, `creatify`)
* `display_name` VARCHAR(100) NOT NULL
* `encrypted_api_key` TEXT DEFAULT NULL (Terenkripsi AES-256-GCM)
* `base_url` VARCHAR(255) DEFAULT NULL
* `default_model` VARCHAR(150) DEFAULT NULL
* `extra_config_json` JSON DEFAULT NULL
* `is_enabled` TINYINT(1) NOT NULL DEFAULT 1
* `updated_at` DATETIME

#### 9.9. Tabel `studio_scenes` (Adegan Storyboard AI Video Studio)
* `id` VARCHAR(36) PRIMARY KEY (UUID)
* `job_id` VARCHAR(36) NOT NULL FOREIGN KEY REFERENCES jobs(id) ON DELETE CASCADE (diindeks `idx_studio_scenes_job`)
* `scene_index` INT NOT NULL
* `headline_overlay` VARCHAR(255) DEFAULT NULL
* `narration_text` TEXT NOT NULL
* `media_type` ENUM('image', 'video') NOT NULL DEFAULT 'image'
* `visual_source` ENUM('ai_image', 'ai_video', 'product_asset', 'workspace_asset', 'stock_media', 'custom') NOT NULL DEFAULT 'ai_image'
* `visual_prompt` TEXT DEFAULT NULL
* `motion_prompt` VARCHAR(255) DEFAULT NULL
* `product_asset_id` VARCHAR(64) DEFAULT NULL
* `workspace_asset_id` VARCHAR(64) DEFAULT NULL (Relasi ke `assets.id`)
* `asset_page_index` INT DEFAULT NULL (Index halaman slide PDF 0-based jika `workspace_asset` bertipe `pdf`)
* `trim_start_sec` DECIMAL(8,2) DEFAULT 0.00 (Offset awal detik pemotongan untuk klip B-Roll video)
* `stock_media_url` TEXT DEFAULT NULL
* `engine_provider` VARCHAR(50) DEFAULT NULL
* `engine_model` VARCHAR(150) DEFAULT NULL
* `external_job_id` VARCHAR(150) DEFAULT NULL
* `asset_path` TEXT DEFAULT NULL
* `duration_sec` DECIMAL(6,2) DEFAULT 5.00
* `status` ENUM('draft', 'generating', 'ready', 'failed') NOT NULL DEFAULT 'draft'
* `created_at` & `updated_at` DATETIME

#### 9.10. Tabel `content_posts` (Proyek Post & Carousel Studio)
* `id` VARCHAR(36) PRIMARY KEY (UUID)
* `brand_id` VARCHAR(36) DEFAULT NULL (diindeks `idx_content_posts_brand`)
* `product_id` VARCHAR(36) DEFAULT NULL
* `source_job_id` VARCHAR(36) DEFAULT NULL (Referensi opsional ke `jobs.id` hasil konversi 1-Topic Multi-Format)
* `attached_asset_ids_json` JSON DEFAULT NULL (Daftar ID aset dokumen/gambar terlampir)
* `title` VARCHAR(255) NOT NULL
* `prompt` TEXT NOT NULL
* `format` ENUM('single_image', 'carousel') NOT NULL DEFAULT 'carousel'
* `aspect_ratio` VARCHAR(10) NOT NULL DEFAULT '4:5'
* `design_theme` VARCHAR(40) NOT NULL DEFAULT 'edu_dark'
* `slide_count` INT NOT NULL DEFAULT 5
* `slides_json` JSON DEFAULT NULL
* `captions_json` JSON DEFAULT NULL
* `status` ENUM('draft', 'rendering', 'complete', 'failed') NOT NULL DEFAULT 'draft'
* `error_message` TEXT DEFAULT NULL
* `created_at` & `updated_at` DATETIME

#### 9.11. Tabel `assets` (Pustaka Aset Universal Multi-Format)
* `id` VARCHAR(36) PRIMARY KEY (UUID)
* `brand_id` VARCHAR(36) DEFAULT NULL (diindeks `idx_assets_brand`)
* `job_id` VARCHAR(36) DEFAULT NULL
* `post_id` VARCHAR(36) DEFAULT NULL
* `type` ENUM('image', 'pdf', 'text', 'video', 'audio') NOT NULL (diindeks `idx_assets_type`)
* `original_name` VARCHAR(255) NOT NULL
* `mime_type` VARCHAR(100) DEFAULT NULL
* `file_size` BIGINT NOT NULL DEFAULT 0
* `file_path` TEXT NOT NULL
* `thumbnail_path` TEXT DEFAULT NULL
* `extracted_text` LONGTEXT DEFAULT NULL (Teks hasil ekstraksi PDF via `pdfjs-dist` / berkas `.txt`/`.md`)
* `extracted_pages_json` JSON DEFAULT NULL (Array teks & jalur gambar slide `.jpg` per halaman PDF)
* `duration_sec` DECIMAL(8,2) DEFAULT NULL (Durasi video B-Roll / audio via `ffprobe`)
* `metadata_json` JSON DEFAULT NULL
* `created_at` & `updated_at` DATETIME

#### 9.12. Tabel `publish_schedules` (Antrean Kalender & Publikasi Omnichannel)
* `id` VARCHAR(36) PRIMARY KEY (UUID)
* `brand_id`, `clip_id`, `post_id`, `brand_account_id` (Relasi konten & akun target)
* `content_type` ENUM('clip', 'post') DEFAULT 'clip'
* `platform` VARCHAR(30) & `publisher_channel` ENUM('direct_api', 'meta_api', 'aggregator', 'webhook', 'assisted_pack')
* `title`, `caption`, `product_link`, `privacy_status`
* `use_hash_variation` TINYINT(1) DEFAULT 0 & `variant_media_path` TEXT DEFAULT NULL
* `scheduled_at` DATETIME (diindeks `idx_pub_sched_due` & `idx_pub_sched_brand`)
* `status` ENUM('scheduled', 'processing', 'published', 'assisted_ready', 'failed', 'cancelled')
* `retry_count`, `max_retries`, `error_log`, `published_url`, `external_post_id`, `metadata_json` JSON
* `created_at` & `updated_at` DATETIME

#### 9.13. Tabel `publisher_integrations` (Konfigurasi Kanal Omnichannel Terenkripsi)
* `provider` VARCHAR(50) PRIMARY KEY (`webhook`, `aggregator`, `meta`, `telegram`, `public_host`)
* `display_name` VARCHAR(120) NOT NULL
* `encrypted_api_key` TEXT DEFAULT NULL (Terenkripsi AES-256-GCM)
* `endpoint_url` TEXT DEFAULT NULL
* `extra_config_json` JSON DEFAULT NULL (`igUserId`, `fbPageId`, `chatId`, dll.)
* `is_enabled` TINYINT(1) NOT NULL DEFAULT 1
* `updated_at` DATETIME

#### 9.14. Tabel `voice_profiles` (Pustaka Sampel Suara Per Brand/Akun)
* `id` VARCHAR(36) PRIMARY KEY (UUID)
* `brand_id` VARCHAR(36) DEFAULT NULL & `brand_account_id` VARCHAR(36) DEFAULT NULL (diindeks `idx_voice_profiles_brand`)
* `name` VARCHAR(120) NOT NULL, `description`, `gender` ENUM('male', 'female', 'neutral'), `language` VARCHAR(15)
* `provider` VARCHAR(30) DEFAULT 'fal' & `model_id` VARCHAR(120) DEFAULT 'fal-ai/minimax/speech-02-hd'
* `cleaned_sample_path` TEXT NOT NULL, `sample_duration_sec` DECIMAL(8,2), `reference_text` TEXT
* `provider_voice_ids_json` JSON (cache remote voice/embedding ID), `settings_json` JSON (`speed`, `emotion`), `is_default` TINYINT(1), `consent_confirmed` TINYINT(1)
* *(Relasi pada `jobs`: kolom opsional `voice_profile_id` VARCHAR(36) DEFAULT NULL)*

#### 9.15. Tabel `voice_provider_configs` (Konfigurasi Provider Suara Opsional)
* `provider` VARCHAR(50) PRIMARY KEY (`fish_audio`, `elevenlabs`, `custom_voice`; sedangkan `fal` membaca `video_engine_configs`)
* `display_name` VARCHAR(120) NOT NULL
* `encrypted_api_key` TEXT DEFAULT NULL (Terenkripsi AES-256-GCM)
* `base_url` TEXT, `default_model` VARCHAR(120), `is_enabled` TINYINT(1), `updated_at` DATETIME

---

### 10. STRUKTUR DIREKTORI BACKEND
```text
cliper-backend/
├── src/
│   ├── db/          └── index.js (Koneksi Pool MySQL & Skema Tabel)
│   ├── middleware/  └── upload.js (Multer Engine: Video, Brand Logo, Product Assets, Style Previews, Workspace Assets, Publish Variants, Voice Samples)
│   ├── routes/      └── process.js, jobs.js, testKey.js, cookies.js, auth.js, publish.js, brands.js, styles.js, engines.js, studio.js, posts.js, assets.js, schedules.js, voices.js
│   ├── services/
│   │   ├── engines/    └── registry.js, pricing.js, utils.js, local_ffmpeg_adapter.js, fal_adapter.js, replicate_adapter.js, gateway_adapter.js, turnkey_adapters.js, cloud_render_adapter.js, index.js
│   │   ├── publishers/ └── meta_publisher.js, aggregator_webhook_publisher.js, assisted_pack_publisher.js, index.js
│   │   └── youtube.js, transcription.js, analyzer.js, renderer.js, pipeline.js, essay_pipeline.js, studio_pipeline.js, post_studio.js, asset_processor.js, stock_media.js, style_seeder.js, anti_shadowban.js, scheduler.js, voice_cloning.js, tts.js, image_gen.js, scene_detector.js, face_detector.py, encryption.js, cleanup.js, uploader.js
│   └── index.js     (Express Server Entry & Scheduler Boot)
└── uploads/
    ├── raw_videos/, audios/, backsounds/, clips/, thumbnails/, subtitles/, style_previews/, posts/, publish_variants/, voice_samples/
    ├── assets/ (thumbs/, pages/)
    └── brands/
        ├── logos/
        └── products/
```

---

### 11. INSTALASI & DEPLOY (UBUNTU & WINDOWS)

#### 11.1. Prasyarat Sistem & Ketergantungan OS
| Dependency | Minimal Versi | Fungsi Utama dalam Sistem |
|---|---|---|
| Node.js | 18.x | Runtime environment backend Express.js & frontend React.js |
| MySQL | 8.0 | Sistem database relasional untuk menyimpan data jobs & clips |
| FFmpeg | 5.x | Loudness norm, ekstrak audio, fast-slicing, kalibrasi waktu, dan rendering akhir |
| yt-dlp | latest | Utility CLI untuk mengunduh stream video langsung dari YouTube |
| PySceneDetect | 0.6+ | Utility CLI untuk mendeteksi perubahan adegan visual (scene cut) secara presisi |

#### 11.2. Panduan Instalasi di Server Linux (Ubuntu 22.04 LTS)
```bash
# 1. Perbarui repositori paket sistem
sudo apt update && sudo apt upgrade -y

# 2. Instalasi Node.js (via NodeSource Setup)
curl -fsSL [https://deb.nodesource.com/setup_22.x](https://deb.nodesource.com/setup_22.x) | sudo -E bash -
sudo apt install -y nodejs

# 3. Instalasi dan Setup Database MySQL Server
sudo apt install -y mysql-server
sudo mysql_secure_installation
sudo mysql -e "CREATE DATABASE cliper CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci"

# 4. Instalasi Tool Media FFmpeg & yt-dlp
sudo apt install -y ffmpeg yt-dlp

# 5. Instalasi Python Pip & PySceneDetect CLI
sudo apt install -y python3-pip
pip3 install scenedetect[opencv]

# 6. Setup Proyek Backend & Jalankan Dev Mode
git clone <repo-url> cliper-system
cd cliper-system/cliper-backend
cp .env.example .env
nano .env                 # Konfigurasikan DB_USER, DB_PASSWORD, dan API Keys
npm install
npm run dev

# 7. Deployment Produksi dengan PM2 & Nginx Virtual Host
sudo npm install -g pm2
pm2 start src/index.js --name cliper-api
pm2 save

sudo apt install -y nginx
sudo tee /etc/nginx/sites-available/cliper > /dev/null << 'EOF'
server {
    listen 80;
    server_name domain-anda.com;
    root /var/www/cliper/dist;
    index index.html;

    location /api {
        proxy_pass http://localhost:3001;
        proxy_http_version 1.1;
        proxy_set_header Upgrade $http_upgrade;
        proxy_set_header Connection 'upgrade';
        proxy_set_header Host $host;
        proxy_set_header X-Real-IP $remote_addr;
        client_max_body_size 500M;
    }

    location / {
        try_files $uri $uri/ /index.html;
    }
}
EOF
sudo ln -s /etc/nginx/sites-available/cliper /etc/nginx/sites-enabled/
sudo nginx -t && sudo systemctl restart nginx

# 1. Instalasi seluruh dependensi dasar via winget
winget install OpenJS.NodeJS.LTS
winget install MySQL.Server
winget install FFmpeg
winget install yt-dlp
winget install Git.Git

# 2. Instalasi PySceneDetect via Python pip Windows
pip install scenedetect[opencv]

# 3. Setup Skema Basis Data di MySQL Lokal
mysql -u root -e "CREATE DATABASE cliper CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci"

# 4. Kloning dan Jalankan Proyek Backend
git clone <repo-url> cliper-system
cd cliper-system/cliper-backend
copy .env.example .env
# Edit .env - sesuaikan konfigurasi kredensial lokal Anda
npm install
npm run dev

---

### KOTAK 2: KHUSUS POIN 12 (Environment Variables)

```markdown
---

### 12. ENVIRONMENT VARIABLES (.env)

Berikut adalah daftar variabel lingkungan yang wajib dikonfigurasi di dalam file `.env` pada direktori root `cliper-backend/` untuk mendukung integrasi database, batas komputasi, dan modul penyiaran otomatis OAuth2:

| Variabel | Nilai Default / Contoh | Deskripsi Fungsional Lingkungan |
|---|---|---|
| `PORT` | `3001` | Port lokal tempat server backend Express.js berjalan |
| `DB_HOST` | `localhost` | Alamat host atau IP server tempat database MySQL berada |
| `DB_PORT` | `3306` | Port standar untuk melakukan jabat tangan koneksi ke MySQL |
| `DB_USER` | `root` | Username autentikasi yang memegang hak akses database |
| `DB_PASSWORD` | `(kosong)` | Kata sandi rahasia user database MySQL Anda |
| `DB_NAME` | `cliper` | Nama schema basis data relasional untuk sistem aplikasi |
| `UPLOAD_DIR` | `./uploads` | Jalur direktori lokal sebagai repositori penyimpanan file media |
| `MAX_FILE_SIZE` | `524288000` | Batas maksimum upload multer (500 MB dalam satuan bytes) |
| `CLEANUP_INTERVAL` | `0 */6 * * *` | Ekspresi cron node-cron untuk jadwal pembersihan sampah otomatis (Setiap 6 Jam) |
| `GOOGLE_CLIENT_ID` | `apps.googleusercontent.com` | ID Klien OAuth yang didapatkan dari Google Cloud Console |
| `GOOGLE_CLIENT_SECRET`| `GOCSPX-secret` | Kunci Rahasia Klien OAuth dari Google Cloud Console |
| `GOOGLE_REDIRECT_URI` | `http://localhost:3001/api/auth/google/callback` | Tautan Callback resmi penangkap token dari API Google |
| `TIKTOK_CLIENT_KEY` | `aw_client_key` | Kunci Klien Aplikasi dari TikTok Developer Portal |
| `TIKTOK_CLIENT_SECRET`| `secret_key` | Rahasia Klien Aplikasi dari TikTok Developer Portal |
| `TIKTOK_REDIRECT_URI` | `http://localhost:3001/api/auth/tiktok/callback` | Tautan Callback resmi penangkap token dari API TikTok |
| `ENCRYPTION_KEY` | `secret_key_32_characters_long` | Kunci konstan 32 karakter untuk enkripsi AES