# TITIK LAPAK — Digital Marketplace & Interactive Map UMKM

**Titik Lapak** adalah platform marketplace digital dan peta interaktif berbasis GPS untuk membantu pengunjung menemukan lapak/stand UMKM di kawasan pasar rakyat dan kuliner (dimulai dari **Sunmor UGM**, **Alun-Alun Kidul (Alkid)**, dan **Pasar Kranggan & Tugu Yogyakarta**, serta dapat diperluas ke kawasan lainnya).

---

## Permasalahan yang Diselesaikan

1. **Sulit Menemukan Lokasi Pedagang** — Setiap lapak memiliki kode unik (contoh: `SM-B012`, `AK-001`, `KR-001`), pengelompokan zona, serta marker langsung di peta interaktif.
2. **Status Buka/Tutup & Stok Tidak Pasti** — Pedagang dapat memperbarui status operasional (`OPEN`, `CLOSED`, `NOT_OPEN_YET`, `TEMPORARILY_UNAVAILABLE`, `RELOCATED`) beserta catatan dan stok produk (`AVAILABLE`, `LIMITED_STOCK`, `SOLD_OUT`) secara real-time dengan timestamp pembaruan.
3. **Navigasi & Batas Kawasan** — Pengunjung dapat melihat posisi saat ini (*"YOU ARE HERE!"*), zona lokasi, batas kawasan pasar, stand terdekat, serta rute pejalan kaki menuju stand tujuan.

---

## Fitur Utama

- **Beranda Editorial (`/`):** Tampilan *Editorial Marketplace* dengan palet **Vibrant Red (`#E72B2B`)**, **Warm Cream (`#F5EBDD`)**, **Deep Black (`#171717`)**, tipografi **Poppins**, pencarian cepat, kategori visual, *Featured UMKM*, *Open Now* (dengan deteksi jarak GPS), serta pemilih multi-kawasan.
- **Peta Digital Interaktif (`/map`):**
  - Dibangun menggunakan **Leaflet.js** + **OpenStreetMap**.
  - Multi-location switcher (**Sunmor UGM**, **Alun-Alun Kidul**, **Pasar Kranggan & Tugu**, atau semua lokasi).
  - Poligon batas kawasan dan pembagian zona.
  - Mode **Gunakan GPS** (`watchPosition`), **Simulasi Lokasi**, dan **Pilih Posisi Manual** di peta agar mudah diuji dari mana saja.
  - Navigasi pejalan kaki melalui `/api/routing` (graf walkway internal untuk kawasan Sunmor UGM dan OSRM foot router untuk kawasan lainnya).
- **Direktori & Filter UMKM (`/discover`):** Pencarian berdasarkan nama produk, nama pedagang, atau kode stand, serta filter kategori, kawasan pasar, zona, dan status buka/tutup.
- **Detail Stand & Katalog Produk (`/stands/[code]`):** Informasi lengkap stand, jadwal operasional, status terkini, daftar menu/produk dengan harga & status stok, tombol **SIMPAN (Bookmark)**, serta tombol **FIND THIS STAND** yang langsung mengarahkan ke marker stand di peta.
- **Bookmark / Stand Tersimpan (`/saved`):** Pengunjung yang login dapat menyimpan stand favorit ke MongoDB dan mengaksesnya kembali kapan saja.
- **Akun & Autentikasi (`/login`, `/register`, `/account`):** Autentikasi berbasis JWT HTTP-only cookie (`jose`) dengan Password Hashing (`crypto.scryptSync`), toggle lihat/sembunyikan password, dan Role-Based Access Control (`VISITOR`, `MERCHANT`, `ADMIN`).
- **Merchant Dashboard (`/merchant`):** Kontrol status operasional 1-klik, pembaruan catatan stand, manajemen produk & stok cepat (`-1`/`+1`/`+5`/`Habis`), editor profil & jam operasional, serta pemilih koordinat peta.
- **Admin Console (`/admin`):** Ringkasan statistik, monitoring status & verifikasi stand, manajemen akun & role, manajemen kategori & stok produk, serta manajemen kawasan/lokasi pasar, zona, dan poligon batas area.
---
---
---
---

## Tech Stack

- **Frontend:** Next.js 16 (App Router, Turbopack), React 19, TypeScript, Tailwind CSS v4, Poppins (`next/font/google`), Lucide Icons
- **Map & Routing:** Leaflet.js, OpenStreetMap, internal pedestrian walkway graph (`src/lib/sunmor-graph.ts`) + OSRM foot router
- **Backend & Auth:** Next.js Route Handlers (`src/app/api/**`), `jose` (JWT), Node.js `crypto.scryptSync`
- **Database:** MongoDB via Prisma ORM (`prisma/schema.prisma`)

---

## Panduan Review Cepat (Demo Accounts)

Halaman `/login` menyediakan tombol **Quick Demo Access (1-Click)** untuk memudahkan pengujian seluruh role:

| Role | Email | Password | Halaman Utama |
|---|---|---|---|
| **Visitor** | `visitor@smartsunmor.id` | `visitor123` | `/saved`, `/account`, `/map` |
| **Merchant** | `merchant@smartsunmor.id` | `merchant123` | `/merchant` (kelola `SM-B012`, `SM-D002`, `SM-B008`) |
| **Admin** | `admin@smartsunmor.id` | `admin123` | `/admin` |

> **Tips Menguji Peta & Navigasi:**
> Buka `/map`, pilih kawasan (mis. *Sunmor UGM* atau *Alun-Alun Kidul*), klik tombol **Simulasi**, lalu klik salah satu marker stand (mis. `SM-B012`) dan tekan **Mulai Navigasi** / **Navigate Here** untuk melihat jalur pejalan kaki dan estimasi waktu tempuh.

---

## Menjalankan Secara Lokal

### 1. Prasyarat
- Node.js 20+
- MongoDB yang berjalan sebagai **Replica Set** (MongoDB Atlas atau MongoDB lokal dengan `--replSet rs0`, karena Prisma MongoDB membutuhkan transaksi replica set)

### 2. Instalasi & Konfigurasi Environment
```bash
npm install
cp .env.example .env
```
Isi `.env` dengan connection string MongoDB Anda:
```env
DATABASE_URL="mongodb+srv://<username>:<password>@<cluster>.mongodb.net/smartsunmor?retryWrites=true&w=majority"
JWT_SECRET="ganti-dengan-secret-acak"
```

### 3. Sinkronisasi Database & Seed Data
```bash
npx prisma db push
npx tsx prisma/seed.ts
```
*(Aplikasi juga memiliki auto-seed via `ensureSeeded()` pada request pertama jika koleksi masih kosong.)*

### 4. Jalankan Server Development
```bash
npm run dev
```
Buka [http://localhost:3000](http://localhost:3000).

### 5. Build & Lint
```bash
npm run lint
npm run build
```

---

## Deploy di Vercel

1. Hubungkan repository GitHub ke Vercel.
2. Tambahkan Environment Variables di Vercel Project Settings:
   - `DATABASE_URL` (atau `MONGODB_URI`) — connection string MongoDB Atlas (pastikan Network Access mengizinkan `0.0.0.0/0`).
   - `JWT_SECRET` — secret acak untuk signing session cookie.
3. Build command sudah dikonfigurasi di `package.json`: `prisma generate && next build`.
4. Cek status koneksi database setelah deploy melalui endpoint `/api/health`.
