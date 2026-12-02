# Work Assistant · Toko Mantap

Meja kerja web untuk Toko Mantap:

- **Rekap Absen** – masukkan file PDF/Excel/CSV dari Attendance Management (mesin Solution P207), rekap mingguan langsung jadi: hari kerja, setengah hari (½), tanda terlambat, klik sel untuk ubah manual, riwayat per minggu, unduh PDF A4 portrait, salin ke Excel.
- **Tugas** – to-do list dengan kategori (Desain, Cetak, Toko, Kaca, Lainnya, atau kategori sendiri) dan tenggat.
- **Ukuran Cetak** – konversi cm ↔ piksel sesuai DPI + bleed, dan cek ketajaman gambar.
- **Gambar** – perkecil, kompres, ubah format foto, ambil palet warna.
- **QR Code** – QR WhatsApp toko atau link, siap cetak.
- **Backup** – unduh / pulihkan semua data sebagai file JSON.

File absen dan foto diproses di browser. Yang disimpan hanya hasil rekap, tugas dan pengaturan.

## Teknologi

- Next.js 16 (App Router) + TypeScript + Tailwind CSS 4
- Cloudflare **Pages**: tampilan diekspor statis (`out/`), API di **Pages Functions** (`functions/api/[[path]].ts`)
- Cloudflare R2 – binding `BUCKET`, bucket `work-assistant-data`
- Login satu kata sandi (secret `APP_PASSWORD`)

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
cp .dev.vars.example .dev.vars        # isi APP_PASSWORD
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
3. **Settings → Variables and Secrets** → tambah **Secret** `APP_PASSWORD` (untuk Production).
4. Setiap `git push` ke `main` akan deploy otomatis. Branch lain mendapat link preview.

Deploy manual dari komputer:

```bash
npx wrangler login
npm run deploy
```
