# AI Handoff & Panduan Standar Kerja Tim — TitikLapak v2

> **Tujuan dokumen ini:** Menjadi acuan tunggal (*single source of truth*) bagi seluruh anggota tim dan AI coding assistant (Antigravity, Cursor, Codex, Claude Code, Copilot, dll.) agar gaya arsitektur, cara menangani **Prisma/MongoDB + geometri peta**, konvensi UI/i18n, serta alur verifikasi **seragam di semua laptop tim**.
>
> **Terakhir diperbarui:** 26 Desember 2026  
> **Status proyek:** Multi-kawasan aktif (**6 kawasan Sunmor & CFD Yogyakarta**, **15 zona koridor jalan asli OSM**, **66 booth UMKM**, lolos `tsc --noEmit` & verifikasi visual browser).

---

## 1. Gambaran Cepat Proyek & Status Terkini

**TitikLapak v2** adalah direktori & peta interaktif berbasis lokasi untuk booth UMKM di kawasan pasar Minggu pagi (**Sunmor**) dan **Car Free Day (CFD)** Yogyakarta, Sleman, dan Bantul.

### 6 Kawasan Aktif (Data Resmi Tim — Alkid & Pasar Kranggan SUDAH DIHAPUS)

> **Aturan Keras:** Jangan pernah mengembalikan *Alun-Alun Kidul (Alkid)* atau *Pasar Kranggan* karena bukan kawasan Sunmor.

| # | Slug (`Location.slug`) | Nama Kawasan | Jadwal Operasional | Koridor Jalan Asli (OSM) & Zona |
|---|---|---|---|---|
| 1 | `sunmor-ugm` | **Sunmor UGM** | Minggu · `06.00–12.00 WIB` | **Jl. Lingkar Timur Lembah UGM** (`ZONA-A`..`ZONA-C`) **menerus ke utara saja di Jl. Wirata** sampai simpang **Plaza Agro Gadjah Mada / Jl. Agro** (`ZONA-D`). *Jangan diperpanjang ke selatan Jl. Wirata.* |
| 2 | `sunmor-maguwoharjo` | **Sunmor Stadion Maguwoharjo** | Minggu · `06.00–10.00 WIB` *(tutup jika ada jadwal pertandingan/acara stadion)* | Koridor T: **Jl. Stadion Maguwoharjo dari Patung Elang Jawa ke barat** (`MGW-C`), menyambung ke **Jl. Utara Stadion depan Jogja Bay** (`MGW-A`) dan **Jl. Kepuhsari depan gerbang timur Stadion Maguwoharjo** (`MGW-B`). IG: `@sunmor_stadionmaguwoharjo` |
| 3 | `sunmor-ssa-bantul` | **Sunmor SSA Bantul** | Minggu · `06.00–10.00/12.00 WIB` | **Jalan lingkar aspal luar Stadion Sultan Agung** (`SSA-A` ring barat & `SSA-B` ring timur). |
| 4 | `cfd-sudirman` | **CFD Jl. Jenderal Sudirman** | Minggu · `06.00–09.00 WIB` | Koridor pendek khusus **depan RS Bethesda**, Jl. Jenderal Sudirman (~320 m: depan Stroke Center & Halte Bethesda `SDR-A`, depan IGD & gerbang barat RS Bethesda `SDR-B`). |
| 5 | `cfd-malioboro` | **CFD Malioboro – Titik Nol Kilometer** | **Sabtu & Minggu** · `05.00–09.00 WIB` | **Jl. Malioboro** / Teras Malioboro 2 (`MLB-A`) → **Jl. Margo Mulyo** (Beringharjo, Teras Malioboro 1, Vredeburg) → **Titik Nol Kilometer** (`MLB-B`). |
| 6 | `sunmor-denggung` | **Sunmor Lapangan Pemda Sleman / Denggung** | Minggu · `06.00–10.00 WIB` | 4 ruas keliling **Lapangan Pemda Sleman**: Jl. Candi Boko & Jl. Rorojonggrang (`DNG-A`), Jl. Candi Sari & Jl. Parasamya (`DNG-B`). |

---

## 2. Tech Stack & Peta File Kunci

