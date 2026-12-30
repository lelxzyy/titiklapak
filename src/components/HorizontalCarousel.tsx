"use client";

import React, { useCallback, useEffect, useRef, useState } from "react";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { useLanguage } from "@/lib/i18n";

interface HorizontalCarouselProps {
  children: React.ReactNode;
  ariaLabel: string;
  gapClass?: string;
}

/**
 * Slider / carousel geser horizontal ala Shopee:
 * - Di HP (< sm): murni geser / seret sentuhan layar (tanpa tombol panah),
 *   dengan 2 kartu penuh + sedikit intipan kartu ke-3 sebagai penanda geser
 * - Di tablet & desktop (>= sm): tombol panah bulat putih bersih di luar tepi kartu
 *   sehingga tidak pernah menindih badge/teks di dalam kartu
 * - Semua kartu dipaksa tinggi seragam (items-stretch)
 */
export function HorizontalCarousel({
  children,
  ariaLabel,
  gapClass = "gap-2.5 sm:gap-4",
}: HorizontalCarouselProps) {
  const { lang } = useLanguage();
  const trackRef = useRef<HTMLDivElement | null>(null);
  const [canLeft, setCanLeft] = useState(false);
  const [canRight, setCanRight] = useState(true);

  const updateScrollState = useCallback(() => {
    const el = trackRef.current;
    if (!el) return;
    setCanLeft(el.scrollLeft > 8);
    setCanRight(el.scrollLeft + el.clientWidth < el.scrollWidth - 8);
  }, []);

  useEffect(() => {
    updateScrollState();
    const el = trackRef.current;
    if (!el) return;
    const ro = new ResizeObserver(updateScrollState);
    ro.observe(el);
    window.addEventListener("resize", updateScrollState);
    return () => {
      ro.disconnect();
      window.removeEventListener("resize", updateScrollState);
    };
  }, [updateScrollState]);

  const scrollByStep = (dir: -1 | 1) => {
    const el = trackRef.current;
    if (!el) return;
    const step = Math.max(240, el.clientWidth);
    el.scrollBy({ left: dir * step, behavior: "smooth" });
  };

  return (
    <div className="relative min-w-0 w-full group/carousel">
      {/* Tombol panah gaya Shopee — center presisi di tepi luar kiri/kanan (khusus tablet & desktop) */}
      <button
        type="button"
        onClick={() => scrollByStep(-1)}
        disabled={!canLeft}
        aria-label={lang === "en" ? `Scroll ${ariaLabel} left` : `Geser ${ariaLabel} ke kiri`}
        className={`hidden sm:flex items-center justify-center absolute left-0 -translate-x-1/2 top-1/2 -translate-y-1/2 z-20 w-10 h-10 lg:w-11 lg:h-11 rounded-full bg-white text-ink border border-ink/15 shadow-[0_4px_16px_rgba(23,53,43,0.16)] transition-all duration-200 cursor-pointer ${
          canLeft
            ? "opacity-100 hover:bg-paper hover:border-ink/35 hover:text-brick hover:scale-105 hover:shadow-[0_8px_22px_rgba(23,53,43,0.22)] active:scale-95"
            : "opacity-0 pointer-events-none scale-90"
        }`}
      >
        <ChevronLeft className="w-5 h-5 stroke-[2.25] -translate-x-[1px]" />
      </button>

      <button
        type="button"
        onClick={() => scrollByStep(1)}
        disabled={!canRight}
        aria-label={lang === "en" ? `Scroll ${ariaLabel} right` : `Geser ${ariaLabel} ke kanan`}
        className={`hidden sm:flex items-center justify-center absolute right-0 translate-x-1/2 top-1/2 -translate-y-1/2 z-20 w-10 h-10 lg:w-11 lg:h-11 rounded-full bg-white text-ink border border-ink/15 shadow-[0_4px_16px_rgba(23,53,43,0.16)] transition-all duration-200 cursor-pointer ${
          canRight
            ? "opacity-100 hover:bg-paper hover:border-ink/35 hover:text-brick hover:scale-105 hover:shadow-[0_8px_22px_rgba(23,53,43,0.22)] active:scale-95"
            : "opacity-0 pointer-events-none scale-90"
        }`}
      >
        <ChevronRight className="w-5 h-5 stroke-[2.25] translate-x-[1px]" />
      </button>

      {/* Track horizontal scrollable: di HP cukup seret/swipe sentuhan layar */}
      <div
        ref={trackRef}
        onScroll={updateScrollState}
        role="region"
        aria-label={ariaLabel}
        className={`flex items-stretch ${gapClass} overflow-x-auto snap-x snap-proximity sm:snap-mandatory scroll-smooth overscroll-x-contain no-scrollbar py-2`}
      >
        {children}
      </div>
    </div>
  );
}
