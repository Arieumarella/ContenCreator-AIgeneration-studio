# ROADMAP PENGEMBANGAN — CLIPER AI VIDEO STUDIO

> **Tujuan Dokumen:** Menjadi *single source of truth* (panduan utama) agar pengembangan sistem bisa dilanjutkan kapan saja tanpa kehilangan konteks, lengkap dengan status implementasi aktual (`[x]` = sudah ada, `[ ]` = belum/rencana) serta catatan keputusan teknis penting.
>
> **Terakhir diperbarui:** 2026-12-01

---

## 1. VISI SISTEM
Mengubah **Cliper System** (yang awalnya berfokus pada *Auto-Clipping* & *Video Esai*) menjadi **AI Content & Video Studio + Omnichannel Brand/Persona Management**:
1. **Workspace / Brand / Persona Ecosystem (Multi-Identitas):** Mengelompokkan identitas (*brand kit*, gaya bahasa, pengetahuan/niche) dan banyak akun media sosial berdasarkan **Entitas / Workspace** — baik untuk:
   - **Content / Persona / Edukasi** *(contoh: "Lentera" — membahas hukum fisika, tidak jualan, fokus manajemen konten multi-format & multi-platform)*,
   - **Store / Affiliate / Commerce** *(contoh: "Toko Sepatu" — punya katalog produk, link affiliate, akun marketplace & akun medsos)*, maupun
   - **Hybrid** *(kombinasi konten & promosi)*.
2. **AI Multi-Format Content & Video Studio (Multi-Engine & Multi-Asset):** Menghasilkan tidak hanya **Video** (Short-form & Long-form via FFmpeg lokal maupun API Video Pihak Ketiga), tetapi juga **Konten Gambar / Carousel / Infografis + Narasi/Caption** dari bahan multi-aset (gambar, PDF, klip mentah, atau prompt) dengan **Style Library + Preview**.
3. **Omnichannel Content Management & Auto-Posting:** Publikasi terkelompok per Workspace/Brand ke banyak platform (YouTube, TikTok, IG, FB, X, Threads, dll.) dengan penyesuaian format & narasi tiap platform, variasi anti-duplikat, dan penjadwalan otomatis.

---

## 2. STATUS IMPLEMENTASI SAAT INI (BASELINE)

### A. Fondasi & Infrastruktur
- [x] Monorepo dev runner (`concurrently` backend + frontend di `package.json`)
- [x] Backend Express 5 + MySQL (`mysql2/promise` pool + auto-migration sederhana di `cliper-backend/src/db/index.js`)
- [x] Frontend React 19 + Vite 8 + TailwindCSS v4 + React Router v7
- [x] Manajemen API Key client-side (`localStorage` + custom header `x-*-api-key` + endpoint `/api/test-key/*`)
- [x] Pembersihan file otomatis terjadwal (`node-cron` di `cliper-backend/src/services/cleanup.js`)
- [x] Riwayat sesi pekerjaan + Hard Delete sesi & file fisik (`GET/DELETE /api/jobs`)

### B. Modul 1: Video Clipper (Repurpose Konten)
- [x] Input link YouTube (`yt-dlp` + dukungan cookies) & upload video lokal (`multer`)
- [x] Normalisasi audio (`loudnorm`), audio chunking 10 menit, transkripsi word-level (OpenAI Whisper & Groq)
- [x] Analisis segmen viral & copywriting otomatis (DeepSeek + User Filter Priority)
- [x] Deteksi *scene-cut* multi-pass (PySceneDetect) & fast slicing (`-c copy`)
- [x] Reframing 9:16 (`blur`, `face` via Python OpenCV, `blur+face`)
- [x] Subtitle karaoke `.ass` (6 preset), Title Card overlay, CTA overlay
- [x] Cover Intro + Voice Over TTS (Edge TTS gratis, OpenAI TTS, Google Cloud TTS)

### C. Modul 2: Video Esai & Animasi (Cikal Bakal Studio)
- [x] Pipeline dasar esai 10+ menit dari prompt teks (`cliper-backend/src/services/essay_pipeline.js`)
- [x] Scriptwriting multi-segmen (DeepSeek) + TTS per segmen + visual fallback (DALL-E → LoremFlickr → Picsum → Sharp SVG)
- [x] Penggabungan segmen FFmpeg + transkripsi ulang + subtitle karaoke + backsound

