# ContenCreator AI Generation Studio (Cliper System)

Platform produksi konten video, carousel, dan publikasi omnichannel dengan autentikasi multi-user dan isolasi data per pengguna.

**Creator:** Arie Umarella

## Fitur Utama

- **Video Clipper**: Potong video YouTube atau file MP4 menjadi klip pendek vertikal/horizontal lengkap dengan subtitle otomatis (Whisper / Groq), AI scene detection, reframe wajah, dan cover intro TTS.
- **AI Video Studio**: Produksi video dari brief, dokumen PDF/TXT, produk katalog, dan preset style menggunakan FFmpeg lokal atau mesin AI Video pihak ketiga (Fal.ai, Runway, Seedance, MAGI-2, Replicate, HeyGen, Creatify, Creatomate, Shotstack).
- **Post & Carousel Studio**: Generate desain single image dan carousel multi-slide beserta caption multi-platform.
- **Workspace & Asset Library**: Manajemen Brand/Workspace, akun sosial & marketplace, katalog produk, pustaka aset (upload & Pexels stock), serta Voice Cloning / Sampel Suara.
- **Omnichannel Publisher & Scheduler**: Penjadwalan anti-shadowban, paket Handoff HP, Webhook, Aggregator, Meta Graph API, Telegram Bot, dan direct upload YouTube/TikTok OAuth.
- **Multi-User Auth**: Login sesi httpOnly cookie (`scrypt` password hashing), setup admin pertama kali, manajemen pengguna oleh admin, dan isolasi data penuh per user.

## Struktur Monorepo

```text
cliper-system/
├── cliper-backend/     # Express 5 ESM API, worker pipeline, MySQL2, static server
└── cliper-frontend/    # React 19 + Vite + Tailwind CSS v4
```

## Prasyarat

- **Node.js** >= 20
- **MySQL** >= 8.0 (atau MariaDB)
- **FFmpeg** & **yt-dlp** tersedia di `PATH`
- (Opsional) **Python** + `scenedetect` untuk AI scene detection

## Setup Lokal

1. **Install dependencies**

   ```bash
   cd cliper-backend && npm install
   cd ../cliper-frontend && npm install
   ```

2. **Konfigurasi environment**

   Salin `cliper-backend/.env.example` menjadi `cliper-backend/.env`, lalu isi konfigurasi database dan generate secret acak:

   - `SESSION_SECRET` (wajib untuk production/tunnel)
   - `ENCRYPTION_KEY` (32 karakter acak untuk enkripsi API key & token OAuth di DB)
   - `DB_HOST`, `DB_PORT`, `DB_USER`, `DB_PASSWORD`, `DB_NAME`

3. **Build frontend**

   ```bash
   cd cliper-frontend
   npm run build
   ```

4. **Jalankan backend**

   ```bash
   cd ../cliper-backend
   npm start
   ```

   Aplikasi berjalan di `http://localhost:3001` (Express melayani API `/api/*` sekaligus hasil build `cliper-frontend/dist`).

5. **Setup Admin Pertama**

   Buka `http://localhost:3001/login`. Saat tabel `users` masih kosong, halaman akan menampilkan form setup admin pertama. Data lama tanpa pemilik otomatis diklaim ke akun admin tersebut.

## Development Mode

Jalankan backend dan frontend secara terpisah:

```bash
# Terminal 1
cd cliper-backend && npm run dev

# Terminal 2
cd cliper-frontend && npm run dev
```

Vite dev server berjalan di `http://localhost:5173` dan otomatis mem-proxy `/api` ke `http://localhost:3001`.

## Deploy di Balik HTTPS / Cloudflare Tunnel

Atur di `cliper-backend/.env`:

```env
COOKIE_SECURE=true
TRUST_PROXY=true
PUBLIC_BASE_URL=https://domain-anda.com
FRONTEND_URL=https://domain-anda.com
```

## Pengujian Isolasi Auth

```bash
cd cliper-backend
node scripts/test-auth-isolation.mjs
```
