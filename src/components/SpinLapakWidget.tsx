"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import Image from "next/image";
import { Dices, Navigation, Sparkles, Store } from "lucide-react";
import { formatIDR } from "@/lib/stand-status";
import { isDataImageUrl, safeImageSrc } from "@/lib/validators";
import { useLanguage } from "@/lib/i18n";
import { StandStatusBadge } from "./StatusBadge";

export interface SpinStandItem {
  code: string;
  name: string;
  image: string;
  category: { name: string };
  zone: { code: string; name: string };
  location?: { slug: string; name: string } | null;
  minPrice?: number | null;
  isSample?: boolean | null;
  computedStatus: {
    status: string;
    isOpenNow: boolean;
  };
}

export function SpinLapakWidget({ stands }: { stands: SpinStandItem[] }) {
  const { lang } = useLanguage();
  const isEn = lang === "en";

  const openStands = useMemo(
    () => stands.filter((s) => s.computedStatus.isOpenNow),
    [stands]
  );

  const [spinning, setSpinning] = useState(false);
  const [currentIdx, setCurrentIdx] = useState<number>(0);
  const [hasSpun, setHasSpun] = useState(false);
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    return () => {
      if (timerRef.current) clearTimeout(timerRef.current);
    };
  }, []);

  const selected = openStands[currentIdx] ?? null;

  function spin() {
    if (spinning || openStands.length === 0) return;
    if (timerRef.current) clearTimeout(timerRef.current);

    setSpinning(true);
    setHasSpun(true);

    const targetIdx = Math.floor(Math.random() * openStands.length);
    const totalTicks = 16;
    let tick = 0;

    const step = () => {
      tick++;
      if (tick >= totalTicks) {
        setCurrentIdx(targetIdx);
        setSpinning(false);
        return;
      }
      setCurrentIdx((prev) => (prev + 1) % openStands.length);
      const delay = 55 + tick * 16;
      timerRef.current = setTimeout(step, delay);
    };

    step();
  }

  return (
    <div className="min-w-0 bg-card border-2 border-ink rounded-3xl shadow-[0_4px_0_#17352b] p-5 sm:p-7 flex flex-col justify-between gap-5 h-full">
      <div className="space-y-2">
        <span className="inline-flex items-center gap-1.5 rounded-full border-2 border-ink bg-sun text-ink px-3 py-0.5 text-[11px] font-black uppercase tracking-wider">
          <Dices className="w-3.5 h-3.5" />{" "}
          {isEn ? "SPIN THE BOOTH!" : "PUTAR LAPAK!"}
        </span>
        <h3 className="font-display text-2xl sm:text-3xl font-black tracking-tight text-ink leading-tight">
          {isEn ? "Don't Know What to Buy?" : "Bingung Mau Jajan Apa?"}
        </h3>
        <p className="text-xs sm:text-sm text-ink-2 leading-relaxed">
          {isEn
            ? "Spin the wheel to pick one open booth at random, then follow the walking route."
            : "Putar roda untuk memilih satu booth yang sedang buka secara acak, lalu langsung ikuti rutenya."}
        </p>
      </div>

      {selected ? (
        <div
          className={`border-2 border-ink rounded-2xl bg-paper p-3.5 flex items-center gap-3.5 transition-transform ${
            spinning ? "scale-[0.98]" : "scale-100"
          }`}
        >
          <div className="relative w-20 h-20 sm:w-24 sm:h-24 shrink-0 border-2 border-ink rounded-xl bg-card overflow-hidden">
            <Image
              src={safeImageSrc(selected.image)}
              alt={selected.name}
              fill
              unoptimized={isDataImageUrl(safeImageSrc(selected.image))}
              sizes="96px"
              className="object-cover"
            />
          </div>
          <div className="min-w-0 flex-1 space-y-1">
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="text-[11px] font-black text-brick">
                {selected.code}
              </span>
              <StandStatusBadge status={selected.computedStatus.status} compact />
              {selected.isSample && (
                <span className="inline-flex items-center rounded-full bg-paper-2 text-ink-2 border border-ink/25 px-2 py-0.5 text-[10px] font-bold">
                  {isEn ? "Sample data" : "Data contoh"}
                </span>
              )}
            </div>
            <p className="text-sm sm:text-base font-black text-ink truncate">
              {selected.name}
            </p>
            <p className="text-xs font-semibold text-ink-2 truncate">
              {selected.location?.name ?? "Sunmor Jogja"} · {selected.zone.code}
              {selected.minPrice
                ? ` · ${isEn ? "From" : "Mulai"} ${formatIDR(selected.minPrice)}`
                : ""}
            </p>
          </div>
        </div>
      ) : (
        <div className="border-2 border-line rounded-2xl bg-paper p-5 text-center space-y-2.5">
          <p className="text-xs sm:text-sm font-bold text-ink">
            {isEn
              ? "No booths are open right now, try again Sunday morning"
              : "Belum ada lapak yang buka, coba lagi Minggu pagi"}
          </p>
          <Link
            href="/discover"
            className="inline-flex items-center gap-1.5 rounded-full bg-paper-2 text-ink border-2 border-ink px-4 py-1.5 text-[11px] font-extrabold uppercase tracking-wider hover:bg-sun transition-colors"
          >
            {isEn ? "View Catalog →" : "Lihat Katalog →"}
          </Link>
        </div>
      )}

      <div className="flex flex-col sm:flex-row gap-2.5">
        <button
          type="button"
          onClick={spin}
          disabled={spinning || openStands.length === 0}
          className="flex-1 inline-flex items-center justify-center gap-2 rounded-full bg-brick text-white border-2 border-ink px-6 py-3 text-xs font-extrabold uppercase tracking-wider shadow-[0_2px_0_#17352b] hover:bg-ink transition-colors cursor-pointer disabled:opacity-60"
        >
          <Sparkles className={`w-4 h-4 ${spinning ? "animate-spin" : ""}`} />
          {spinning
            ? isEn
              ? "SPINNING..."
              : "MEMUTAR LAPAK..."
            : hasSpun
            ? isEn
              ? "SPIN AGAIN!"
              : "PUTAR LAGI!"
            : isEn
            ? "SPIN THE WHEEL!"
            : "PUTAR RODA LAPAK!"}
        </button>

        {selected && !spinning && (
          <div className="flex gap-2">
            <Link
              href={`/map?stand=${selected.code}${
                selected.location ? `&location=${selected.location.slug}` : ""
              }`}
              className="flex-1 sm:flex-none inline-flex items-center justify-center gap-1.5 rounded-full bg-leaf text-white border-2 border-ink px-4 py-3 text-xs font-extrabold uppercase tracking-wider whitespace-nowrap hover:bg-leaf-dark transition-colors"
            >
              <Navigation className="w-3.5 h-3.5 shrink-0" /> {isEn ? "Route" : "Rute"}
            </Link>
            <Link
              href={`/stands/${selected.code}`}
              className="flex-1 sm:flex-none inline-flex items-center justify-center gap-1.5 rounded-full bg-paper-2 text-ink border-2 border-ink px-4 py-3 text-xs font-extrabold uppercase tracking-wider whitespace-nowrap hover:bg-sun transition-colors"
            >
              <Store className="w-3.5 h-3.5 shrink-0" /> Menu
            </Link>
          </div>
        )}
      </div>
    </div>
  );
}
