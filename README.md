# Work Assistant · Toko Mantap

![JavaScript](https://img.shields.io/badge/JavaScript-F7DF1E?style=for-the-badge&logo=javascript&logoColor=black)
![TypeScript](https://img.shields.io/badge/TypeScript-3178C6?style=for-the-badge&logo=typescript&logoColor=white)
![CSS3](https://img.shields.io/badge/CSS3-663399?style=for-the-badge&logo=css&logoColor=white)
![Next.js](https://img.shields.io/badge/Next.js-000000?style=for-the-badge&logo=nextdotjs&logoColor=white)
![Tailwind CSS](https://img.shields.io/badge/Tailwind_CSS-06B6D4?style=for-the-badge&logo=tailwindcss&logoColor=white)
![Cloudflare Pages](https://img.shields.io/badge/Cloudflare_Pages-F38020?style=for-the-badge&logo=cloudflarepages&logoColor=white)
![Cloudflare R2](https://img.shields.io/badge/Cloudflare_R2-F38020?style=for-the-badge&logo=cloudflare&logoColor=white)

Meja kerja web untuk Toko Mantap:

- **Rekap Absen** – masukkan file PDF/Excel/CSV dari Attendance Management (mesin Solution P207), rekap mingguan langsung jadi: hari kerja, setengah hari (½), tanda terlambat, klik sel untuk ubah manual, riwayat per minggu, unduh PDF A4 portrait, salin ke Excel.
- **Tugas** – to-do list dengan kategori (Desain, Cetak, Toko, Kaca, Lainnya, atau kategori sendiri) dan tenggat.
- **Ukuran Cetak** – konversi cm ↔ piksel sesuai DPI + bleed, dan cek ketajaman gambar.
- **Gambar** – perkecil, kompres, ubah format foto, ambil palet warna.
- **QR Code** – QR WhatsApp toko atau link, siap cetak.
- **Backup** – unduh / pulihkan semua data sebagai file JSON.
- **Pengaturan** – ganti ikon aplikasi (favicon) dan kata sandi.

File absen dan foto diproses di browser. Yang disimpan hanya hasil rekap, tugas dan pengaturan.

## Teknologi

- Next.js 16 (App Router) + TypeScript + Tailwind CSS 4
- Cloudflare **Pages**: tampilan diekspor statis (`out/`), API di **Pages Functions** (`functions/api/[[path]].ts`)
- Cloudflare R2 – binding `BUCKET`, bucket `work-assistant-data`
- Login satu kata sandi, dibuat dan diganti dari aplikasi (disimpan sebagai hash PBKDF2 di R2)

## Penyimpanan di R2

Semua data disimpan sebagai file JSON di bucket `work-assistant-data`:

| File | Isi |
| --- | --- |
| `data/todos.json` | daftar tugas |
| `data/categories.json` | kategori tugas buatan sendiri |
| `data/settings.json` | jam masuk, batas setengah hari, nomor QR, dll. |
| `data/overrides.json` | ubahan manual hari kerja (`orang\|tanggal` → 1 / 0,5 / 0) |
| `recaps/index.json` | daftar rekap mingguan |
| `recaps/<id>.json` | data absen satu minggu |
| `data/auth.json` | hash kata sandi (bukan teks asli) |
| `data/favicon` | ikon aplikasi yang diunggah |

Setiap perubahan ditulis dengan pengecekan ETag (`onlyIf.etagMatches`) dan otomatis dicoba ulang,
jadi dua perangkat yang menyimpan bersamaan tidak saling menimpa. Lihat `server/store.ts`.

## Struktur

```
src/app, src/components   Tampilan (Next.js, diekspor statis ke out/)
src/lib/absen.ts          Parser & perhitungan rekap absen
functions/api/[[path]].ts Pages Function untuk semua /api/*
server/                   API, login dan penyimpanan R2
wrangler.jsonc            Konfigurasi Pages + binding R2
```

## Jalankan di komputer

```bash
npm install
npm run preview                       # build + Pages lokal (R2 tiruan) di http://localhost:8788
```

`npm run dev` hanya menjalankan tampilan; API butuh `npm run preview`.

## Deploy ke Cloudflare Pages

Bucket R2 `work-assistant-data` sudah dibuat. Proyek Pages membaca `wrangler.jsonc`, jadi binding R2 `BUCKET` terpasang otomatis.

1. Cloudflare dashboard → **Workers & Pages** → proyek Pages `work-assistant` (atau **Create → Pages → Connect to Git**).
2. **Settings → Build**:
   - Framework preset: *None*
   - Build command: `npx next build`
   - Build output directory: `out`
3. Buka situsnya **segera setelah deploy pertama** dan buat kata sandi di layar yang muncul.
   (Sebelum kata sandi dibuat, siapa pun yang membuka link bisa membuatnya.)
4. Setiap `git push` ke `main` akan deploy otomatis. Branch lain mendapat link preview.

### Lupa kata sandi

Hapus file `data/auth.json` di bucket R2 `work-assistant-data` (dashboard → R2), lalu buka situsnya
dan buat kata sandi baru. Alternatif: isi variabel `APP_PASSWORD` di proyek Pages
(Settings → Variables and Secrets); variabel ini hanya dipakai selama `data/auth.json` belum ada.

### Domain

Alamat `*.pages.dev` berlaku untuk semua akun Cloudflare. Jika nama `work-assistant` sudah dipakai
orang lain, Cloudflare menambahkan akhiran acak (misal `work-assistant-xyz.pages.dev`).
Untuk alamat yang rapi, pasang domain sendiri di **Custom domains** proyek Pages.

Deploy manual dari komputer:

```bash
npx wrangler login
npm run deploy
```
