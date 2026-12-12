"use client";

import React, { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { Search, Navigation, Loader2 } from "lucide-react";
import { StandCard, type StandCardData } from "./StandCard";
import { distanceMeters, type LatLng } from "@/lib/sunmor-graph";

export function QuickSearchBar({
  categories,
}: {
  categories: Array<{ id: string; name: string; slug: string }>;
}) {
  const router = useRouter();
  const [query, setQuery] = useState("");

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    const trimmed = query.trim();
    router.push(
      trimmed ? `/discover?q=${encodeURIComponent(trimmed)}` : "/discover"
    );
  }

  return (
    <div className="space-y-4">
      <form
        onSubmit={handleSubmit}
        className="flex flex-col sm:flex-row items-stretch gap-3 max-w-3xl mx-auto"
      >
        <div className="relative flex-1">
          <Search className="w-5 h-5 text-[#171717]/60 absolute left-4 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="What are you craving today? (e.g. Es Teh, Bakso, SM-B012, Thrift)"
            className="w-full h-13 pl-12 pr-4 rounded-full border-[1.5px] border-[#171717] bg-[#FFF9F0] text-sm font-medium text-[#171717] placeholder:text-[#171717]/50 focus:outline-none focus:ring-2 focus:ring-[#E72B2B]"
          />
        </div>
        <button
          type="submit"
          className="h-13 px-7 rounded-full bg-[#171717] text-[#F5EBDD] border-[1.5px] border-[#171717] text-xs font-extrabold uppercase tracking-[0.1em] hover:bg-[#E72B2B] hover:text-[#FFF9F0] transition-colors cursor-pointer shrink-0"
        >
          SEARCH SUNMOR
        </button>
      </form>

      <div className="flex flex-wrap items-center justify-center gap-2">
        <span className="text-[11px] font-bold uppercase tracking-wider text-[#171717]/65 mr-1">
          Popular:
        </span>
        {categories.map((cat) => (
          <button
            key={cat.id}
            type="button"
            onClick={() => router.push(`/discover?category=${cat.slug}`)}
            className="rounded-full border-[1.5px] border-[#171717] bg-[#FFF9F0] px-3.5 py-1 text-[11px] font-bold uppercase tracking-wider hover:bg-[#E99A45] transition-colors cursor-pointer"
          >
            {cat.name}
          </button>
        ))}
      </div>
    </div>
  );
}

export interface OpenStandItem extends StandCardData {
  lat: number;
  lng: number;
}

export function OpenNowGrid({ stands }: { stands: OpenStandItem[] }) {
  const [userLoc, setUserLoc] = useState<LatLng | null>(null);
  const [locLoading, setLocLoading] = useState(false);
  const [locLabel, setLocLabel] = useState<string | null>(null);

  function detectGps() {
    setLocLoading(true);
    if (!navigator.geolocation) {
      // Fallback to Sunmor South Gate if browser lacks geolocation
      setUserLoc([-7.7729, 110.3827]);
      setLocLabel("Simulasi Gerbang Selatan Sunmor");
      setLocLoading(false);
      return;
    }
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setUserLoc([pos.coords.latitude, pos.coords.longitude]);
        setLocLabel("GPS Aktif");
        setLocLoading(false);
      },
      () => {
        // Fallback to Sunmor central gate if denied
        setUserLoc([-7.7713, 110.3834]);
        setLocLabel("Simulasi Zona A/B Sunmor");
        setLocLoading(false);
      },
      { enableHighAccuracy: true, timeout: 4000 }
    );
  }

  const enriched = useMemo(() => {
    const mapped = stands.map((s) => ({
      ...s,
      distanceMeters: userLoc
        ? distanceMeters(userLoc, [s.lat, s.lng])
        : null,
    }));
    if (userLoc) {
      mapped.sort(
        (a, b) => (a.distanceMeters ?? 99999) - (b.distanceMeters ?? 99999)
      );
    }
    return mapped.slice(0, 6);
  }, [stands, userLoc]);

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <p className="text-sm text-[#171717]/80 max-w-lg">
          Pedagang yang terkonfirmasi <strong>OPEN</strong> saat ini dan siap
          melayani di kawasan Sunmor UGM.
        </p>
        <button
          type="button"
          onClick={detectGps}
          disabled={locLoading}
          className="inline-flex items-center justify-center gap-2 rounded-full border-[1.5px] border-[#171717] bg-[#FFF9F0] px-4 py-2 text-xs font-bold uppercase tracking-wider hover:bg-[#72966B] hover:text-[#FFF9F0] transition-colors cursor-pointer self-start sm:self-auto"
        >
          {locLoading ? (
            <Loader2 className="w-3.5 h-3.5 animate-spin" />
          ) : (
            <Navigation className="w-3.5 h-3.5" />
          )}
          {locLabel ? `Jarak Aktif (${locLabel})` : "Cek Jarak via GPS"}
        </button>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5">
        {enriched.map((stand) => (
          <StandCard key={stand.code} stand={stand} />
        ))}
      </div>
    </div>
  );
}
