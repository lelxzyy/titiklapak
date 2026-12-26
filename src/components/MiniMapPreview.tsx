"use client";

import React, { useMemo, useState } from "react";
import dynamic from "next/dynamic";
import Link from "next/link";
import { Clock, MapPin } from "lucide-react";
import type { MapLocation, MapStand, MapZone } from "./SunmorMap";
import type { LatLng } from "@/lib/sunmor-graph";
import { getLocationMeta } from "@/lib/locations-meta";
import { useLanguage } from "@/lib/i18n";
import { LoadingScreen } from "./LoadingScreen";

const SunmorMap = dynamic(() => import("./SunmorMap"), {
  ssr: false,
  loading: () => (
    <div className="w-full h-full min-h-[220px] wayfinding-grid flex items-center justify-center">
      <LoadingScreen compact />
    </div>
  ),
});

export function MiniMapPreview({
  boundaryPolygon,
  locations = [],
  zones,
  stands,
  initialSlug = null,
  compact = false,
}: {
  boundaryPolygon: LatLng[];
  locations?: MapLocation[];
  zones: MapZone[];
  stands: MapStand[];
  initialSlug?: string | null;
  compact?: boolean;
}) {
  const { t, lang } = useLanguage();
  const validInitial =
    initialSlug && locations.some((l) => l.slug === initialSlug)
      ? initialSlug
      : locations[0]?.slug ?? "sunmor-ugm";

  const [activeSlug, setActiveSlug] = useState<string>(validInitial);

  const activeLocation = useMemo(
    () => locations.find((l) => l.slug === activeSlug) ?? locations[0] ?? null,
    [locations, activeSlug]
  );

  const activeMeta = getLocationMeta(activeLocation?.slug);

  const activeBoundary = useMemo<LatLng[]>(() => {
    if (activeLocation?.boundaryJson) {
      try {
        return JSON.parse(activeLocation.boundaryJson) as LatLng[];
      } catch {
        return boundaryPolygon;
      }
    }
    return boundaryPolygon;
  }, [activeLocation, boundaryPolygon]);

  const activeZones = useMemo(() => {
    if (!activeLocation) return zones;
    return zones.filter((z) => z.locationId === activeLocation.id);
  }, [zones, activeLocation]);

  const activeStands = useMemo(() => {
    if (!activeLocation) return stands;
    return stands.filter((s) => s.location?.slug === activeLocation.slug);
  }, [stands, activeLocation]);

  return (
    <div className="space-y-2.5 sm:space-y-3 min-w-0">
      {/* Header + Buka Peta Penuh */}
      <div className="flex items-center justify-between gap-2 px-1">
        <p className="text-xs font-extrabold tracking-[0.14em] uppercase truncate">
          {activeLocation ? activeMeta.shortName : t("zoneMapTitle")}
        </p>
        <Link
          href={
            activeLocation
              ? `/map?location=${encodeURIComponent(activeLocation.slug)}`
              : "/map"
          }
          className="text-xs sm:text-sm font-extrabold text-brick hover:underline shrink-0 whitespace-nowrap"
        >
          {t("openFullMap")}
        </Link>
      </div>

      {/* Switcher 6 Kawasan Sunmor */}
      {locations.length > 1 && (
        <div
          className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-0.5 px-0.5"
          role="tablist"
          aria-label="Pilih kawasan Sunmor"
        >
          {locations.map((loc) => {
            const meta = getLocationMeta(loc.slug);
            const active = loc.slug === activeLocation?.slug;
            return (
              <button
                key={loc.id}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => setActiveSlug(loc.slug)}
                className={`shrink-0 whitespace-nowrap rounded-full border-2 px-2.5 sm:px-3 py-1 text-[11px] font-extrabold transition-colors cursor-pointer ${
                  active
                    ? "bg-ink text-white border-ink"
                    : "bg-paper-2 text-ink border-line hover:border-ink"
                }`}
              >
                {meta.shortName}
              </button>
            );
          })}
        </div>
      )}

      {/* Canvas Peta */}
      <div
        className={`w-full ${
          compact ? "h-[210px] sm:h-[235px]" : "h-[275px] sm:h-[320px]"
        } border-2 border-line rounded-2xl overflow-hidden relative bg-paper-2`}
      >
        <SunmorMap
          boundaryPolygon={activeBoundary}
          zones={activeZones}
          stands={activeStands}
          centerOverride={
            activeLocation
              ? [activeLocation.centerLat, activeLocation.centerLng]
              : null
          }
          zoomOverride={activeLocation?.defaultZoom ?? 16}
          fitBoundsTrigger={activeLocation?.slug ?? "init"}
          zoom={activeLocation?.defaultZoom ?? 16}
          interactive={true}
        />
      </div>

      {/* Info ringkas kawasan + legenda zona */}
      <div className="px-1 space-y-1.5">
        {activeLocation && (
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs font-semibold text-ink-2">
            <span className="inline-flex items-center gap-1 text-ink font-bold">
              <Clock className="w-3.5 h-3.5 text-brick shrink-0" />
              {lang === "en" ? activeMeta.scheduleEn : activeMeta.scheduleId}
            </span>
            <span className="inline-flex items-center gap-1">
              <MapPin className="w-3.5 h-3.5 text-leaf shrink-0" />
              {activeStands.length} {t("boothUnit")} · {activeZones.length} {t("zoneUnit")}
            </span>
          </div>
        )}

        <div className="flex flex-wrap gap-x-3 gap-y-1 text-[11px] sm:text-[12px] font-bold text-ink-2">
          {activeZones.map((z) => (
            <span key={z.id} className="inline-flex items-center gap-1.5">
              <span
                className="w-2.5 h-2.5 rounded border border-ink inline-block"
                style={{ backgroundColor: z.color ?? "#17624a" }}
              />
              {z.code}
            </span>
          ))}
        </div>

        {!compact && (
          <p className="text-xs sm:text-sm text-ink-2">
            {lang === "en" && activeMeta.noteEn
              ? activeMeta.noteEn
              : activeMeta.noteId ?? t("mapHint")}
          </p>
        )}
      </div>
    </div>
  );
}
