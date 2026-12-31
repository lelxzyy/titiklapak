"use client";

import React, { useMemo, useState } from "react";
import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { getLocationMeta } from "@/lib/locations-meta";
import { useLanguage } from "@/lib/i18n";

export interface OverviewLocation {
  id: string;
  slug: string;
  name: string;
  city: string;
  description?: string;
  centerLat?: number;
  centerLng?: number;
}

export interface OverviewZone {
  id: string;
  code: string;
  name: string;
  locationId: string | null;
}

export interface OverviewCategory {
  id: string;
  slug: string;
  name: string;
}

export interface OverviewStand {
  code: string;
  locationSlug: string | null;
  zoneCode: string;
  categorySlug: string;
  manualStatus: string;
  isOpenNow: boolean;
  isNewThisWeek: boolean;
  isSample?: boolean;
}

/** Label ringkas chip kawasan agar muat 1 baris rapi di desktop & mudah digeser di HP */
const COMPACT_AREA_LABEL: Record<string, string> = {
  "sunmor-ugm": "UGM",
  "sunmor-maguwoharjo": "Maguwoharjo",
  "sunmor-ssa-bantul": "SSA Bantul",
  "cfd-sudirman": "Sudirman",
  "cfd-malioboro": "Malioboro",
  "sunmor-denggung": "Denggung",
};

/**
 * Palet resmi tema wayfinding TitikLapak untuk bar distribusi & legenda kategori:
 * merah bata, hijau daun, kuning matahari, ungu zona C, amber zona D, & hijau tua.
 */
const CATEGORY_BAR_COLORS = [
  "#C7432B", // brick (Zona A)
  "#17624A", // leaf (Zona B)
  "#F2A81D", // sun (Matahari Pagi)
  "#7A4FA3", // plum (Zona C)
  "#B86B11", // amber (Zona D)
  "#31584C", // deep sage (ink-2)
] as const;