### D. Integrasi & Auto-Upload (Multi-Akun & Legacy Compatible)
- [x] OAuth2 Google (YouTube) & TikTok (`cliper-backend/src/routes/auth.js`) dengan dukungan multi-akun per Workspace (`brand_accounts`) & fallback `user_tokens`
- [x] Enkripsi token AES-256-GCM (`cliper-backend/src/services/encryption.js`)
- [x] Auto-upload klip ke YouTube Shorts & TikTok + tracking progress & riwayat (`cliper-backend/src/services/uploader.js`, mendukung `brandAccountId` & `brand_id`)

### E. Ekosistem Workspace / Brand / Persona (Fase 1 — Selesai)
- [x] Skema database `brands`, `brand_accounts`, `brand_products`, serta `jobs.brand_id` & `jobs.product_id`
- [x] REST API lengkap `/api/brands`, `/api/brands/:id/accounts`, `/api/brands/:id/products` + upload logo & multi-aset produk (foto/PDF/video)
- [x] UI Workspace Switcher di Header, filter sesi di Dashboard, halaman `/workspace` adaptif (`content` / `store` / `hybrid`), dan integrasi multi-akun di `/integrasi`

### F. Style Library & Multi-Engine AI Video Integrations (Fase 2 Sprint 2.1 — Selesai)
- [x] Skema database `video_styles` (engine-ready: `render_mode`, `default_engine`, `default_model`, `supported_engines_json`, `engine_config_json`) & `video_engine_configs` (API key terenkripsi AES-256-GCM)
- [x] Adapter Engine Layer (`cliper-backend/src/services/engines/`): `local_ffmpeg`, `fal` (**Seedance 2.5**, Kling, Veo 3, Hailuo, Wan 2.2, MAGI-2), `gateway` (**MAGI-2**, **Seedance 2.5**, EvoLink/Sand.ai/Kie.ai/Custom), `replicate`, `heygen`, & `creatify`
- [x] Seeder 8 preset style sistem + generator video preview otomatis (`style_seeder.js` via Sharp + FFmpeg `zoompan`)
- [x] REST API `/api/styles/*` & `/api/engines/*` + UI Galeri Style (`/styles`) dengan hover auto-play preview & halaman integrasi mesin AI Video (`/styles?tab=engines`)

### G. AI Video Studio & Storyboard Editor (Fase 2 Sprint 2.2 — Selesai)
- [x] Skema database `studio_scenes` + perluasan kolom `jobs` (`type='studio'`, `status='draft_storyboard'`, `style_id`, `engine_provider`, `engine_model`, `render_mode`, `duration_preset`, `use_native_audio`, `studio_title`)
- [x] Pipeline Multi-Engine (`cliper-backend/src/services/studio_pipeline.js`) + REST API `/api/studio/*` (storyboard generator, scene editor, upfront engine API key guard, render runner)
- [x] Upgrade renderer lokal (durasi fleksibel Short/Medium/Long, Ken Burns `zoompan`, transisi `xfade`, Sharp watermark logo, badge harga affiliate, badge countdown listicle, fallback subtitle estimasi kata) + eksekusi adapter AI pihak ketiga
- [x] UI Dashboard **AI Video Studio** (`StudioInputPanel.jsx` + `StoryboardEditor.jsx` + `ProcessingStatus.jsx`) terhubung ke Workspace, Produk Katalog, Style Library, dan ResultPanel/Auto-Publish

### H. Post & Carousel Studio (Fase 2 Sprint 2.3 — Selesai)
- [x] Skema database `content_posts` + service desain grafis Sharp (`cliper-backend/src/services/post_studio.js`) + REST API `/api/posts/*`
- [x] Generator **Single Image / Carousel (3–7 Slide)** dalam rasio `4:5`, `1:1`, `16:9` dengan 4 tema grafis (*Edu Dark / Lentera*, *Clean Editorial*, *Shopee Promo*, *Bold Highlight*), dukungan foto produk katalog, logo brand, & harga promo
- [x] Generator **Narasi / Caption Multi-Platform** adaptif (Instagram/Facebook, X/Threads, YouTube Community/LinkedIn) + fitur **1-Klik Copy**
- [x] UI Tab ke-3 Dashboard **Post & Carousel** (`PostInputPanel.jsx` + `PostEditorView.jsx`) & konversi **1-Topic Multi-Format** langsung dari Storyboard Video Studio

