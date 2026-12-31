# TitikLapak

**Pencari booth UMKM Sunmor Jogja** — temukan booth favoritmu tanpa muter-muter.

🌐 **https://titiklapak.com**

TitikLapak memusatkan informasi booth UMKM di pasar Minggu pagi (Sunmor) dan
Car Free Day Yogyakarta yang selama ini tersebar di media sosial dan chat:
lokasi persis, kode stand, zona, menu, harga, jam buka, dan status buka
sesuai jadwal — lengkap dengan peta koridor dan estimasi rute jalan kaki.

Karya ini dibuat untuk **VibeIT 2026**, kompetisi Vibe Coding Landing Page
UMKM dari Program Studi Informatika Universitas Islam Indonesia
(Informatics Expo UII).

## Masalah yang dijawab

- Pengunjung tahu nama booth dari media sosial, tapi tidak tahu lokasi
  persisnya di tengah keramaian — booth pasar pagi tidak punya alamat tetap.
- Menu, harga, dan jam buka tidak jelas sebelum datang dan antre.
- Booth kecil yang belum viral kalah terlihat dibanding booth yang kebetulan
  dilewati; pedagang sulit ditemukan pelanggan baru.
- Info tersebar dan tidak konsisten, tidak ada sumber terpusat yang
  terstruktur.

Survei tim ke 11 pengunjung dan 1 penjual booth Sunmor:
5 dari 11 pengunjung pernah kesulitan menemukan booth viral dari media sosial, 3 dari 11
pernah batal beli karena booth tidak ketemu, dan minat memakai pencari booth
rata-rata 3,9 dari 5. Satu penjual yang kami survei belum punya promosi online dan bersedia ikut halaman online booth. Jumlah responden masih kecil - angka ini temuan awal,
bukan statistik final.

## Cakupan

6 kawasan pasar pagi dan CFD, 66 booth di katalog demo, 15 zona koridor jalan:

| Kawasan | Jadwal |
| --- | --- |
| Sunmor UGM (Jl. Lingkar Timur Lembah UGM – Jl. Wirata) | Minggu pagi |
| Sunmor Stadion Maguwoharjo | Minggu pagi |
| Sunmor SSA Bantul | Minggu pagi |
| CFD Jl. Jenderal Sudirman (depan RS Bethesda) | Minggu pagi |
| CFD Malioboro – Titik Nol Kilometer | Sabtu & Minggu pagi |
| Sunmor Lapangan Pemda Sleman / Denggung | Minggu pagi |

> **Catatan data:** sebagian data booth di katalog saat ini masih data
> contoh untuk keperluan demo. Pilot booth terverifikasi langsung di lokasi
> (nama, menu, harga, zona/kode stand, patokan, kontak — dicatat dengan izin
> pemilik) sedang dilengkapi; booth yang belum terverifikasi tidak diklaim
> sebagai data asli. Status buka dihitung dari jadwal booth dan pembaruan
> terakhir pedagang, bukan klaim real-time.

## Fitur

- **Katalog booth** — cari pakai bahasa sehari-hari ("makanan", "kopi",
  "pakaian") atau kode stand (mis. `SM-B012`), filter kawasan/zona/kategori/
  status/harga, dalam Bahasa Indonesia dan Inggris.
- **Detail booth** — menu, varian, harga, stok, zona, patokan, jam buka, dan
  waktu pembaruan terakhir.
- **Peta zona koridor** — peta Leaflet/OpenStreetMap mengikuti jalan aslinya,
  marker berkode stand, GPS/simulasi posisi, dan estimasi rute jalan kaki.
- **Status jujur sesuai jadwal** — di luar jam buka tampil tutup/belum buka
  beserta jadwal berikutnya (zona waktu Asia/Jakarta).
- **Putar Lapak** — roda putar untuk yang bingung mau jajan apa.
- **Pasar Quest** — check-in di booth tiap zona, kumpulkan stempel digital,
  unduh kartu untuk dibagikan.
- **Budget Hunter** — cari booth sesuai anggaran.
- **Chatbot Titi** - asisten AI (Groq) dengan guard, menjawab dari data booth yang ada.

- **Dashboard pedagang** — pedagang memperbarui status, catatan, menu, harga,
  stok, jam buka, dan titik lokasi booth-nya sendiri.
- **Simpan booth** — bookmark booth favorit setelah masuk akun.

## Tech Stack

- [Next.js 16](https://nextjs.org) (App Router) + React 19 + TypeScript
- Tailwind CSS 4, font Poppins
- Prisma 5 + MongoDB (replica set)
- Leaflet + OpenStreetMap
- Autentikasi JWT cookie httpOnly (`jose`) + hashing password `crypto.scrypt`

## Menjalankan di lokal

Prasyarat: Node.js 20+ dan MongoDB replica set (atau pakai MongoDB lokal
bawaan proyek di bawah).

```bash
npm install
```
-----
Buat file `.env` dari `.env.example`, isi variabel berikut (jangan commit
`.env`):

| Variabel | Keterangan |
| --- | --- |
| `DATABASE_URL` | Connection string MongoDB (Atlas atau replica set lokal) |
| `JWT_SECRET` | Secret acak yang kuat untuk menandatangani token login |

Kalau tidak punya MongoDB lokal, jalankan MongoDB lokal bawaan proyek
(replica set satu node di `127.0.0.1:27017`, data persisten di
`.mongo-local/`) di terminal terpisah:

```bash
npm run db:local
```
--
---------
Lalu jalankan dev server:

```bash
npm run dev
```

Buka http://localhost:3000.

> Di Windows PowerShell, kalau `npm` terblokir execution policy, pakai
> `npm.cmd` (mis. `npm.cmd run dev`).

Perintah lain:

```bash
npm run lint    # ESLint
npm test        # unit test logika murni (node:test)
npm run build   # prisma generate + build produksi
```

> ⚠️ Script seed (`prisma/seed.ts`) me-reset database target. Jangan
> menjalankannya ke database produksi/tim.

## Struktur singkat

```
src/app/          Halaman (beranda, katalog, peta, quest, detail booth,
                  dashboard pedagang, admin) + API routes
src/components/   Navbar, kartu booth, peta Leaflet, widget Putar Lapak /
                  Quest / Budget Hunter, chatbot Titi
src/lib/          i18n ID/EN, status booth sesuai jadwal, auth, seed data,
                  metadata kawasan, rate limit
prisma/           Skema database MongoDB
```

## Lisensi

[MIT](LICENSE) © Tim TitikLapak