export function SunmorOverviewSection({
  locations,
  zones,
  categories,
  stands,
}: {
  locations: OverviewLocation[];
  zones: OverviewZone[];
  categories: OverviewCategory[];
  stands: OverviewStand[];
}) {
  const { lang, categoryName } = useLanguage();
  const isEn = lang === "en";

  const [selectedLocationSlug, setSelectedLocationSlug] = useState<string>("all");
  const [hoveredCategorySlug, setHoveredCategorySlug] = useState<string | null>(null);

  const selectedLocation = useMemo(
    () => locations.find((l) => l.slug === selectedLocationSlug) ?? null,
    [locations, selectedLocationSlug]
  );
  const selectedLocationMeta = selectedLocation
    ? getLocationMeta(selectedLocation)
    : null;

  const standCountByLocation = useMemo(() => {
    const map = new Map<string, number>();
    for (const s of stands) {
      if (!s.locationSlug) continue;
      map.set(s.locationSlug, (map.get(s.locationSlug) ?? 0) + 1);
    }
    return map;
  }, [stands]);

  const scopedStands = useMemo(() => {
    if (selectedLocationSlug === "all") return stands;
    return stands.filter((s) => s.locationSlug === selectedLocationSlug);
  }, [stands, selectedLocationSlug]);

  const scopedZones = useMemo(() => {
    if (!selectedLocation) return zones;
    return zones.filter((z) => z.locationId === selectedLocation.id);
  }, [zones, selectedLocation]);

  const stats = useMemo(() => {
    const total = scopedStands.length;
    const activeOperating = scopedStands.filter(
      (s) =>
        s.manualStatus !== "CLOSED" &&
        s.manualStatus !== "TEMPORARILY_UNAVAILABLE"
    ).length;
    const openNow = scopedStands.filter((s) => s.isOpenNow).length;
    const createdThisWeek = scopedStands.filter((s) => s.isNewThisWeek).length;
    const sampleCount = scopedStands.filter((s) => s.isSample).length;
    return { total, activeOperating, openNow, createdThisWeek, sampleCount };
  }, [scopedStands]);

  const categoryBreakdown = useMemo(() => {
    const counts = new Map<string, number>();
    for (const s of scopedStands) {
      counts.set(s.categorySlug, (counts.get(s.categorySlug) ?? 0) + 1);
    }
    const total = scopedStands.length;
    return categories
      .map((cat) => {
        const count = counts.get(cat.slug) ?? 0;
        const pct = total > 0 ? Math.round((count / total) * 100) : 0;
        return {
          ...cat,
          label: categoryName(cat.slug, cat.name),
          count,
          pct,
        };
      })
      .sort((a, b) => b.count - a.count || a.label.localeCompare(b.label))
      .map((item, idx) => ({
        ...item,
        color: CATEGORY_BAR_COLORS[idx % CATEGORY_BAR_COLORS.length],
      }));
  }, [categories, scopedStands, categoryName]);

  const zoneSegments = useMemo(() => {
    const counts = new Map<string, number>();
    for (const s of scopedStands) {
      counts.set(s.zoneCode, (counts.get(s.zoneCode) ?? 0) + 1);
    }
    return scopedZones.map((z) => ({
      ...z,
      count: counts.get(z.code) ?? 0,
    }));
  }, [scopedZones, scopedStands]);

  const discoverHref =
    selectedLocationSlug === "all"
      ? "/discover"
      : `/discover?location=${encodeURIComponent(selectedLocationSlug)}`;

  const mapHref =
    selectedLocationSlug === "all"
      ? "/map"
      : `/map?location=${encodeURIComponent(selectedLocationSlug)}`;

  const statusLine = useMemo(() => {
    const parts: string[] = [];
    parts.push(
      isEn ? `${stats.openNow} open now` : `${stats.openNow} buka sekarang`
    );
    parts.push(
      isEn
        ? `${stats.activeOperating} scheduled active`
        : `${stats.activeOperating} jadwal aktif`
    );
    if (stats.sampleCount > 0) {
      parts.push(
        stats.sampleCount === stats.total
          ? isEn
            ? "demo sample data"
            : "data contoh demo"
          : isEn
          ? `${stats.sampleCount} sample data`
          : `${stats.sampleCount} data contoh`
      );
    } else if (stats.createdThisWeek > 0 && stats.createdThisWeek < stats.total) {
      parts.push(
        isEn
          ? `${stats.createdThisWeek} new this week`
          : `${stats.createdThisWeek} baru minggu ini`
      );
    } else if (selectedLocationMeta) {
      parts.push(selectedLocationMeta.shortName);
    } else {
      parts.push(
        isEn ? `${locations.length} areas` : `${locations.length} kawasan`
      );
    }
    return parts.join(" · ");
  }, [stats, isEn, selectedLocationMeta, locations.length]);

  return (
    <section aria-labelledby="sunmor-overview-heading" className="pb-6 sm:pb-8">
      {/* Container ringkas selaras tema kartu wayfinding TitikLapak */}
      <div className="rounded-3xl bg-card border-2 border-ink shadow-[0_4px_0_rgba(23,53,43,0.85)] overflow-hidden">
        {/* Header Bar Tipis */}
        <div className="px-4 sm:px-5 py-2.5 border-b-2 border-dashed border-line bg-paper/75 flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 min-w-0">
            <span
              className="w-4 sm:w-5 h-[3px] rounded-full bg-sun inline-block shrink-0"
              aria-hidden="true"
            />
            <h2
              id="sunmor-overview-heading"
              className="text-[11px] font-extrabold uppercase tracking-[0.12em] text-brick whitespace-nowrap"
            >
              {isEn ? "TitikLapak Summary" : "Ringkasan TitikLapak"}
            </h2>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            {selectedLocation && (
              <button
                type="button"
                onClick={() => setSelectedLocationSlug("all")}
                className="text-[11px] font-extrabold text-brick hover:underline cursor-pointer"
              >
                Reset
              </button>
            )}
            <span className="inline-flex items-center gap-1.5 rounded-full bg-paper-2 border border-line px-2 sm:px-2.5 py-0.5 text-[10px] sm:text-[10.5px] font-bold text-ink-2 whitespace-nowrap">
              <span className="w-1.5 h-1.5 rounded-full bg-leaf shrink-0" aria-hidden="true" />
              {isEn ? "This Week" : "Minggu Ini"}
            </span>
          </div>
        </div>

        {/* 2 Kolom Asimetris mulai md (>=768px) agar tinggi total tetap ringkas; mobile (<768px) bersih & lega */}
        <div className="grid grid-cols-1 md:grid-cols-12">
          {/* KOLOM KIRI: Anchor 66 Booth + Bar Distribusi Kategori + CTA (desktop) */}
          <div className="min-w-0 md:col-span-5 p-4 sm:px-5 sm:py-4 border-b-2 md:border-b-0 md:border-r-2 border-dashed border-line flex flex-col justify-between gap-3.5">
            {/* Anchor Angka + Label Sejajar */}
            <div className="flex items-center gap-3.5">
              <span className="font-display text-4xl sm:text-[42px] font-black tracking-tight leading-none text-ink tabular-nums shrink-0">
                {stats.total}
              </span>
              <div className="min-w-0">
                <p className="text-[13px] font-extrabold text-ink leading-tight">
                  {isEn ? "registered MSME booths" : "booth UMKM terdaftar"}
                </p>
                <p className="text-[11px] font-semibold text-ink-2 truncate mt-0.5">
                  {statusLine}
                </p>
              </div>
            </div>

            {/* Bar Proporsi Kategori + Legenda Inline (klik langsung ke katalog kategori) */}
            <div className="space-y-2">
              <div
                className="h-2.5 w-full rounded-full bg-paper border border-line/80 overflow-hidden flex gap-[2px] p-[1px]"
                role="group"
                aria-label={
                  isEn
                    ? "Booth category proportion bar"
                    : "Bar proporsi kategori booth"
                }
              >
                {categoryBreakdown
                  .filter((c) => c.count > 0)
                  .map((cat) => {
                    const dimmed =
                      hoveredCategorySlug !== null &&
                      hoveredCategorySlug !== cat.slug;
                    return (
                      <Link
                        key={cat.slug}
                        href={`${discoverHref}${
                          discoverHref.includes("?") ? "&" : "?"
                        }category=${encodeURIComponent(cat.slug)}`}
                        title={`${cat.label}: ${cat.count} (${cat.pct}%)`}
                        aria-label={`${cat.label}: ${cat.count} (${cat.pct}%)`}
                        onMouseEnter={() => setHoveredCategorySlug(cat.slug)}
                        onMouseLeave={() => setHoveredCategorySlug(null)}
                        style={{
                          width: `${Math.max(
                            (cat.count / Math.max(stats.total, 1)) * 100,
                            3
                          )}%`,
                          backgroundColor: cat.color,
                          opacity: dimmed ? 0.35 : 1,
                        }}
                        className="h-full first:rounded-l-full last:rounded-r-full transition-opacity duration-150"
                      />
                    );
                  })}
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-3 md:flex md:flex-wrap items-center gap-x-3 gap-y-1">
                {categoryBreakdown
                  .filter((c) => c.count > 0)
                  .map((cat) => (
                    <Link
                      key={cat.slug}
                      href={`${discoverHref}${
                        discoverHref.includes("?") ? "&" : "?"
                      }category=${encodeURIComponent(cat.slug)}`}
                      onMouseEnter={() => setHoveredCategorySlug(cat.slug)}
                      onMouseLeave={() => setHoveredCategorySlug(null)}
                      className="group inline-flex items-center justify-between md:justify-start gap-1 text-[11px] font-semibold text-ink hover:text-brick transition-colors min-w-0"
                    >
                      <span className="inline-flex items-center gap-1.5 min-w-0">
                        <span
                          className="w-2 h-2 rounded-full border border-ink/25 shrink-0"
                          style={{ backgroundColor: cat.color }}
                        />
                        <span className="truncate">{cat.label}</span>
                      </span>
                      <span className="text-ink-2 tabular-nums shrink-0">
                        {cat.pct}%
                      </span>
                    </Link>
                  ))}
              </div>
            </div>

            {/* Footer CTA Desktop (di mobile dipindah ke bagian paling bawah kartu agar tidak membelah kartu) */}
            <div className="hidden md:flex pt-2.5 border-t border-dashed border-line items-center justify-between gap-2">
              <Link
                href={discoverHref}
                className="group inline-flex items-center gap-1 text-xs font-extrabold text-brick hover:text-ink transition-colors"
              >
                <span>{isEn ? "View Directory" : "Lihat Daftar"}</span>
                <ArrowRight className="w-3.5 h-3.5 transition-transform group-hover:translate-x-0.5" />
              </Link>
              <Link
                href={mapHref}
                className="text-[11px] font-bold text-leaf hover:text-ink hover:underline transition-colors"
              >
                {isEn ? "Zone Map" : "Peta Zona"}
              </Link>
            </div>
          </div>

          {/* KOLOM KANAN: Di desktop 3 blok padat; di mobile ringkas tanpa duplikasi kategori */}
          <div className="min-w-0 md:col-span-7 divide-y divide-dashed divide-line flex flex-col justify-between">
            {/* BLOK 1: 6 KAWASAN SUNMOR */}
            <div className="px-4 sm:px-5 py-3 md:py-2.5 space-y-2 md:space-y-1.5">
              <div className="flex items-baseline justify-between gap-2">
                <div className="flex items-baseline gap-1.5">
                  <span className="font-display text-base font-black text-brick tabular-nums leading-none">
                    {locations.length}
                  </span>
                  <h3 className="text-xs font-extrabold text-ink">
                    {isEn ? "Sunmor Areas" : "Kawasan Sunmor"}
                  </h3>
                </div>
                <span className="text-[10.5px] font-semibold text-ink-2">
                  {isEn ? "Tap to filter" : "Pilih kawasan"}
                </span>
              </div>

              <div
                role="tablist"
                aria-label={isEn ? "Filter by Sunmor area" : "Saring kawasan Sunmor"}
                className="flex flex-nowrap lg:flex-wrap items-center gap-1.5 overflow-x-auto no-scrollbar -mx-0.5 px-0.5 pr-8 md:pr-0.5 py-0.5"
              >
                <button
                  type="button"
                  role="tab"
                  aria-selected={selectedLocationSlug === "all"}
                  onClick={() => setSelectedLocationSlug("all")}
                  className={`shrink-0 whitespace-nowrap inline-flex items-center gap-1 rounded-full border-[1.5px] px-2.5 py-1 md:py-0.5 text-[11px] font-bold transition-colors cursor-pointer ${
                    selectedLocationSlug === "all"
                      ? "bg-ink text-white border-ink"
                      : "bg-paper-2 text-ink border-line hover:border-ink"
                  }`}
                >
                  <span>{isEn ? "All" : "Semua"}</span>
                  <span
                    className={`text-[10px] tabular-nums ${
                      selectedLocationSlug === "all"
                        ? "text-sun"
                        : "text-ink-2"
                    }`}
                  >
                    {stands.length}
                  </span>
                </button>

                {locations.map((loc) => {
                  const shortLabel =
                    COMPACT_AREA_LABEL[loc.slug] ??
                    getLocationMeta(loc).shortName;
                  const active = selectedLocationSlug === loc.slug;
                  const count = standCountByLocation.get(loc.slug) ?? 0;
                  return (
                    <button
                      key={loc.id}
                      type="button"
                      role="tab"
                      aria-selected={active}
                      onClick={() =>
                        setSelectedLocationSlug(active ? "all" : loc.slug)
                      }
                      className={`shrink-0 whitespace-nowrap inline-flex items-center gap-1 rounded-full border-[1.5px] px-2.5 py-1 md:py-0.5 text-[11px] font-bold transition-colors cursor-pointer ${
                        active
                          ? "bg-ink text-white border-ink"
                          : "bg-paper-2 text-ink border-line hover:border-ink"
                      }`}
                    >
                      <span>{shortLabel}</span>
                      <span
                        className={`text-[10px] tabular-nums ${
                          active ? "text-sun" : "text-ink-2"
                        }`}
                      >
                        {count}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* BLOK 2: 15 ZONA KORIDOR JALAN */}
            <div className="px-4 sm:px-5 py-3 md:py-2.5 space-y-2 md:space-y-1.5">
              <div className="flex items-baseline justify-between gap-2">
                <div className="flex items-baseline gap-1.5 shrink-0">
                  <span className="font-display text-base font-black text-leaf tabular-nums leading-none">
                    {scopedZones.length}
                  </span>
                  <h3 className="text-xs font-extrabold text-ink">
                    {isEn ? "Corridor Zones" : "Zona Koridor Jalan"}
                  </h3>
                </div>
                <p className="hidden sm:block text-[10.5px] font-semibold text-ink-2 truncate">
                  {selectedLocationMeta
                    ? selectedLocationMeta.areaLabel
                    : isEn
                    ? `${locations.length} main corridors · Sleman, City & Bantul`
                    : `${locations.length} jalur utama · Sleman, Kota & Bantul`}
                </p>
              </div>

              <div className="flex items-center gap-1 h-1.5 w-full" aria-hidden="true">
                {zoneSegments.map((seg, i) => (
                  <span
                    key={seg.id}
                    style={{ flexGrow: Math.max(seg.count, 1) }}
                    title={`${seg.code} (${seg.count} booth)`}
                    className={`h-full rounded-full ${
                      i === 0 || seg.count >= 5 ? "bg-leaf" : "bg-line"
                    }`}
                  />
                ))}
              </div>

              {/* Di desktop tampil selalu; di mobile hanya tampil saat kawasan dipilih supaya tidak sumpek */}
              <div
                className={`${
                  selectedLocation ? "flex" : "hidden md:flex"
                } flex-nowrap items-center gap-1 overflow-x-auto no-scrollbar -mx-0.5 px-0.5 pr-8 md:pr-0.5`}
              >
                {zoneSegments.slice(0, selectedLocation ? 8 : 5).map((seg) => (
                  <Link
                    key={seg.id}
                    href={mapHref}
                    className="shrink-0 whitespace-nowrap inline-flex items-center gap-1 rounded-full bg-paper-2 border border-line px-2 py-0.5 text-[10.5px] font-semibold text-ink-2 hover:border-ink hover:text-ink transition-colors"
                  >
                    <span className="font-extrabold text-ink">
                      {seg.code}
                    </span>
                    <span className="tabular-nums">{seg.count}</span>
                  </Link>
                ))}
                {!selectedLocation && zoneSegments.length > 5 && (
                  <Link
                    href="/map"
                    className="shrink-0 whitespace-nowrap px-1.5 py-0.5 text-[10.5px] font-extrabold text-brick hover:underline"
                  >
                    +{zoneSegments.length - 5} {isEn ? "more" : "lainnya"}
                  </Link>
                )}
              </div>
            </div>

            {/* BLOK 3: 6 KATEGORI UTAMA (Desktop saja — di mobile kategori sudah tampil & bisa diklik di bar atas) */}
            <div className="hidden md:block px-4 sm:px-5 py-2.5 space-y-1.5">
              <div className="flex items-baseline justify-between gap-2">
                <div className="flex items-baseline gap-1.5">
                  <span className="font-display text-base font-black text-ink tabular-nums leading-none">
                    {categories.length}
                  </span>
                  <h3 className="text-xs font-extrabold text-ink">
                    {isEn ? "Main Categories" : "Kategori Utama"}
                  </h3>
                </div>
                <Link
                  href="#categories"
                  className="text-[10.5px] font-extrabold text-brick hover:underline transition-colors"
                >
                  {isEn ? "All categories" : "Semua kategori"}
                </Link>
              </div>

              <div className="flex flex-nowrap lg:flex-wrap items-center gap-1.5 overflow-x-auto no-scrollbar -mx-0.5 px-0.5 py-0.5">
                {categoryBreakdown.map((cat) => (
                  <Link
                    key={cat.slug}
                    href={`${discoverHref}${
                      discoverHref.includes("?") ? "&" : "?"
                    }category=${encodeURIComponent(cat.slug)}`}
                    onMouseEnter={() => setHoveredCategorySlug(cat.slug)}
                    onMouseLeave={() => setHoveredCategorySlug(null)}
                    className="shrink-0 whitespace-nowrap inline-flex items-center gap-1.5 rounded-full bg-paper-2 border border-line px-2.5 py-0.5 text-[11px] font-bold text-ink hover:border-ink hover:bg-sun/35 transition-colors"
                  >
                    <span
                      className="w-2 h-2 rounded-full border border-ink/25 shrink-0"
                      style={{ backgroundColor: cat.color }}
                    />
                    <span>{cat.label}</span>
                    <span className="text-[10px] font-semibold text-ink-2 tabular-nums">
                      {cat.count}
                    </span>
                  </Link>
                ))}
              </div>
            </div>

            {/* Footer CTA Khusus Mobile — bersih di paling bawah kartu */}
            <div className="flex md:hidden px-4 py-3 bg-paper/45 items-center justify-between gap-2">
              <Link
                href={discoverHref}
                className="group inline-flex items-center gap-1 text-xs font-extrabold text-brick hover:text-ink transition-colors"
              >
                <span>{isEn ? "View Directory" : "Lihat Daftar"}</span>
                <ArrowRight className="w-3.5 h-3.5 transition-transform group-hover:translate-x-0.5" />
              </Link>
              <Link
                href={mapHref}
                className="text-xs font-bold text-leaf hover:text-ink hover:underline transition-colors"
              >
                {isEn ? "Open Zone Map" : "Buka Peta Zona"}
              </Link>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