### I. Multi-Asset Input, PDF Grounding, B-Roll Trim & Stock Media HD (Fase 3 — Selesai)
- [x] Skema database `assets` + perluasan `jobs.attached_asset_ids_json`, `content_posts.attached_asset_ids_json`, serta `studio_scenes` (`workspace_asset_id`, `asset_page_index`, `trim_start_sec`, `stock_media_url`)
- [x] Processor dokumen & media (`asset_processor.js`): ekstraksi teks multi-halaman PDF via `pdfjs-dist`, render halaman PDF ke gambar slide (`pdftoppm` / `PyMuPDF` / `Sharp` fallback otomatis), pembaca `.txt`/`.md`, thumbnail gambar, serta `ffprobe` durasi & thumbnail B-Roll video
- [x] Document Context Grounding ke DeepSeek di Video Studio & Post/Carousel Studio, dukungan slide PDF/Gambar/B-Roll `workspace_asset` di Storyboard & Post Editor lengkap dengan kontrol **Trim Start B-Roll (detik)** & **Pilih Halaman PDF**, serta forward *reference assets* ke MAGI-2 / Seedance 2.5
- [x] REST API `/api/assets/*` & `/api/assets/stock/*` (Pexels Stock HD terenkripsi AES-256-GCM + impor 1-klik) serta UI Tab **Pustaka Aset** di `/workspace` (berlaku untuk semua tipe workspace termasuk `content`), `AssetPickerBar.jsx`, & pembersihan file fisik otomatis saat hapus aset/workspace

### J. Multi-Engine Video Generation, Cloud Render & Cost Estimator (Fase 4 — Selesai)
- [x] Interface standar `generateVideo(provider, params)` -> `{ videoPath, duration, metadata }` di seluruh adapter (`local_ffmpeg_adapter.js`, `fal_adapter.js`, `gateway_adapter.js`, `replicate_adapter.js`, `turnkey_adapters.js`, `cloud_render_adapter.js`)
- [x] Provider ke-7 `cloud_render` (**Creatomate Template JSON** & **Shotstack Timeline Edit API**), model tambahan **Runway Gen-3/4 Turbo I2V**, serta `extraConfig` lanjutan (HeyGen `avatarId`/`voiceId` & Creatomate `templateId` / Shotstack `stageUrl`)
- [x] Kalkulator Estimasi Biaya & Kredit (`pricing.js` + `POST /api/engines/estimate`) dengan komponen `EngineCostCard.jsx` (per-scene hybrid USD/IDR breakdown + saving tips)
- [x] Pemilih Tier Engine cepat (*Lokal Gratis / AI Motion / Avatar & Cloud*) di Studio Input serta kontrol **Override Engine & Model AI Video per Scene** di `StoryboardEditor.jsx` lengkap dengan *upfront API key guard* per scene

### K. Omnichannel Auto-Posting, Anti-Shadowban Engine & Auto-Scheduler (Fase 5 — Selesai)
- [x] Skema database `publish_schedules` & `publisher_integrations` (kredensial kanal publisher terenkripsi AES-256-GCM) serta folder `uploads/publish_variants/`
- [x] **Anti-Shadowban Engine (`anti_shadowban.js`):** generator variasi judul & caption unik per akun (`generateAccountVariations` via DeepSeek / deterministik offline), *staggered scheduling* (`computeStaggeredTimestamps` dengan jeda & jitter), serta modulasi pixel FFmpeg + metadata tag unik (`createLightVideoVariant` menghasilkan SHA-256 berbeda per akun lalu otomatis dibersihkan pasca kirim)
- [x] **Multi-Platform Publisher Adapters (`cliper-backend/src/services/publishers/`):**
  - `uploader.js` — upgrade `uploadToYouTube` (deteksi otomatis Shorts vs Long-form via `probeVideoMeta` + support custom caption/variant) & `uploadToTikTok` multi-akun (`brand_accounts`)
  - `meta_publisher.js` — Meta Graph API v21.0 untuk **Instagram** (Reels, Image, Carousel) & **Facebook** (Page Video/Photo) lengkap dengan guard Public HTTPS URL (`validatePublicHttpsUrl`)
  - `aggregator_webhook_publisher.js` — Unified Social Aggregator (Ayrshare/Late/Blotato) & Outbound Automation Webhook (`X-Cliper-Secret` untuk n8n/Make/Zapier ke X, Threads, LinkedIn)
  - `assisted_pack_publisher.js` — Paket Assisted Publish aman + Handoff Bot Telegram 1-klik untuk **Shopee Video**, **Tokopedia Play**, & **TikTok Shop**