- **Framework:** Next.js `16.5.1` (App Router, Turbopack), React `19.3.1`, TypeScript, Tailwind CSS v4.
- **Database:** MongoDB (wajib Replica Set) + Prisma `5.22.0` (`prisma/schema.prisma`).
- **Peta & Routing:** Leaflet `1.9.4` + OpenStreetMap tiles, graph jalur jalan kaki internal (`src/lib/sunmor-graph.ts`), + OSRM foot router fallback (`/api/routing`).
- **Auth:** JWT HTTP-only cookie (`jose`) + `crypto.scryptSync`.

### File Penting yang Wajib Dikenali AI

| File | Peran |
|---|---|
| `prisma/schema.prisma` | Skema MongoDB: `User`, `Location`, `Zone`, `MapBoundary`, `Category`, `Stand`, `Product`, `Bookmark`, `QuestStamp`. |
| `src/lib/seed-data.ts` | Sumber seed utama 6 lokasi, 14 zona, 32 stand, produk, dan `ensureLocationsBackfilled()`. |
| `prisma/seed.ts` | Entrypoint CLI `npx tsx prisma/seed.ts` (menjalankan `seedDatabase(prisma, { reset: true })`). |
| `src/lib/db.ts` | Singleton Prisma client + auto-seed `ensureSeeded()` untuk DB kosong. |
| `src/lib/locations-meta.ts` | Metadata tambahan tiap kawasan (shortName, jadwal ID/EN, catatan operasional, link Maps & IG, titik awal simulasi GPS `simStart`). |
| `src/lib/sunmor-graph.ts` | Utility jarak Haversine, `pointInPolygon`, `detectZone`, dan 35 node `WALKWAY_NODES` koridor Sunmor UGM (Lingkar Timur + Jl. Wirata Utara). |
| `src/lib/stand-status.ts` | Kalkulasi status jujur berdasarkan jadwal (`Asia/Jakarta`), `openDays`, jam buka, dan `manualStatus`. |
| `src/lib/i18n.tsx` | Kamus dwibahasa `id` & `en` (dipakai lintas halaman via `useLanguage()` dan `<T k="..." />`). |
| `src/app/page.tsx` | Beranda / Dashboard multi-kawasan (Hero + MiniMap switcher + 6 Kartu Kawasan + Kategori + Booth Pilihan + Status Buka + Spin/Quest/Budget Hunter). |
| `src/components/SunmorMap.tsx` | Komponen Leaflet utama (mendukung `boundaryPolygon`, `extraBoundaries`, `zoomOverride`, `fitBoundsTrigger`). |
| `src/components/MiniMapPreview.tsx` | Kartu peta interaktif di Hero Beranda dengan tab pemilih 6 kawasan. |
| `src/components/MapExplorerClient.tsx` | Halaman `/map` (dropdown kawasan, filter, GPS/Simulasi/Manual, single & multi-stop routing). |
| `src/app/api/routing/route.ts` & `multi/route.ts` | Routing pejalan kaki (Sunmor UGM pakai `WALKWAY_NODES`; 5 kawasan lain pakai OSRM foot + fallback lurus). |

---

## 3. SOP Wajib: Cara Memecahkan Masalah Prisma, Geometri Zona & Titik Stand

> **Ini standar resmi tim.** Jika ada anggota tim atau AI diminta menambah kawasan baru, memperluas koridor jalan, mengubah zona, atau menambah booth di Prisma, **WAJIB ikuti alur 5 langkah ini** agar poligon & marker tidak pernah nyasar ke rumah warga atau gedung.

### Langkah 1 — Jangan Pernah Mengira-ngira Koordinat (Wajib Ambil dari OSM)
- **DILARANG** membuat poligon kotak/segi empat kasar secara manual (`[lat1, lng1], [lat2, lng2], ...`) karena hampir pasti menabrak gedung, lapangan, atau permukiman warga.
- **WAJIB** ambil geometri jalan asli (`way["highway"]`) dan landmark sekitar dari **OpenStreetMap Overpass API** (`https://overpass-api.de/api/interpreter`, fallback `https://overpass.kumi.systems/api/interpreter`).
- Pastikan urutan way tersambung kontinu (*chained* berdasarkan endpoint terdekat) dan hanya mengambil segmen jalan yang benar-benar dipakai berdagang (contoh: untuk Sunmor UGM, hanya `way 720538476 + 720538477` + `way 702968336 + 1151177876` ke **utara** Jl. Wirata, membuang `way 131828008` yang mengarah ke selatan).

