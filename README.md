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
- Cloudflare Workers lewat [OpenNext](https://opennext.js.org/cloudflare)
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
jadi dua perangkat yang menyimpan bersamaan tidak saling menimpa. Lihat `src/lib/server/store.ts`.

## Struktur

```
src/app/api/*         API (session, state, todos, categories, settings, recaps, overrides, backup)
src/components/*      Tab-tab aplikasi
src/lib/absen.ts      Parser & perhitungan rekap absen
src/lib/server/*      Login dan penyimpanan R2
wrangler.jsonc        Konfigurasi Worker + R2
```

## Jalankan di komputer

```bash
npm install
cp .dev.vars.example .dev.vars        # isi APP_PASSWORD
npm run dev                           # http://localhost:3000 (R2 lokal tiruan)
npm run preview                       # versi Workers di http://localhost:8787
```

## Deploy ke Cloudflare

Bucket R2 `work-assistant-data` sudah dibuat.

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