- [x] **Content Calendar & Auto-Scheduler (`scheduler.js` + `routes/schedules.js` + UI):** worker `node-cron` per menit (`processDueSchedules`) dengan antrean terjadwal, retry backoff otomatis, trigger **Kirim Sekarang**, halaman `/kalender` (`PublishCalendar.jsx` + tab Pengaturan Kanal `/kalender?tab=integrations`), & modal `OmnichannelPublishModal.jsx` di `ResultPanel.jsx` maupun `PostEditorView.jsx`

---

## 3. KEPUTUSAN ARSITEKTUR & CATATAN REALITA TEKNIS (WAJIB DIINGAT)

1. **Multi-Account & Brand Refactoring adalah Fondasi Wajib:**
   Sebelum menambah banyak platform, penyimpanan token harus diubah dari `user_tokens` (1 kolom per platform) menjadi tabel relasional `brands` → `social_accounts` (1-to-many) agar 1 toko bisa menampung banyak akun TikTok, YouTube, IG, FB, dll.
2. **Anti-Duplicate / Anti-Shadowban untuk Multi-Akun:**
   Mem-posting 1 file video yang 100% identik secara bersamaan ke banyak akun medsos berisiko terkena *shadowban / 0 views / unoriginal content*. Sistem harus menerapkan:
   - *Staggered scheduling* (jeda waktu antar akun dalam 1 grup).
   - Variasi copywriting/caption/hashtag unik per akun via AI.
   - Opsional variasi ringan (re-encode metadata/hash, beda hook/warna subtitle).
3. **Realita Marketplace Indonesia (Shopee & Tokopedia):**
   Shopee Video dan Tokopedia Play **belum menyediakan Public API resmi** untuk auto-upload video affiliate langsung dari aplikasi pihak ketiga. Penggunaan bot/scraping tidak resmi berisiko membekukan akun toko utama.
   - **Solusi aman:** Pisahkan integrasi toko menjadi **Katalog Produk & Link Affiliate** (disimpan per brand) + **Assisted Publishing / Mobile Handoff** (paket video siap upload + caption + link produk dikirim via Telegram/WhatsApp Bot atau QR download ke HP), sambil memakai **Direct API / Aggregator API** untuk platform yang resmi mendukung.
4. **Adapter Pattern untuk Video Engine & Social Publisher:**
   - **Video Engine Adapter:** Memungkinkan perpindahan mulus antara `Local FFmpeg`, `AI Video API` (Fal.ai / Replicate: Kling, Veo, Runway, Wan, Hailuo), `AI Avatar/UGC API` (HeyGen, Creatify), atau `Cloud Renderer` (Creatomate/Shotstack).
   - **Publisher Adapter:** Mendukung *Direct OAuth API* (YouTube, TikTok, Meta IG/FB) sekaligus *Unified Social API / Webhook* (Ayrshare, Late, Blotato, n8n/Make).

---

## 4. RENCANA PENGEMBANGAN BERTAHAP (DEVELOPMENT ROADMAP)

### FASE 1 — Ekosistem Workspace / Brand / Persona & Multi-Akun (Fondasi Data) — ✅ SELESAI
> *Tujuan: Sistem mampu mengelompokkan identitas brand/persona (Brand Kit), akun medsos, serta (opsional untuk tipe toko/hybrid) katalog produk & akun marketplace berdasarkan Workspace.*

- [x] **Sprint 1.1 — Skema Database & Backend Workspace/Brand:**
  - [x] Tabel `brands` (`id`, `name`, `brand_type` [`content` | `store` | `hybrid`], `niche`, `persona_description`, `tone_of_voice`, `logo_path`, `default_cta`, `default_subtitle_style`, `created_at`) — *Brand/Persona Kit universal*
  - [x] Tabel `brand_accounts` (`id`, `brand_id`, `platform` [youtube/tiktok/instagram/facebook/x/threads/linkedin/shopee/tokopedia/tiktok_shop/other], `account_name`, `account_handle`, `account_type` [social/marketplace], `encrypted_access_token`, `encrypted_refresh_token`, `token_expires_at`, `metadata_json`, `status`)
  - [x] Tabel `brand_products` (`id`, `brand_id`, `name`, `description`, `price`, `promo_price`, `product_url`, `affiliate_url`, `marketplace`, `assets_json`) — *Aktif khusus untuk tipe `store` / `hybrid`*
  - [x] Tambah kolom `brand_id` & `product_id` pada tabel `jobs` (opsional/nullable agar backward-compatible dengan Clipper lama)
  - [x] CRUD `/api/brands` (kelola workspace/persona/toko + upload logo/watermark)
  - [x] CRUD `/api/brands/:id/products` (kelola katalog produk untuk tipe `store`/`hybrid`)