### Langkah 2 — Generate Poligon Ribbon Ketat & Validasi Matematis (`pointInPolygon`)
Gunakan script generator (Python/Node) sebelum menulis koordinat ke `src/lib/seed-data.ts`:
1. **Resample** garis tengah (*centerline*) jalan setiap ~15–22 meter agar tikungan halus.
2. **Smooth Normal Offset** (rata-rata normal segmen masuk & keluar di setiap vertex) agar poligon tidak melintir (*self-intersect*) di tikungan tajam:
   - **Lebar Zona (`Zone.polygonJson`):** `half_width = 7.5 m – 8.5 m` (ketat di badan jalan + trotoar).
   - **Lebar Batas Kawasan (`Location.boundaryJson`):** `half_width = 10.5 m – 11.0 m`.
   - **Khusus jalan lingkar tertutup** (seperti SSA Bantul & Lapangan Pemda Sleman): bagi loop menjadi 2–4 ribbon zona terpisah di atas ruas jalan aslinya (agar tidak menutupi lapangan di tengah), dan buat `boundaryJson` dengan *outward ring expansion* (`~10.5–11 m` ke arah luar centroid).
3. **Penempatan Pin Stand (`Stand.lat`, `Stand.lng`):**
   - Ambil titik sepanjang centerline zona, lalu geser ke pinggir jalan (`offset ±2.8 m – 3.5 m`, selang-seling kiri dan kanan).
   - **WAJIB jalankan assertion `point_in_poly(stand, zone_polygon)` DAN `point_in_poly(stand, location_boundary)`** untuk setiap stand sebelum disimpan ke seed. Jika ada 1 stand saja di luar poligon, perbaiki dulu sebelum lanjut.

### Langkah 3 — Jaga Integritas & Sinkronisasi Prisma Schema
Perhatikan aturan skema di `prisma/schema.prisma`:
- `Location.slug`, `Zone.code`, `Stand.code`, `Category.slug`, `User.email` bersifat **`@unique`** — gunakan prefix konsisten per kawasan:
  - Sunmor UGM: Zona `ZONA-A`..`ZONA-D`, Stand `SM-*`
  - Maguwoharjo: Zona `MGW-A`..`MGW-C`, Stand `MGW-*`
  - SSA Bantul: Zona `SSA-A`..`SSA-B`, Stand `SSA-*`
  - CFD Sudirman: Zona `SDR-A`..`SDR-B`, Stand `SDR-*`
  - CFD Malioboro: Zona `MLB-A`..`MLB-B`, Stand `MLB-*`
  - Denggung: Zona `DNG-A`..`DNG-B`, Stand `DNG-*`
- Setiap kali menambah/mengubah kawasan di `src/lib/seed-data.ts`, **WAJIB sinkronkan 4 file sekaligus**:
  1. `src/lib/seed-data.ts` (Location, Zone, Stand, Product, `MapBoundary` untuk kompatibilitas, dan `ensureLocationsBackfilled`).
  2. `src/lib/locations-meta.ts` (`shortName`, `scheduleId`/`scheduleEn`, `noteId`/`noteEn`, `mapsUrl`, `igUrl`, dan `simStart` yang jatuh tepat di atas aspal jalan).
  3. `src/lib/sunmor-graph.ts` & `src/app/api/routing/route.ts` + `src/app/api/routing/multi/route.ts` (bila koridor Sunmor UGM berubah, perbarui `WALKWAY_NODES` dan rentang lat/lng `isInsideSunmorCore`).
  4. `prisma/seed.ts` (update log jumlah data jika berubah).
- **Format `openDays` untuk `src/lib/stand-status.ts`:** gunakan nama hari dipisah koma (mis. `"Sunday"` atau `"Saturday, Sunday"`). Parser mendukung ID/EN (`Minggu`/`Sunday`, `Sabtu`/`Saturday`, `"Every day"`).

