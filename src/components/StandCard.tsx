"use client";

import React from "react";
import { useLanguage } from "@/lib/i18n";
import Link from "next/link";
import { MapPin } from "lucide-react";
import { StandStatusBadge } from "./StatusBadge";
import { BookmarkButton } from "./BookmarkButton";
import { formatIDR } from "@/lib/stand-status";

export interface StandCardData {
  code: string;
  name: string;
  image: string;
  category: { name: string; slug: string };
  zone: { code: string; name: string };
  location?: { slug: string; name: string } | null;
  minPrice?: number | null;
  availableCount?: number;
  computedStatus: {
    status: string;
    label: string;
    isOpenNow: boolean;
    updatedAgo: string;
    scheduleSummary?: string;
  };
  distanceMeters?: number | null;
}

/** Warna kepala karcis mengikuti zona booth. */
function zoneColor(zoneCode: string): string {
  const suffix = zoneCode.toUpperCase().split("-").pop() ?? "";
  if (suffix === "A") return "#c7432b";
  if (suffix === "B") return "#17624a";
  if (suffix === "C") return "#7a4fa3";
  if (suffix === "D") return "#d97c06";
  return "#17624a";
}

export function StandCard({ stand }: { stand: StandCardData; showExploreSticker?: boolean }) {
  const { t, categoryName } = useLanguage();
  const color = zoneColor(stand.zone.code);
  const categoryLabel = categoryName(stand.category.slug, stand.category.name);

  return (
    <article className="group relative flex flex-col bg-card border-2 border-ink rounded-2xl overflow-hidden shadow-[0_4px_0_rgba(23,53,43,0.85)] hover:-translate-y-0.5 transition-transform">
      {/* Kepala karcis: kode stand besar + zona */}
      <div className="ticket-head px-4 pt-3 pb-2.5 text-white" style={{ backgroundColor: color }}>
        <div className="flex items-start justify-between gap-2">
          <div>
            <p className="text-[11px] font-extrabold tracking-[0.14em] uppercase opacity-90">
              {stand.zone.name.split("–")[0].trim()} · {categoryLabel}
            </p>
            <p className="font-display font-black text-[26px] leading-none tracking-tight">
              {stand.code}
            </p>
          </div>
          <BookmarkButton standCode={stand.code} variant="icon" />
        </div>
      </div>

      {/* Foto booth */}
      <Link href={`/stands/${stand.code}`} className="relative block h-44 bg-paper overflow-hidden" aria-label={`${t("seeDetail")}: ${stand.name}`}>
        <img
          src={stand.image}
          alt={stand.name}
          className="h-full w-full object-cover group-hover:scale-105 transition-transform duration-300"
          loading="lazy"
        />
        {typeof stand.distanceMeters === "number" && (
          <span className="absolute bottom-2.5 left-2.5 inline-flex items-center gap-1 rounded-full bg-ink text-white px-2.5 py-0.5 text-[11px] font-bold">
            <MapPin className="w-3 h-3 text-sun" />
            {stand.distanceMeters < 1000
              ? `±${Math.round(stand.distanceMeters)} m`
              : `±${(stand.distanceMeters / 1000).toFixed(1)} km`}
          </span>
        )}
      </Link>

      <div className="ticket-perf mx-3" aria-hidden="true" />

      {/* Isi karcis */}
      <div className="p-4 pt-3 flex-1 flex flex-col gap-1.5">
        <div>
          <StandStatusBadge status={stand.computedStatus.status} />
        </div>
        <h3 className="font-extrabold text-[17px] leading-snug">
          <Link href={`/stands/${stand.code}`} className="hover:text-brick transition-colors">
            {stand.name}
          </Link>
        </h3>
        <p className="text-sm text-ink-2">
          {stand.location ? `${stand.location.name} · ` : ""}
          {stand.zone.name}
        </p>
        {stand.computedStatus.scheduleSummary && (
          <p className="text-sm text-ink-2">🕕 {stand.computedStatus.scheduleSummary}</p>
        )}

        <div className="mt-auto pt-3 flex items-end justify-between gap-2">
          <div>
            <span className="block text-[11px] font-bold uppercase tracking-wide text-ink-2/80">
              {t("startsFrom")}
            </span>
            <span className="font-extrabold text-[17px]">
              {stand.minPrice !== null && stand.minPrice !== undefined
                ? formatIDR(stand.minPrice)
                : t("seeMenu")}
            </span>
          </div>
          <Link
            href={`/stands/${stand.code}`}
            className="rounded-full bg-sun border-2 border-ink px-4 py-1.5 text-sm font-extrabold shadow-[0_2px_0_#17352b] hover:-translate-y-px transition-transform"
          >
            {t("seeDetail")}
          </Link>
        </div>
      </div>
    </article>
  );
}