- [x] **Sprint 1.2 — Multi-Account OAuth & Frontend Workspace Switcher:**
  - [x] Upgrade `/api/auth/*` agar menautkan OAuth ke `brand_id` tertentu & mendukung banyak akun per platform (migrasi dari `user_tokens` dengan backward compatibility)
  - [x] Workspace/Brand Switcher di Header (misal pindah cepat antara *"Lentera — Fisika"* dan *"Toko Sepatu A"*) + integrasi filter Dashboard
  - [x] Halaman **Kelola Workspace / Brand Kit** (`/workspace`) dengan tampilan adaptif: menu Katalog Produk & Marketplace muncul otomatis jika tipe `store`/`hybrid`, tersembunyi jika murni `content`

---

### FASE 2 — Style Library + Multi-Engine AI Video Studio & Image/Carousel Post Studio — ✅ SELESAI
> *Tujuan: Mengubah modul Video Esai menjadi AI Content & Video Studio serbaguna (Short, Long, & Carousel) yang engine-ready untuk Local FFmpeg maupun API pihak ketiga (MAGI-2, Seedance 2.5, Fal.ai, Replicate, HeyGen, Creatify).*

- [x] **Sprint 2.1 — Engine-Ready Style Library, Auto Video Preview & Integrasi Multi-Engine AI Video:**
  - [x] Tabel `video_styles` (menyimpan `render_mode` [`scene_based` | `turnkey_full_video`], `default_engine`, `default_model`, `supported_engines_json`, `engine_config_json`) & tabel `video_engine_configs` (API key terenkripsi AES-256-GCM)
  - [x] Fondasi Engine Adapter (`cliper-backend/src/services/engines/`): `local_ffmpeg`, `fal` (**Seedance 2.5**, Kling, Veo 3, Hailuo, Wan 2.2, MAGI-2), `gateway` (**MAGI-2** 480B, **Seedance 2.5** via EvoLink/Sand.ai/Custom), `replicate`, `heygen`, & `creatify`
  - [x] Seeder 8 preset style sistem + generator video preview 5 detik otomatis (Sharp + FFmpeg) + upload custom preview video
  - [x] REST API `/api/styles` (CRUD + regenerate preview + filter) & `/api/engines` (konfigurasi, mask key, & test koneksi)
  - [x] UI Galeri Style (`/styles`) dengan hover auto-play preview video, filter kategori/rasio, modal detail, custom style builder, & tab Integrasi Mesin AI Video (`/styles?tab=engines`)
- [x] **Sprint 2.2 — AI Video Studio + Storyboard Editor + Eksekusi Engine (`studio_pipeline.js`):**
  - [x] Tabel `studio_scenes` (`id`, `job_id`, `scene_index`, `narration_text`, `media_type` [`image`|`video`], `visual_source`, `visual_prompt`, `motion_prompt`, `engine_provider`, `external_job_id`, `asset_path`, `duration_sec`)
  - [x] Mode Storyboard (Generate Naskah + Scene → Edit/Regenerate per scene dengan konteks Brand Kit & Produk → Render Video) + opsi Auto-Pilot
  - [x] Durasi fleksibel (Short 15–60s, Medium 1–3m, Long 5–15m) + upgrade FFmpeg (`zoompan` Ken Burns, `xfade` transitions, watermark Brand Logo, badge harga/diskon affiliate)
  - [x] Eksekusi adapter Engine pihak ketiga (`fal`, `gateway` MAGI-2/Seedance 2.5, `replicate`, `heygen`, `creatify`) langsung dari pipeline Studio (termasuk konversi foto produk lokal ke Base64 Data URI untuk Image-to-Video)
- [x] **Sprint 2.3 — Image / Carousel & Narrative Post Studio (Non-Video Content Management):**
  - [x] Generator postingan **Single Image / Multi-Slide Carousel + Narasi** (IG Feed/Carousel, FB, X/Threads, LinkedIn, YouTube Community) menggunakan AI Image / Tema Grafis + layout tipografi `sharp` (`1080x1350`, `1080x1080`, `1280x720`) + copywriting DeepSeek
  - [x] Fitur *1-Topic Multi-Format*: dari 1 ide/storyboard Video Studio, langsung konversi 1-klik menjadi versi Carousel Gambar + Narasi di tab **Post & Carousel**