### Langkah 4 — Aturan Aman Menjalankan Prisma Seed & MongoDB
- **MongoDB wajib mode Replica Set** karena transaksi Prisma MongoDB memerlukannya:
  - Untuk development lokal di laptop tim, pakai database lokal bawaan:
    ```powershell
    npm run db:local
    ```
    (menjalankan `scripts/mongo-local.mjs`, replica set 1 node `replicaSet=testset` di `127.0.0.1:27017`, data persisten di `.mongo-local/`).
  - Cek `.env` sebelum menjalankan `npx tsx prisma/seed.ts`!
    > **⚠️ PERINGATAN KERAS:** `prisma/seed.ts` memanggil `seedDatabase(prisma, { reset: true })` yang **MENGHAPUS seluruh data** koleksi sebelum seed ulang. **PASTIKAN `DATABASE_URL` di `.env` mengarah ke DB lokal/staging**, bukan database live produksi berisi data pedagang sungguhan!
- Bila mengubah `prisma/schema.prisma`, jalankan berurutan:
  ```powershell
  npx prisma generate
  npx prisma db push
  npx tsx prisma/seed.ts
  ```
- Catatan khusus `ensureSeeded()` di `src/lib/db.ts`: auto-seed **hanya berjalan jika koleksi `User` kosong (`count === 0`)**. Jadi setelah mengubah `src/lib/seed-data.ts` pada DB lokal yang sudah terisi, wajib jalankan `npx tsx prisma/seed.ts` agar perubahan masuk ke MongoDB!

### Langkah 5 — Verifikasi Wajib Setelah Ubah Data Peta/Prisma
1. Jalankan `npx tsc --noEmit` (harus **0 error**).
2. Buka `http://localhost:3000/` dan `http://localhost:3000/map` di browser.
3. Cek **setiap kawasan** yang diubah di dropdown peta (tunggu tile OSM tampil penuh): pastikan poligon & marker menempel di aspal jalan, tidak masuk rumah/gedung, dan **0 console/hydration error**.

---

## 4. Aturan Pengembangan UI, Peta, & Kode (Agar Konsisten di Semua Anggota Tim)

1. **Multi-Kawasan First:** Jangan hardcode `"Sunmor UGM"` di Beranda, Navbar, Footer, Peta, atau Katalog. Semua angka statistik, filter zona, peta, dan simulasi GPS harus dinamis mengikuti `locations` di database dan `getLocationMeta(slug)`.
2. **Dwibahasa (`src/lib/i18n.tsx`):** Setiap teks UI publik baru **wajib** ditambahkan ke kedua dictionary (`id` dan `en`) agar tombol ganti bahasa ID/EN tidak rusak atau balik ke teks lama.
3. **Leaflet Basemap & Zoom:**
   - Wajib pakai `https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png` dengan **`maxNativeZoom: 19`** dan `maxZoom: 20` (mencegah HTTP 400 di zoom 20).
   - **Jangan pakai CARTO basemap** (`basemaps.cartocdn.com`) tanpa API key karena akan menampilkan watermark `"API KEY REQUIRED"`.
4. **React 19 Hydration Hygiene:**
   - Jangan pernah meletakkan `<button>` di dalam `<button>` (termasuk card yang punya tombol bookmark/rute di dalamnya — gunakan `<div role="button" tabIndex={0} onKeyDown={...}>` untuk pembungkus luar).
   - Hindari `Math.random()` atau `new Date()` mentah saat render SSR komponen client tanpa sinkronisasi.
5. **Next.js 16 & Dev Server Safety:**
   - **⚠️ JANGAN jalankan `npm run build` ketika `npm run dev` sedang berjalan!** Menjalankan `next build` saat dev server aktif akan menimpa folder `.next/` dan membuat tampilan CSS rusak/unstyled sampai `npm run dev` di-restart.
   - Saat dev server aktif, cukup verifikasi dengan `npx tsc --noEmit` + uji browser. Jalankan `npm run lint` dan `npm run build` hanya setelah dev server dimatikan (sebelum push/PR).
   - Jika memakai API Next.js 16 yang tidak familiar, baca dulu panduan resmi di `node_modules/next/dist/docs/`.
6. **PowerShell (Windows) & Git Hygiene:**
   - Di Windows PowerShell 5.1, jangan gunakan `&&` atau `||` (gunakan `; if ($LASTEXITCODE -eq 0) { ... }`).
   - Untuk script pengolahan geometri/data, tulis file script sementara lalu jalankan daripada one-liner dengan banyak tanda kutip.
   - Folder `/research/`, `.mongo-local/`, dan `.env` **tidak boleh di-commit** (sudah di-ignore di `.gitignore` dan `"research"` sudah di-exclude di `tsconfig.json`).
   - Jangan hapus blok `<!-- BEGIN:nextjs-agent-rules -->` dan `<!-- BEGIN:nextjs-agent-upgrade -->` di `AGENTS.md`.

