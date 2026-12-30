"use client";

import React from "react";
import Link from "next/link";
import {
  ShieldCheck,
  MapPin,
  Mail,
  Lock,
  Image as ImageIcon,
  UserCheck,
  ArrowLeft,
} from "lucide-react";
import { useLanguage } from "@/lib/i18n";

export function PrivacyContent() {
  const { lang } = useLanguage();
  const isEn = lang === "en";

  const sections = isEn
    ? [
        {
          icon: Mail,
          color: "bg-brick text-white",
          title: "1. Information We Collect",
          items: [
            "Account details: your name, email address, and encrypted password when you create a Visitor or MSME Merchant account.",
            "Merchant WhatsApp number: required when registering as a merchant so our team can verify booth details and coordinate operating updates.",
            "Booth & menu content: booth descriptions, opening hours, map pin locations, menus, prices, stock, and booth/product photos uploaded by merchants.",
            "Visitor activity: bookmarked booths and Pasar Quest stamps linked to your account.",
          ],
        },
        {
          icon: MapPin,
          color: "bg-leaf text-white",
          title: "2. How Location Access Is Used",
          items: [
            "Device location is requested only when you tap location features on the Zone Map, distance sorting, or Pasar Quest.",
            "Coordinates are used on the spot to detect the nearest Jogja Sunmor area, draw walking routes, and verify your presence right in front of a booth when claiming a stamp.",
            "We do not track your location in the background and do not store a history of your movements.",
            "You can deny or revoke location permission at any time in your browser settings.",
          ],
        },
        {
          icon: ImageIcon,
          color: "bg-sun text-ink",
          title: "3. On-Device Processing & Third-Party Services",
          items: [
            "Snack photos you add in the Pasar Quest Story Studio are processed entirely inside your browser to create your poster or video — they are never uploaded to our server.",
            "Interactive maps load map tiles from OpenStreetMap and walking paths from OSRM without sharing your account identity.",
            "Questions sent to Titi AI are processed only to answer questions about TitikLapak and Jogja Sunmor areas; chat conversations are not stored permanently in our database.",
          ],
        },
        {
          icon: Lock,
          color: "bg-ink text-white",
          title: "4. Security, Cookies & Data Protection",
          items: [
            "Passwords are stored as salted cryptographic hashes, never in plain text.",
            "Login sessions use secure HttpOnly cookies so scripts cannot read your session token.",
            "Basic IP-based rate limiting is applied on login and registration endpoints to protect accounts from brute-force attacks and spam.",
            "We never sell, rent, or trade your personal information (email, WhatsApp number, or location) to third parties for advertising.",
          ],
        },
        {
          icon: UserCheck,
          color: "bg-leaf text-white",
          title: "5. Your Rights & Controls",
          items: [
            "Update your password anytime from the Account page.",
            "Merchants can edit or remove booth details, menus, prices, and uploaded photos directly from the Merchant Dashboard.",
            "To request permanent deletion of your account or personal data, contact the TitikLapak team via our official contact channels on site or our repository page.",
          ],
        },
      ]
    : [
        {
          icon: Mail,
          color: "bg-brick text-white",
          title: "1. Data yang Kami Kumpulkan",
          items: [
            "Data akun: nama, alamat email, dan password terenkripsi saat kamu mendaftar sebagai Pengunjung atau Pedagang UMKM.",
            "Nomor WhatsApp pedagang: wajib diisi saat mendaftar sebagai pedagang UMKM untuk keperluan verifikasi booth dan koordinasi operasional.",
            "Data booth & menu: deskripsi usaha, hari & jam buka, titik pin peta, daftar menu, harga, stok, serta foto booth dan produk yang diunggah pedagang.",
            "Aktivitas pengunjung: daftar booth tersimpan (bookmark) dan stempel Pasar Quest yang terhubung ke akunmu.",
          ],
        },
        {
          icon: MapPin,
          color: "bg-leaf text-white",
          title: "2. Penggunaan Akses Lokasi",
          items: [
            "Lokasi perangkat hanya diminta saat kamu mengaktifkan fitur lokasi di Peta Zona, cek jarak booth, atau Pasar Quest.",
            "Koordinat digunakan langsung untuk mendeteksi kawasan Sunmor terdekat, menampilkan rute jalan kaki, serta memverifikasi kehadiran di depan stand saat klaim stempel.",
            "Kami tidak melacak lokasimu di latar belakang dan tidak menyimpan riwayat pergerakan pengguna.",
            "Kamu bisa menolak atau mencabut izin lokasi kapan saja melalui pengaturan browser perangkatmu.",
          ],
        },
        {
          icon: ImageIcon,
          color: "bg-sun text-ink",
          title: "3. Pemrosesan di Perangkat & Layanan Pihak Ketiga",
          items: [
            "Foto jajanan yang kamu pilih di Studio Konten Pasar Quest diproses sepenuhnya di browser perangkatmu untuk membuat poster atau video — foto tersebut tidak dikirim ke server kami.",
            "Peta interaktif menampilkan ubin peta dari OpenStreetMap dan jalur jalan kaki dari OSRM tanpa mengirimkan data identitas akunmu.",
            "Pertanyaan ke Titi AI diproses sebatas menjawab topik seputar TitikLapak dan kawasan Sunmor Jogja; riwayat percakapan tidak disimpan secara permanen di database.",
          ],
        },
        {
          icon: Lock,
          color: "bg-ink text-white",
          title: "4. Keamanan, Cookie & Perlindungan Data",
          items: [
            "Password disimpan dalam bentuk hash terenkripsi, tidak pernah disimpan dalam bentuk teks biasa.",
            "Sesi masuk menggunakan cookie HttpOnly agar token sesi terlindungi dari akses skrip tidak sah.",
            "Pembatasan percobaan (rate limit) diterapkan pada halaman masuk dan pendaftaran untuk mencegah penyalahgunaan akun dan spam.",
            "Kami tidak pernah menjual, menyewakan, atau membagikan data pribadimu (email, nomor WhatsApp, maupun lokasi) kepada pihak ketiga untuk keperluan iklan.",
          ],
        },
        {
          icon: UserCheck,
          color: "bg-leaf text-white",
          title: "5. Kontrol & Hak Pengguna",
          items: [
            "Kamu dapat mengganti password kapan saja melalui halaman Akun.",
            "Pedagang UMKM dapat mengubah atau menghapus data booth, menu, harga, dan foto yang diunggah langsung dari Dashboard Pedagang.",
            "Untuk permintaan penghapusan akun atau data pribadi secara permanen, silakan hubungi tim pengelola TitikLapak melalui kontak resmi kami.",
          ],
        },
      ];

  return (
    <section className="py-8 sm:py-12 max-w-4xl mx-auto space-y-8">
      <div>
        <Link
          href="/"
          className="inline-flex items-center gap-2 rounded-full border-2 border-ink bg-card px-4 py-2 text-xs font-extrabold uppercase tracking-wider hover:bg-sun transition-colors mb-5"
        >
          <ArrowLeft className="w-3.5 h-3.5" />
          {isEn ? "Back to Home" : "Kembali ke Beranda"}
        </Link>

        <div className="space-y-3">
          <span className="inline-flex items-center gap-2 text-xs font-extrabold tracking-[0.14em] uppercase text-brick">
            <span className="w-6 h-[3px] rounded-full bg-sun inline-block" />
            {isEn ? "PRIVACY POLICY" : "KEBIJAKAN PRIVASI"}
          </span>
          <h1 className="font-display font-black text-3xl sm:text-5xl tracking-tight text-ink leading-[1.06]">
            {isEn
              ? "How TitikLapak Protects Your Data"
              : "Cara TitikLapak Menjaga Datamu"}
          </h1>
          <p className="text-sm sm:text-base text-ink-2 leading-relaxed max-w-2xl">
            {isEn
              ? "We collect only the information needed to help you explore Jogja's Sunmor booths, save favorites, claim stamps, and manage MSME stalls."
              : "Kami hanya mengumpulkan data yang benar-benar diperlukan untuk membantumu menjelajahi booth Sunmor Jogja, menyimpan favorit, klaim stempel, dan mengelola lapak UMKM."}
          </p>
          <p className="text-xs font-semibold text-ink-2/80 inline-flex items-center gap-1.5">
            <ShieldCheck className="w-4 h-4 text-leaf shrink-0" />
            {isEn
              ? "Effective date: December 30, 2026 · TitikLapak Yogyakarta"
              : "Berlaku sejak: 30 Desember 2026 · TitikLapak Yogyakarta"}
          </p>
        </div>
      </div>

      <div className="space-y-4">
        {sections.map((sec) => {
          const Icon = sec.icon;
          return (
            <article
              key={sec.title}
              className="rounded-3xl bg-card border-2 border-ink p-5 sm:p-7 shadow-[0_4px_0_rgba(23,53,43,0.85)] space-y-3.5"
            >
              <div className="flex items-center gap-3">
                <div
                  className={`w-10 h-10 rounded-2xl border-2 border-ink grid place-items-center shrink-0 ${sec.color}`}
                >
                  <Icon className="w-5 h-5" />
                </div>
                <h2 className="font-display text-lg sm:text-xl font-black text-ink tracking-tight">
                  {sec.title}
                </h2>
              </div>
              <ul className="space-y-2 text-sm text-ink-2 leading-relaxed pl-1">
                {sec.items.map((item) => (
                  <li key={item} className="flex items-start gap-2.5">
                    <span className="w-1.5 h-1.5 rounded-full bg-brick mt-2 shrink-0" />
                    <span>{item}</span>
                  </li>
                ))}
              </ul>
            </article>
          );
        })}
      </div>

      <div className="rounded-3xl bg-paper-2 border-2 border-line p-5 sm:p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="space-y-1">
          <p className="font-display font-black text-lg text-ink">
            {isEn ? "Questions about your privacy?" : "Ada pertanyaan soal privasi?"}
          </p>
          <p className="text-xs sm:text-sm text-ink-2">
            {isEn
              ? "Learn more about how TitikLapak verifies booth data on our About page."
              : "Pelajari juga bagaimana TitikLapak mengelola dan memverifikasi data booth di halaman Tentang."}
          </p>
        </div>
        <Link
          href="/about"
          className="inline-flex items-center justify-center rounded-full bg-ink text-white border-2 border-ink px-5 py-2.5 text-xs font-extrabold uppercase tracking-wider hover:bg-leaf transition-colors shrink-0 self-start sm:self-auto"
        >
          {isEn ? "About TitikLapak" : "Tentang TitikLapak"}
        </Link>
      </div>
    </section>
  );
}