---

### FASE 3 — Multi-Asset Input (Gambar, PDF, Klip Mentah, Produk, & Stock HD) — ✅ SELESAI
> *Tujuan: Video dan Carousel bisa dibuat berbasis bahan nyata (foto produk, PDF/e-book, catatan TXT, klip B-Roll mentah dengan kontrol trim, serta Stock Foto/Video HD) bukan sekadar teks.*

- [x] **Asset Manager per Proyek / Workspace (`Pustaka Aset` Universal):**
  - [x] Tabel `assets` (`id`, `brand_id`, `job_id`, `post_id`, `type` [image/pdf/text/video/audio], `file_path`, `thumbnail_path`, `extracted_text`, `extracted_pages_json`, `duration_sec`, `metadata_json`)
  - [x] Upload multi-file (`multer` support JPG/PNG/WebP, PDF, TXT/MD, MP4/MOV/MKV/WebM, MP3/WAV hingga 100 MB) + UI Tab **Pustaka Aset** di `/workspace` (aktif untuk seluruh tipe workspace `content`/`store`/`hybrid`) + `AssetPickerBar` di Studio & Post Input
- [x] **Document, Product, B-Roll & Stock Media Processors:**
  - [x] **PDF & TXT Parser (`asset_processor.js`):** Ekstrak teks PDF via `pdfjs-dist` sebagai *context grounding* ke DeepSeek + konversi halaman PDF menjadi gambar slide (`pdftoppm` / `PyMuPDF` / `Sharp` fallback otomatis) yang bisa dipilih per scene/slide
  - [x] **Product Asset Integration:** Pilih produk langsung dari `brand_products` sehingga foto produk, harga, dan keunggulan otomatis masuk ke prompt & storyboard
  - [x] **B-Roll / Klip Mentah + Trim:** Selipkan klip video B-Roll milik user ke dalam scene storyboard dengan input **Trim Start (detik)** (`-ss` sebelum `-i` + `tpad` aman untuk klip pendek)
  - [x] **Stock Media HD (Pexels):** Pencarian & impor foto/video B-Roll HD gratis dari Pexels ke Pustaka Aset Workspace dengan API Key terenkripsi AES-256-GCM (`stock_media.js`)

---

### FASE 4 — Multi-Engine Video Generation (Integrasi Pihak Ketiga & Cloud Render) — ✅ SELESAI
> *Tujuan: Tidak hanya bergantung pada FFmpeg; bisa menghasilkan video utuh atau klip bergerak dari API pihak ketiga serta Cloud Motion Graphics lengkap dengan estimasi biaya transparan.*

- [x] **Arsitektur Video Engine Adapter (`cliper-backend/src/services/engines/`):**
  - [x] Interface standar: `generateVideo(provider, params) -> { videoPath, duration, metadata }`
  - [x] `local_ffmpeg_adapter.js` — Engine lokal (FFmpeg + Sharp + integrasi Pexels Stock HD di Fase 3)
  - [x] `fal_adapter.js` / `gateway_adapter.js` / `replicate_adapter.js` — Integrasi agregator AI Video (*Image-to-Video* & *Text-to-Video*: **MAGI-2**, **Seedance 2.5**, **Runway Gen-3/4 Turbo**, Kling 2.1, Veo 3, Hailuo, Wan 2.2)
  - [x] `turnkey_adapters.js` — Integrasi AI Avatar / UGC Product Ads (**HeyGen** dengan kustom `avatarId`/`voiceId` & **Creatify**)
  - [x] `cloud_render_adapter.js` — Integrasi **Creatomate Template JSON** & **Shotstack Cloud Timeline API**
- [x] **UI Pemilihan Engine, Hybrid Per-Scene Override & Estimasi Biaya:**
  - [x] `pricing.js` + `POST /api/engines/estimate` + `EngineCostCard.jsx` (kalkulasi USD/IDR realtime + rincian hybrid per scene + saving tip)
  - [x] Quick Tier Cards (*Lokal Gratis / AI Motion / Avatar & Cloud*) di Studio Input + Override Engine/Model AI Video per scene di `StoryboardEditor.jsx`
  - [x] Pengaturan API Key & `extraConfig` seluruh 7 provider di `/styles?tab=engines`

---

### FASE 5 — Omnichannel Auto-Posting, Iklan Produk & Auto-Scheduler — ✅ SELESAI
> *Tujuan: 1 klik publish video jualan/iklan ke banyak akun medsos sesuai kelompok Toko, aman dari duplikat, dan terjadwal.*