---

## 5. Cara Menjalankan Proyek di Laptop Anggota Tim Baru

```powershell
# 1. Install dependencies (otomatis menjalankan prisma generate via postinstall)
npm install

# 2. Buat file .env dari contoh
Copy-Item .env.example .env
# Untuk DB lokal cepat, isi DATABASE_URL di .env dengan:
# DATABASE_URL="mongodb://127.0.0.1:27017/titiklapak-v2?replicaSet=testset"
# JWT_SECRET="isi-secret-acak-minimal-32-karakter"

# 3. Terminal 1 — Jalankan MongoDB lokal (skip jika sudah pakai MongoDB Atlas / Scheduled Task)
npm run db:local

# 4. Terminal 2 — Sinkronkan skema & seed 6 kawasan + 15 zona + 66 stand
npx prisma db push
npx tsx prisma/seed.ts

# 5. Jalankan dev server
npm run dev
```

Akses aplikasi di `http://localhost:3000`.

### Akun Demo Seed (Hanya untuk Testing Lokal)
- **Admin:** `admin@smartsunmor.id` / `admin123`
- **Merchant:** `merchant@smartsunmor.id` / `merchant123`
- **Visitor:** `visitor@smartsunmor.id` / `visitor123`

---

## 6. Prompt Acuan untuk AI di Laptop Anggota Tim

Salin prompt pembuka ini setiap kali memulai sesi baru dengan AI (Antigravity / Cursor / Codex / Claude Code) agar AI langsung mengikuti standar yang sama:

```text
Baca AGENTS.md dan AI_HANDOFF.md di root proyek sebelum mengubah kode apa pun.
Ikuti SOP Prisma/MongoDB & geometri peta (wajib ambil koordinat jalan asli OSM + validasi point-in-polygon, jangan buat poligon kotak asal), jaga konsistensi 6 kawasan Sunmor & CFD Jogja (tanpa Alkid/Kranggan), update i18n ID & EN, dan jangan jalankan `npm run build` saat `npm run dev` sedang berjalan (pakai `npx tsc --noEmit`).

Tugas saya sekarang: [tulis tugas spesifik di sini]
```

---

## 7. Checklist Sebelum Commit / Push & Sisa Tugas Lomba Tim

### Checklist Sebelum Push
- [ ] `npx tsc --noEmit` lulus 0 error.
- [ ] Tidak ada file `.env`, `.mongo-local/`, atau file dari `research/` ikut ter-stage (`git status`).
- [ ] Jika mengubah `seed-data.ts`: sudah update `locations-meta.ts`, test `npx tsx prisma/seed.ts` di DB lokal, dan cek visual poligon + pin di `/map`.
- [ ] Jika mengubah teks UI: kedua bahasa `id` dan `en` di `src/lib/i18n.tsx` sudah diperbarui.
- [ ] Cek halaman yang disentuh di browser: 0 console error, 0 hydration error.

### Backlog Tim Menjelang Pengumpulan Lomba
1. **Isi Bukti Lapangan Asli (Penting untuk Penilaian Lomba):** Ganti placeholder `[n] responden`, `[x]%`, `[tanggal turun lapangan]`, dan kutipan wawancara di `src/lib/i18n.tsx` (tampil di Beranda & `/about`) dengan hasil survei + wawancara nyata tim. Jangan mengarang angka.
2. **Ganti Data & Foto Contoh dengan Data UMKM Asli:** Perbarui data stand/menu/harga/foto tampak depan di `src/lib/seed-data.ts` (atau via `/admin` & `/merchant`) dengan data asli hasil turun lapangan dengan izin pemilik.
3. **Rapikan Aksesibilitas Form Minor:** Tambahkan atribut `id`/`name` dan `<label htmlFor>` pada beberapa `<input>`/`<select>` di Beranda, Budget Hunter, dan sidebar `/map` untuk menghilangkan hint a11y Chromium DevTools.
4. **Keamanan Sebelum Deploy Publik:** Ganti password akun seed default (`admin123`, `merchant123`, `visitor123`) dan pakai `JWT_SECRET` kuat di environment variable Vercel/server.
