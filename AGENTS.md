<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

<!-- BEGIN:nextjs-agent-upgrade -->

## Next.js upgrade reminders

Upgrade reminders emitted by this project's installed Next.js CLI during `next dev` or `next build` are part of the `experimental.agentUpgrade` workflow. Follow these reminders' instructions while respecting user instructions declining upgrades.

<!-- END:nextjs-agent-upgrade -->

<!-- BEGIN:titiklapak-team-rules -->

## Aturan Kerja Tim & AI Handoff — TitikLapak v2

Sebelum mengubah kode, skema Prisma, seed, atau peta di repository ini, **WAJIB baca [`AI_HANDOFF.md`](./AI_HANDOFF.md)** agar cara kerja AI di seluruh anggota tim tetap konsisten.

### Ringkasan Aturan Wajib
1. **Objek Kawasan Aktif (6 Sunmor & CFD Jogja):** `sunmor-ugm` (Jl. Lingkar Timur Lembah UGM menerus ke **utara saja** di Jl. Wirata s.d. Plaza Agro), `sunmor-maguwoharjo`, `sunmor-ssa-bantul`, `cfd-sudirman`, `cfd-malioboro`, dan `sunmor-denggung`. **Jangan mengembalikan Alun-Alun Kidul (Alkid) atau Pasar Kranggan**, dan jangan hardcode tampilan/fitur hanya untuk Sunmor UGM.
2. **SOP Prisma & Geometri Peta (Wajib OSM + Validasi):**
   - Dilarang membuat poligon zona/batas kotak kasar secara manual yang menabrak rumah warga/gedung.
   - Wajib ambil geometri jalan asli dari OpenStreetMap (Overpass API), bentuk ribbon ketat (`±7.5–8.5 m` zona, `±10.5–11 m` batas), letakkan stand di sisi jalan (`±2.8–3.5 m`), dan validasi `pointInPolygon` untuk semua stand terhadap zona & batas kawasan.
   - Setiap perubahan lokasi/zona/stand harus sinkron di `src/lib/seed-data.ts`, `src/lib/locations-meta.ts`, `src/lib/sunmor-graph.ts` + `src/app/api/routing/**` (jika mengubah Sunmor UGM), dan `prisma/seed.ts`.
   - **Hati-hati sebelum menjalankan `npx tsx prisma/seed.ts`:** script ini memakai `reset: true` yang menghapus seluruh data DB. Pastikan `DATABASE_URL` di `.env` adalah DB lokal/staging.
3. **UI, Peta & i18n:**
   - Update kedua bahasa (`id` dan `en`) di `src/lib/i18n.tsx` setiap menambah/mengubah teks publik.
   - Gunakan OpenStreetMap tile dengan `maxNativeZoom: 19` (jangan gunakan CARTO tanpa API key).
   - Hindari nested `<button>` agar tidak memicu hydration error React 19.
   - Pertahankan logika status jujur sesuai jadwal (`src/lib/stand-status.ts`, timezone `Asia/Jakarta`).
4. **Verifikasi & Kebersihan Repo:**
   - **Jangan jalankan `npm run build` saat `npm run dev` sedang berjalan** (merusak `.next/` dev). Gunakan `npx tsc --noEmit` saat dev server aktif; jalankan `npm run build` hanya setelah dev server dihentikan.
   - Jangan commit `.env`, `.mongo-local/`, atau isi folder `research/` (sudah gitignored).
   - Jangan hapus blok `nextjs-agent-rules` atau `nextjs-agent-upgrade` di atas.

<!-- END:titiklapak-team-rules -->