- [x] **Anti-Duplicate / Anti-Shadowban Engine (Multi-Akun):**
  - [x] Generator metadata & variasi copywriting unik per akun (`generateAccountVariations` di `anti_shadowban.js` — menjamin tidak ada caption identik dalam 1 batch)
  - [x] *Staggered Scheduling* otomatis (`computeStaggeredTimestamps` — jeda waktu + jitter antar akun untuk mencegah deteksi spam)
  - [x] Opsional *Light Visual/Hash Variation* (`createLightVideoVariant` via FFmpeg `eq=brightness=0.008:contrast=1.008` + container metadata unik menghasilkan SHA-256 berbeda per akun, otomatis dibersihkan via `cleanupVariantFile`)
- [x] **Campaign & Copywriting Adaptif per Platform:**
  - [x] Generator metadata & caption adaptif per platform (YouTube SEO + deskripsi, TikTok hook + hashtag, IG/FB caption + CTA, X/Threads <= 255 karakter + link produk) dengan preview editable di `OmnichannelPublishModal.jsx`
- [x] **Multi-Platform Publisher Adapter (`cliper-backend/src/services/publishers/`):**
  - [x] Upgrade `uploader.js` (`uploadToYouTube` otomatis bedakan Shorts vs Long-form via `probeVideoMeta` + custom variant/title/caption)
  - [x] Upgrade `uploader.js` (`uploadToTikTok` mendukung multi-akun `brand_accounts` + variasi caption & video hash)
  - [x] Tambah `meta_publisher.js` (Instagram Reels/Image/Carousel & Facebook Page Video/Photo via Meta Graph API v21.0 + guard HTTPS `public_host`)
  - [x] Tambah `aggregator_webhook_publisher.js` (Unified Social Aggregator Late/Ayrshare/Blotato & Webhook n8n/Make/Zapier dengan `X-Cliper-Secret` untuk X, Threads, LinkedIn, dll.)
  - [x] Tambah **Assisted Publish Pack (`assisted_pack_publisher.js`)** (paket media + checklist upload + copy caption/link + kirim 1-klik ke Bot Telegram HP untuk Shopee Video, Tokopedia Play, & TikTok Shop)
- [x] **Content Calendar & Auto-Scheduler:**
  - [x] Tabel `publish_schedules` & `publisher_integrations` (`src/db/index.js`)
  - [x] Worker `node-cron` (`src/services/scheduler.js`) mengeksekusi antrean terjadwal tiap menit (`processDueSchedules`) dengan klaim atomik & retry backoff hingga `max_retries`
  - [x] REST API `/api/schedules/*` (`src/routes/schedules.js`) & UI **Kalender & Antrean Publish** (`/kalender` di `PublishCalendar.jsx`) + `OmnichannelPublishModal.jsx` di `ResultPanel.jsx` & `PostEditorView.jsx`

---

