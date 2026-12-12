import React from "react";
import Link from "next/link";
import { MapPin, Mail, Globe, MessageCircle } from "lucide-react";

export function Footer() {
  return (
    <footer className="bg-[#E72B2B] text-[#F5EBDD] border-t-[1.5px] border-[#171717] px-6 sm:px-10 pt-12 pb-24 md:pb-12">
      <div className="grid grid-cols-1 md:grid-cols-12 gap-8 pb-10 border-b border-[#F5EBDD]/30">
        {/* Brand Column */}
        <div className="md:col-span-5 space-y-4">
          <div className="inline-flex flex-col leading-none bg-[#F5EBDD] text-[#171717] px-4 py-2.5 border-[1.5px] border-[#171717] editorial-shadow-sm">
            <span className="text-[11px] font-extrabold uppercase tracking-[0.22em]">
              SMART
            </span>
            <span className="text-2xl font-black uppercase tracking-[-0.04em] -mt-0.5">
              SUNMOR
            </span>
          </div>
          <p className="text-xs font-extrabold uppercase tracking-[0.14em] text-[#FFF9F0]">
            EXPLORE. DISCOVER. ENJOY SUNMOR.
          </p>
          <p className="text-sm text-[#F5EBDD]/90 max-w-sm leading-relaxed">
            Platform digital marketplace &amp; peta interaktif GPS untuk membantu
            pengunjung menemukan stand UMKM terbaik di kawasan Sunday Morning
            (Sunmor) UGM, Yogyakarta.
          </p>
        </div>

        {/* Navigation Links */}
        <div className="md:col-span-4 grid grid-cols-2 gap-6">
          <div className="space-y-2.5">
            <h4 className="text-xs font-extrabold uppercase tracking-[0.12em] text-[#FFF9F0]">
              Explore
            </h4>
            <ul className="space-y-2 text-sm text-[#F5EBDD]/90">
              <li>
                <Link href="/map" className="hover:underline font-medium">
                  Explore Map
                </Link>
              </li>
              <li>
                <Link href="/discover" className="hover:underline font-medium">
                  Discover UMKM
                </Link>
              </li>
              <li>
                <Link href="/#categories" className="hover:underline font-medium">
                  Categories
                </Link>
              </li>
              <li>
                <Link href="/about" className="hover:underline font-medium">
                  About Smart Sunmor
                </Link>
              </li>
            </ul>
          </div>

          <div className="space-y-2.5">
            <h4 className="text-xs font-extrabold uppercase tracking-[0.12em] text-[#FFF9F0]">
              Merchant &amp; Admin
            </h4>
            <ul className="space-y-2 text-sm text-[#F5EBDD]/90">
              <li>
                <Link href="/register" className="hover:underline font-medium">
                  Merchant Registration
                </Link>
              </li>
              <li>
                <Link href="/login" className="hover:underline font-medium">
                  Merchant Login
                </Link>
              </li>
              <li>
                <Link href="/merchant" className="hover:underline font-medium">
                  Merchant Dashboard
                </Link>
              </li>
              <li>
                <Link href="/admin" className="hover:underline font-medium">
                  Admin Console
                </Link>
              </li>
            </ul>
          </div>
        </div>

        {/* Contact & Social */}
        <div className="md:col-span-3 space-y-3">
          <h4 className="text-xs font-extrabold uppercase tracking-[0.12em] text-[#FFF9F0]">
            Sunmor UGM Hub
          </h4>
          <div className="space-y-2 text-sm text-[#F5EBDD]/90">
            <p className="flex items-start gap-2">
              <MapPin className="w-4 h-4 shrink-0 mt-0.5" />
              <span>Jl. Lembah UGM &amp; Jl. Olahraga, Bulaksumur, Sleman, DIY</span>
            </p>
            <p className="flex items-center gap-2">
              <Mail className="w-4 h-4 shrink-0" />
              <span>halo@smartsunmor.id</span>
            </p>
          </div>
          <div className="flex items-center gap-2.5 pt-2">
            <a
              href="#top"
              aria-label="Instagram Smart Sunmor"
              className="inline-flex items-center gap-1.5 rounded-full border-[1.5px] border-[#171717] bg-[#F5EBDD] text-[#171717] px-3 py-1 text-xs font-bold hover:bg-[#FFF9F0]"
            >
              <Globe className="w-3.5 h-3.5" /> @smartsunmor
            </a>
            <a
              href="#top"
              aria-label="WhatsApp Community"
              className="inline-flex items-center gap-1.5 rounded-full border-[1.5px] border-[#171717] bg-[#F5EBDD] text-[#171717] px-3 py-1 text-xs font-bold hover:bg-[#FFF9F0]"
            >
              <MessageCircle className="w-3.5 h-3.5" /> Info
            </a>
          </div>
        </div>
      </div>

      <div className="pt-6 flex flex-col sm:flex-row items-center justify-between gap-2 text-xs text-[#F5EBDD]/85 font-medium">
        <p>© 2026 SMART SUNMOR UGM · Yogyakarta Digital UMKM Marketplace</p>
        <p className="uppercase tracking-widest font-bold text-[10px]">
          FIND YOUR FAVORITE SPOT AT SUNMOR.
        </p>
      </div>
    </footer>
  );
}
