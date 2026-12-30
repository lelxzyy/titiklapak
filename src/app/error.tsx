"use client";

import React, { useEffect } from "react";
import Link from "next/link";
import Image from "next/image";
import { Shell } from "@/components/Shell";
import { RotateCcw, Home } from "lucide-react";

export default function AppError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  useEffect(() => {
    console.error("AppError boundary caught:", error);
  }, [error]);

  return (
    <Shell>
      <section className="py-12 sm:py-20 max-w-lg mx-auto px-2">
        <div className="bg-card border-2 border-ink rounded-3xl shadow-[0_6px_0_rgba(23,53,43,0.88)] overflow-hidden text-center">
          <div className="h-1.5 bg-gradient-to-r from-brick via-sun to-leaf" />
          <div className="px-6 py-9 sm:px-9 sm:py-11 space-y-5">
            <div className="w-14 h-14 mx-auto rounded-2xl border-2 border-ink bg-paper flex items-center justify-center shadow-[0_3px_0_#17352b]">
              <Image
                src="/titiklapak-logo-teal.png"
                alt="TitikLapak"
                width={44}
                height={44}
                className="w-9 h-9 object-contain"
              />
            </div>

            <div className="space-y-2">
              <span className="inline-block rounded-full bg-[#f8e2dc] border border-brick/40 px-3 py-1 text-xs font-bold uppercase tracking-wider text-brick">
                Gangguan Sementara
              </span>
              <h1 className="font-display text-2xl sm:text-3xl font-bold tracking-tight text-ink">
                Halaman sedang mengalami kendala
              </h1>
              <p className="text-sm text-ink-2 leading-relaxed max-w-md mx-auto">
                Maaf, terjadi gangguan sementara saat memuat data. Coba muat ulang halaman ini atau kembali ke Beranda.
              </p>
            </div>

            <div className="flex flex-col sm:flex-row items-center justify-center gap-2.5 pt-2">
              <button
                type="button"
                onClick={reset}
                className="w-full sm:w-auto min-h-[44px] inline-flex items-center justify-center gap-2 rounded-full bg-leaf text-white border-2 border-ink px-6 py-2.5 text-sm font-semibold shadow-[0_3px_0_#17352b] hover:-translate-y-px transition-transform cursor-pointer"
              >
                <RotateCcw className="w-4 h-4" />
                <span>Coba Lagi</span>
              </button>
              <Link
                href="/"
                className="w-full sm:w-auto min-h-[44px] inline-flex items-center justify-center gap-2 rounded-full bg-paper-2 text-ink border-2 border-ink px-5 py-2.5 text-sm font-semibold hover:bg-sun transition-colors"
              >
                <Home className="w-4 h-4" />
                <span>Ke Beranda</span>
              </Link>
            </div>
          </div>
        </div>
      </section>
    </Shell>
  );
}
