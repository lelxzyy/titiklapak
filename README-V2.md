# TitikLapak v2 â€” Tema "Papan Wayfinding Pasar Pagi"

Folder ini adalah salinan proyek TitikLapak yang sekarang
(Next.js 16 + React 19 + TypeScript + Tailwind CSS 4 + Prisma/MongoDB +
Leaflet), dengan lapisan tampilan dan pengalaman pengguna dibangun ulang.
Backend, API, autentikasi, dashboard merchant/admin, dan peta Leaflet
tetap memakai kode yang sama â€” yang berubah adalah identitas visual,
bahasa, dan kejujuran status.

Folder proyek lama (`D:\Projek-projek\TitikLapak\titiklapak`) tidak diubah.

## Yang berubah di v2

- **Identitas visual sendiri**, bukan lagi gaya referensi Pinterest:
  kartu booth berbentuk karcis lapak (perforasi, kode stand besar),
  warna zona Aâ€“D konsisten di kartu/peta/detail, kertas krem + hijau daun
  + kuning matahari terbit, font Plus Jakarta Sans + Fraunces.
- **Bahasa Indonesia penuh** di halaman publik: hero, katalog, detail
  status, halaman Masalah & Bukti, navigasi, footer, login.
- **Objek dipersempit ke pilot Sunmor UGM.** Alkid dan Pasar Kranggan
  tampil sebagai roadmap "Segera hadir", bukan kawasan aktif.
- **Status buka jujur mengikuti jadwal** (`src/lib/stand-status.ts`,
  zona waktu Asia/Jakarta): manual OPEN di luar hari/jam jadwal tampil
  "Tutup Â· Buka Minggu 06:00" atau "Belum buka", bukan OPEN NOW.
  Status manual libur/pindah/tutup tetap menang dari jadwal.
- **Pencarian paham bahasa sehari-hari**: makanan, minuman, pakaian,
  kopi, camilan, kerajinan, aksesoris (kamus sinonim di DiscoverClient),
  plus filter harga maksimum, pengurutan, dan empty state berisi saran.
- **Section Masalah & Bukti** di homepage dan halaman /about â€” masih
  placeholder `[n] responden`, `[x]%`, kutipan kosong. Wajib diisi dari
  survei dan wawancara asli sebelum lomba; jangan mengarang angka.
- **Tombol demo 1-klik di halaman login dihapus**, tautan Admin Console
  dan link sosial mati di footer dihapus.
- Navigasi bawah khusus HP: Beranda, Cari, Peta, Simpan, Akun.

## Menjalankan

Butuh Node.js (di laptop ini tersedia di
`D:\laragon\bin\nodejs\node-v22.17.0-win-x64`) dan file `.env` berisi
`DATABASE_URL` (MongoDB) dan `JWT_SECRET` â€” lihat `.env.example`.
File `.env` proyek lama sengaja tidak ikut disalin; salin sendiri bila
ingin memakai database yang sama, atau buat database baru untuk v2.

```powershell
$env:Path = "D:\laragon\bin\nodejs\node-v22.17.0-win-x64;$env:Path"
cd "D:\Projek-projek\TitikLapak v2"
npm install
npm run dev
```

Buka http://localhost:3000

## Catatan data

- Warna dan nama zona/kategori di `src/lib/seed-data.ts` sudah disamakan
  dengan tema v2, tetapi database lama yang sudah ter-seed tidak berubah
  otomatis. Untuk database baru, seed akan memakai nilai v2. Untuk database
  lama, perbarui warna/nama zona lewat dashboard admin atau reseed dengan
  hati-hati (reseed menghapus data).
- Data booth yang ada masih data contoh. Ganti dengan data nyata hasil
  turun lapangan Sunmor (nama, menu, harga, zona/kode, patokan, kontak
  dengan izin pemilik, foto asli) sebelum pengumpulan lomba.
- Akun seed demo dari proyek lama masih ada di database/seed. Ganti
  password-nya dan jangan tampilkan akses demo di publik.
- Sebagian label di halaman peta/merchant/admin masih bahasa Inggris;
  halaman publik utama sudah bahasa Indonesia.

## Database lokal (sudah disiapkan)

Folder v2 sudah dilengkapi MongoDB lokal khusus development:

- scripts/mongo-local.mjs + script npm.cmd run db:local (mongodb-memory-server, replica set 1 node di 127.0.0.1:27017, data persisten di folder .mongo-local).
- File .env lokal sudah dibuat menunjuk database titiklapak-v2 (replicaSet=testset) dengan JWT_SECRET acak. Database ini terpisah dari database live.
- Di laptop ini Mongo lokal juga dijalankan otomatis lewat Scheduled Task TitikLapakV2Mongo saat logon. Kalau task itu jalan, jangan jalankan db:local lagi (port bentrok).
- Auto-seed mengisi data contoh saat request pertama ke database kosong.

Kalau nanti mau memakai database live/Atlas, ganti DATABASE_URL di .env â€” sadari perubahan data akan mengenai database tersebut.
