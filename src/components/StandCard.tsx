"use client";

import React from "react";
import { useLanguage, localizeSchedule } from "@/lib/i18n";
import Link from "next/link";
import Image from "next/image";
import { MapPin, ShieldAlert } from "lucide-react";
import { StandStatusBadge } from "./StatusBadge";
import { BookmarkButton } from "./BookmarkButton";
import { formatIDR } from "@/lib/stand-status";
import { getLocationMeta } from "@/lib/locations-meta";
import { isDataImageUrl, safeImageSrc } from "@/lib/validators";

export interface StandCardData {
  code: string;
  name: string;
  image: string;
  category: { name: string; slug: string };
  zone: { code: string; name: string };
  location?: { slug: string; name: string } | null;
  minPrice?: number | null;
  availableCount?: number;
  isVerified?: boolean;
  isSample?: boolean | null;
  computedStatus: {
    status: string;
    label: string;
    isOpenNow: boolean;
    updatedAgo: string;
    scheduleSummary?: string;
  };
  distanceMeters?: number | null;
}

/** Warna kepala karcis mengikuti zona booth (kontras WCAG AA >= 4.5:1 dengan teks putih). */
function zoneColor(zoneCode: string): string {
  const suffix = zoneCode.toUpperCase().split("-").pop() ?? "";
  if (suffix === "A") return "#b83a24";
  if (suffix === "B") return "#17624a";
  if (suffix === "C") return "#6e4296";
  if (suffix === "D") return "#9a5608";
  return "#17624a";
}

export function StandCard({
  stand,
}: {
  stand: StandCardData;
  showExploreSticker?: boolean;
}) {
  const { t, lang, categoryName } = useLanguage();
  const color = zoneColor(stand.zone.code);
  const categoryLabel = categoryName(stand.category.slug, stand.category.name);
  const shortLocation = stand.location?.slug
    ? getLocationMeta(stand.location.slug).shortName
    : stand.location?.name ?? "";

  return (
    <article className="group relative h-full w-full flex flex-col bg-card border-2 border-ink rounded-2xl overflow-hidden shadow-[0_3px_0_rgba(23,53,43,0.85)] sm:shadow-[0_4px_0_rgba(23,53,43,0.85)] hover:-translate-y-0.5 transition-transform">
      {/* Kepala karcis: kode stand + kategori (tinggi seragam) */}
      <div
        className="ticket-head px-2.5 sm:px-3.5 pt-2 sm:pt-2.5 pb-2 text-white shrink-0"
        style={{ backgroundColor: color }}
      >
        <div className="flex items-start justify-between gap-1.5">
          <div className="min-w-0">
            <p className="text-[9px] sm:text-[10px] font-extrabold tracking-[0.1em] uppercase opacity-90 truncate">
              {stand.zone.code} · {categoryLabel}
            </p>
            <p className="font-display font-black text-lg sm:text-[22px] leading-tight tracking-tight truncate">
              {stand.code}
            </p>
          </div>
          <div className="shrink-0 scale-90 sm:scale-100 origin-top-right">
            <BookmarkButton standCode={stand.code} variant="icon" />
          </div>
        </div>
      </div>

      {/* Foto booth — rasio & tinggi statis seragam di semua kartu */}
      <Link
        href={`/stands/${stand.code}`}
        className="relative block h-28 sm:h-36 lg:h-40 bg-paper overflow-hidden shrink-0"
        aria-label={`${t("seeDetail")}: ${stand.name}`}
      >
        <Image
          src={safeImageSrc(stand.image)}
          alt={stand.name}
          fill
          unoptimized={isDataImageUrl(safeImageSrc(stand.image))}
          sizes="(max-width: 640px) 46vw, (max-width: 1280px) 33vw, 25vw"
          className="object-cover group-hover:scale-105 transition-transform duration-300"
        />
        {typeof stand.distanceMeters === "number" && (
          <span className="absolute bottom-2 left-2 inline-flex items-center gap-1 rounded-full bg-ink text-white px-2 py-0.5 text-[10px] font-bold">
            <MapPin className="w-2.5 h-2.5 text-sun shrink-0" />
            {stand.distanceMeters < 1000
              ? `${Math.round(stand.distanceMeters)} m`
              : `${(stand.distanceMeters / 1000).toFixed(1)} km`}
          </span>
        )}
      </Link>

      <div className="ticket-perf mx-2.5 sm:mx-3 shrink-0" aria-hidden="true" />

      {/* Isi karcis — semua baris dibatasi & punya tinggi tetap agar kartu sejajar */}
      <div className="p-2.5 sm:p-3.5 pt-2 sm:pt-2.5 flex-1 flex flex-col gap-1">
        <div className="shrink-0 flex flex-wrap items-center gap-1.5">
          <StandStatusBadge status={stand.computedStatus.status} compact />
          {stand.isSample && (
            <span className="inline-flex items-center rounded-full bg-paper-2 text-ink-2 border border-ink/30 px-2 py-0.5 text-[10px] font-bold">
              {lang === "en" ? "Sample data" : "Data contoh"}
            </span>
          )}
          {stand.isVerified === false && (
            <span className="inline-flex items-center gap-1 rounded-full bg-[#fff0c2] text-[#7a5600] border border-[#9a5608]/40 px-2 py-0.5 text-[10px] font-bold">
              <ShieldAlert className="w-2.5 h-2.5 shrink-0" />
              {lang === "en" ? "Unverified" : "Belum Diverifikasi"}
            </span>
          )}
        </div>

        <h3 className="font-extrabold text-[13px] sm:text-[15px] leading-snug line-clamp-2 min-h-[2.25rem] sm:min-h-[2.6rem] mt-0.5">
          <Link
            href={`/stands/${stand.code}`}
            className="hover:text-brick transition-colors"
            title={stand.name}
          >
            {stand.name}
          </Link>
        </h3>

        <p
          className="text-[11px] sm:text-xs text-ink-2 truncate"
          title={
            shortLocation
              ? `${shortLocation} · ${stand.zone.name}`
              : stand.zone.name
          }
        >
          {shortLocation ? `${shortLocation} · ` : ""}
          {stand.zone.code}
        </p>

        {stand.computedStatus.scheduleSummary && (
          <p className="text-[10px] sm:text-xs text-ink-2/90 truncate">
            🕕 {localizeSchedule(stand.computedStatus.scheduleSummary, lang)}
          </p>
        )}

        <div className="mt-auto pt-2 flex flex-col min-[420px]:flex-row sm:flex-row min-[420px]:items-end justify-between gap-1.5">
          <div className="min-w-0">
            <span className="block text-[9px] sm:text-[10px] font-bold uppercase tracking-wide text-ink-2/80 leading-none">
              {t("startsFrom")}
            </span>
            <span className="font-extrabold text-[13px] sm:text-[15px] text-ink leading-tight block truncate mt-0.5">
              {stand.minPrice !== null && stand.minPrice !== undefined
                ? formatIDR(stand.minPrice)
                : t("seeMenu")}
            </span>
          </div>
          <Link
            href={`/stands/${stand.code}`}
            className="inline-flex items-center justify-center rounded-full bg-sun border-[1.5px] sm:border-2 border-ink px-2.5 sm:px-3.5 py-1 sm:py-1.5 text-[11px] sm:text-xs font-extrabold shadow-[0_2px_0_#17352b] hover:-translate-y-px transition-transform shrink-0 whitespace-nowrap"
          >
            <span className="sm:hidden">{t("detailShort")}</span>
            <span className="hidden sm:inline">{t("seeDetail")}</span>
          </Link>
        </div>
      </div>
    </article>
  );
}
