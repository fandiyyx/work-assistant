# Work Assistant · Toko Mantap

Meja kerja web untuk Toko Mantap:

- **Rekap Absen** – masukkan file PDF/Excel/CSV dari Attendance Management (mesin Solution P207), rekap mingguan langsung jadi: hari kerja, setengah hari (½), tanda terlambat, klik sel untuk ubah manual, riwayat per minggu, unduh PDF A4 portrait, salin ke Excel.
- **Tugas** – to-do list dengan kategori (Desain, Cetak, Toko, Kaca, Lainnya, atau kategori sendiri) dan tenggat.
- **Ukuran Cetak** – konversi cm ↔ piksel sesuai DPI + bleed, dan cek ketajaman gambar.
- **Gambar** – perkecil, kompres, ubah format foto, ambil palet warna.
- **QR Code** – QR WhatsApp toko atau link, siap cetak.
- **Backup** – unduh / pulihkan semua data sebagai file JSON.

File absen dan foto diproses di browser. Yang disimpan di database hanya hasil rekap, tugas dan pengaturan.

## Teknologi

- Next.js 16 (App Router) + TypeScript + Tailwind CSS 4
- Cloudflare Workers lewat [OpenNext](https://opennext.js.org/cloudflare)
- Cloudflare D1 (SQLite) – binding `DB`, database `work-assistant-db`
- Login satu kata sandi (secret `APP_PASSWORD`)

## Struktur

```
src/app/api/*        API (session, state, todos, categories, settings, recaps, overrides, backup)
src/components/*     Tab-tab aplikasi
src/lib/absen.ts     Parser & perhitungan rekap absen
migrations/          Skema database D1
wrangler.jsonc       Konfigurasi Worker + D1
```

## Jalankan di komputer

```bash
npm install
cp .dev.vars.example .dev.vars        # isi APP_PASSWORD
npm run db:migrate:local
npm run dev                           # http://localhost:3000
npm run preview                       # versi Workers di http://localhost:8787
```

## Deploy ke Cloudflare

Database D1 `work-assistant-db` sudah dibuat dan skemanya sudah dipasang.

**Cara otomatis (disarankan): Workers Builds**

1. Cloudflare dashboard → **Workers & Pages** → **Create** → **Import a repository** → pilih `work-assistant`.
2. Build command: `npx opennextjs-cloudflare build`
   Deploy command: `npx opennextjs-cloudflare deploy`
3. Setelah deploy pertama: Worker `work-assistant` → **Settings → Variables and Secrets** → tambah **Secret** `APP_PASSWORD`.
4. Setiap `git push` ke `main` akan deploy otomatis.

**Cara manual**

```bash
npx wrangler login
npx wrangler secret put APP_PASSWORD
npm run deploy
```

## Mengubah database

Tambah file baru di `migrations/` (misal `0002_tambah_kolom.sql`), lalu:

```bash
npm run db:migrate:local
npm run db:migrate:remote
```