## 5. LOG PROGRES & CATATAN SESI
| Tanggal | Fase | Ringkasan Perubahan |
| :--- | :--- | :--- |
| 2026-12-01 | Baseline | Dokumentasi status awal sistem & penyusunan Roadmap Arsitektur AI Video Studio + Brand Ecosystem. |
| 2026-12-01 | Planning | Finalisasi keputusan arsitektur (Brand Kit, Anti-Shadowban Engine, Assisted Publish Shopee/Tokped, & pemecahan Sprint 1.1–1.2). |
| 2026-12-01 | Planning | Perluasan konsep Workspace menjadi universal (`content` / `store` / `hybrid`) + dukungan konten non-video (Image/Carousel + Narasi). |
| 2026-12-01 | Fase 1 | Implementasi penuh Fase 1 (Sprint 1.1 & 1.2): DB `brands`/`brand_accounts`/`brand_products`, API `/api/brands`, multi-account OAuth, UI `/workspace` & Workspace Switcher, lulus 8/8 tes integrasi & build produksi, update `PRD.md`. |
| 2026-12-01 | Fase 2 (2.1) | Implementasi Sprint 2.1 (Engine-Ready Style Library & Multi-Engine AI Video Integrations): DB `video_styles` & `video_engine_configs`, 6 Engine Adapters (Local FFmpeg, Fal.ai, Unified Gateway [MAGI-2 & Seedance 2.5], Replicate, HeyGen, Creatify), 8 preset style + auto-generator video preview FFmpeg+Sharp, UI `/styles`, lulus 6/6 tes integrasi & build produksi, update `PRD.md`. |
| 2026-12-01 | Fase 2 (2.2) | Implementasi Sprint 2.2 (AI Video Studio + Storyboard Editor + Eksekusi Multi-Engine): DB `studio_scenes`, `studio_pipeline.js`, `/api/studio/*`, UI `StudioInputPanel` & `StoryboardEditor`, FFmpeg Ken Burns/xfade + Sharp watermark/harga/countdown, lulus 8/8 tes E2E render real & regresi Fase 1/2.1, update `PRD.md`. |
| 2026-12-01 | Fase 2 (2.3) | Implementasi Sprint 2.3 (Post & Carousel Studio + 1-Topic Multi-Format — Fase 2 Selesai): DB `content_posts`, `post_studio.js`, `/api/posts/*`, UI `PostInputPanel` & `PostEditorView`, render Sharp `1080x1350` multi-slide, lulus seluruh tes integrasi & regresi Fase 1–2, update `PRD.md`. |
| 2026-12-01 | Fase 3 | Implementasi penuh Fase 3 (Multi-Asset Input): tabel `assets`, upload multi-file (`PDF/TXT/Gambar/B-Roll/Audio`), ekstraksi teks PDF via `pdfjs-dist` + render halaman slide, durasi/thumbnail B-Roll + kontrol `trimStartSec`, Document Context Grounding di Studio & Post Studio, Pexels Stock HD, UI Pustaka Aset & `AssetPickerBar`, lulus 6/6 tes integrasi & regresi Fase 1–2, update `PRD.md`. |
| 2026-12-01 | Fase 4 | Implementasi penuh Fase 4 (Multi-Engine Enhancement): standar `generateVideo()` di semua adapter (`local_ffmpeg_adapter.js`, `cloud_render_adapter.js` Creatomate & Shotstack, Runway Turbo), kalkulator biaya/kredit `pricing.js` (`POST /api/engines/estimate`), UI `EngineCostCard` & override AI Engine per scene di Storyboard, lulus 5/5 tes E2E & seluruh regresi Fase 1–3, update `PRD.md`. |
| 2026-12-01 | Fase 5 | Implementasi penuh Fase 5 (Omnichannel Auto-Posting, Anti-Shadowban & Auto-Scheduler): tabel `publish_schedules` & `publisher_integrations`, `anti_shadowban.js`, `publishers/` (`meta_publisher.js`, `aggregator_webhook_publisher.js`, `assisted_pack_publisher.js`, `index.js`), upgrade `uploader.js` YouTube Shorts/Long + TikTok, worker `scheduler.js` (`node-cron`), `/api/schedules/*`, UI `/kalender` (`PublishCalendar.jsx`) & `OmnichannelPublishModal.jsx` pada Klip maupun Post/Carousel, lulus 5/5 tes Phase 5 & seluruh regresi Fase 1–4, update `PRD.md`. |
| 2026-12-01 | UI/UX Redesign | Redesign total antarmuka Cliper Studio: Dual Theme (Gelap & Terang) + `ThemeContext`, shell **Sidebar Terkelompok + Topbar Ringkas** (`Sidebar.jsx`, `Topbar.jsx`, `Layout.jsx`), halaman **Home Command Center** (`Home.jsx` di `/`), rute khusus `/clipper`, `/studio`, & `/carousel` dengan deep-link `?job=`/`?post=`, **Pengaturan Terpusat** (`SettingsCenter.jsx` di `/pengaturan`), serta `eslint .` 0 error & Vite build sukses. |
| 2026-12-06 | Voice Cloning | Implementasi penuh **Pustaka Sampel Suara & AI Voice Cloning Per Brand/Akun**: skema DB `voice_profiles` & `voice_provider_configs` + `jobs.voice_profile_id`, `voice_cloning.js` (1-key Fal.ai shared MiniMax Speech-02 HD/Turbo, Qwen3-TTS, F5-TTS + slot opsional Fish Audio, ElevenLabs Direct, & Custom Endpoint), audio mastering FFmpeg (`masterVoiceSample`), REST API `/api/voices/*`, UI `/voices` (`VoiceStudio.jsx` + perekam mic browser `VoiceRecorderWidget.jsx`), integrasi pemilih suara kloningan ke Studio, Video Clipper Cover Intro, & Video Esai, lulus 6/6 tes E2E & seluruh regresi Fase 1–5. |
