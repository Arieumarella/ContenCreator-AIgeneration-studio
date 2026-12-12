# Cliper Frontend

Frontend aplikasi Cliper — alat untuk memotong video secara otomatis berbasis AI. Mendukung input dari link YouTube maupun upload video lokal.

## Fitur

- **YouTube Download** — Masukkan link YouTube, sistem akan mengunduh dan memproses video.
- **Upload Video** — Upload video langsung dari perangkat.
- **AI Clipping** — Pemotongan video otomatis menggunakan AI (OpenAI + DeepSeek).
- **Proses Multi-langkah** — Tracking status proses secara real-time (download, ekstraksi, clipping, rendering).
- **Kustomisasi** — Atur aspek rasio, durasi target, jumlah clip, subtitle, thumbnail, dan gaya output.
- **Download Clip** — Unduh hasil potongan video satu per satu.

## Tech Stack

- **React 19** — Library UI
- **Vite** — Build tool
- **Tailwind CSS 4** — Styling
- **React Router DOM** — Routing
- **Axios** — HTTP client
- **ESLint** — Linting

## Cara Menjalankan

```bash
# install dependencies
npm install

# jalankan dev server
npm run dev

# build production
npm run build

# preview production build
npm run preview
```

## API Keys

Aplikasi ini membutuhkan API key dari:

- **OpenAI** — untuk AI processing
- **DeepSeek** — untuk AI processing

Masukkan API key melalui antarmuka aplikasi sebelum memproses video.

## Struktur Proyek

```
src/
├── components/
│   ├── InputPanel/      # Form input YouTube & upload
│   ├── Layout/          # Layout & header
│   ├── ProcessingStatus/ # Status proses real-time
│   └── ResultPanel/     # Tampilan hasil clip
├── pages/
│   └── Dashboard.jsx    # Halaman utama
├── services/
│   └── api.js           # Konfigurasi API & endpoints
├── App.jsx              # Root component
├── main.jsx             # Entry point
└── index.css            # Global styles
```
