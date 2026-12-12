import Link from "next/link";
import { Shell } from "@/components/Shell";
import { MapPin, Clock, Navigation, Store } from "lucide-react";

export default function AboutPage() {
  return (
    <Shell>
      <section className="px-5 sm:px-10 py-12 space-y-10">
        <div className="max-w-3xl space-y-4">
          <span className="inline-block rounded-full border-[1.5px] border-[#171717] bg-[#E72B2B] text-[#FFF9F0] px-3.5 py-0.5 text-[10px] font-extrabold uppercase tracking-[0.14em]">
            ABOUT SMART SUNMOR UGM
          </span>
          <h1 className="text-3xl sm:text-5xl font-black uppercase tracking-tight leading-[1.02]">
            EXPLORE. DISCOVER. ENJOY SUNMOR.
          </h1>
          <p className="text-sm sm:text-base text-[#171717]/85 leading-relaxed">
            Sunday Morning (Sunmor) UGM adalah ikon pasar rakyat mingguan di
            Yogyakarta yang mempertemukan ratusan pedagang UMKM dengan mahasiswa
            dan masyarakat umum. Smart Sunmor hadir untuk mendigitalisasi
            pengalaman eksplorasi kawasan Jl. Lembah UGM, Jl. Olahraga, hingga
            Jl. Notonagoro.
          </p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
          <div className="bg-[#FFF9F0] border-[1.5px] border-[#171717] p-6 editorial-shadow-sm space-y-3">
            <div className="w-10 h-10 rounded-full border-[1.5px] border-[#171717] bg-[#E99A45] flex items-center justify-center">
              <MapPin className="w-5 h-5" />
            </div>
            <h2 className="text-base font-black uppercase">
              1. Temukan Kode Stand
            </h2>
            <p className="text-xs text-[#171717]/80 leading-relaxed">
              Setiap pedagang memiliki kode stand unik (seperti{" "}
              <strong>SM-B012</strong>) dan penanda zona A–D sehingga tidak lagi
              tersesat di tengah keramaian stand makanan, minuman, dan fashion.
            </p>
          </div>

          <div className="bg-[#FFF9F0] border-[1.5px] border-[#171717] p-6 editorial-shadow-sm space-y-3">
            <div className="w-10 h-10 rounded-full border-[1.5px] border-[#171717] bg-[#72966B] text-[#FFF9F0] flex items-center justify-center">
              <Clock className="w-5 h-5" />
            </div>
            <h2 className="text-base font-black uppercase">
              2. Cek Status &amp; Stok Live
            </h2>
            <p className="text-xs text-[#171717]/80 leading-relaxed">
              Pedagang memperbarui status buka/tutup, perpindahan lokasi, serta
              ketersediaan stok produk secara langsung lengkap dengan timestamp
              pembaruan.
            </p>
          </div>

          <div className="bg-[#FFF9F0] border-[1.5px] border-[#171717] p-6 editorial-shadow-sm space-y-3">
            <div className="w-10 h-10 rounded-full border-[1.5px] border-[#171717] bg-[#E72B2B] text-[#FFF9F0] flex items-center justify-center">
              <Navigation className="w-5 h-5" />
            </div>
            <h2 className="text-base font-black uppercase">
              3. Navigasi Pejalan Kaki GPS
            </h2>
            <p className="text-xs text-[#171717]/80 leading-relaxed">
              Ketahui posisi Anda (<em>&ldquo;YOU ARE HERE!&rdquo;</em>),
              batas kawasan resmi Sunmor UGM, stand terdekat, dan ikuti jalur
              pejalan kaki menuju stand tujuan.
            </p>
          </div>
        </div>

        <div className="bg-[#FFF9F0] border-[1.5px] border-[#171717] p-6 sm:p-8 flex flex-col sm:flex-row items-center justify-between gap-6">
          <div className="space-y-1">
            <h3 className="text-xl font-black uppercase">
              Siap Menjelajahi Sunmor UGM?
            </h3>
            <p className="text-xs text-[#171717]/75">
              Buka peta interaktif atau daftarkan stand UMKM Anda sekarang.
            </p>
          </div>
          <div className="flex flex-wrap gap-3">
            <Link
              href="/map"
              className="inline-flex items-center gap-2 rounded-full bg-[#171717] text-[#F5EBDD] border-[1.5px] border-[#171717] px-6 py-3 text-xs font-extrabold uppercase tracking-wider hover:bg-[#E72B2B]"
            >
              <MapPin className="w-4 h-4" /> Buka Peta
            </Link>
            <Link
              href="/register"
              className="inline-flex items-center gap-2 rounded-full bg-[#F5EBDD] text-[#171717] border-[1.5px] border-[#171717] px-6 py-3 text-xs font-extrabold uppercase tracking-wider hover:bg-[#E99A45]"
            >
              <Store className="w-4 h-4" /> Daftar UMKM
            </Link>
          </div>
        </div>
      </section>
    </Shell>
  );
}
