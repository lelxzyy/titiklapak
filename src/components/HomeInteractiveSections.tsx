"use client";

import React, { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { Search, Navigation, Loader2 } from "lucide-react";
import { StandCard, type StandCardData } from "./StandCard";
import { HorizontalCarousel } from "./HorizontalCarousel";
import { distanceMeters, type LatLng } from "@/lib/sunmor-graph";
import { useLanguage } from "@/lib/i18n";

export function QuickSearchBar({
  categories,
}: {
  categories: Array<{ id: string; name: string; slug: string }>;
}) {
  const router = useRouter();
  const { t, lang, categoryName } = useLanguage();
  const [query, setQuery] = useState("");

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    const trimmed = query.trim();
    router.push(trimmed ? `/discover?q=${encodeURIComponent(trimmed)}` : "/discover");
  }

  return (
    <div className="space-y-4">
      <form onSubmit={handleSubmit} className="flex flex-col sm:flex-row items-stretch gap-3 max-w-3xl">
        <div className="relative flex-1">
          <Search className="w-5 h-5 text-ink-2 absolute left-4 top-1/2 -translate-y-1/2" />
          <input
            id="home-quick-search"
            name="q"
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder={t("searchPlaceholderHome")}
            aria-label={t("searchAria")}
            className="w-full h-13 pl-12 pr-4 rounded-full border-2 border-line bg-white text-[15px] font-medium placeholder:text-ink-2/60 focus:outline-none focus:border-sun"
          />
        </div>
        <button
          type="submit"
          className="h-13 px-7 rounded-full bg-sun text-ink border-2 border-ink font-extrabold shadow-[0_3px_0_#17352b] hover:-translate-y-px transition-transform cursor-pointer shrink-0"
        >
          {t("searchInSunmor")}
        </button>
      </form>

      <div className="flex flex-wrap items-center gap-2">
        <span className="text-sm font-bold text-white/80 mr-1">{t("popular")}</span>
        {(lang === "en" ? ["food", "drinks", "clothes", "coffee"] : ["makanan", "minuman", "pakaian", "kopi"]).map((w) => (
          <button
            key={w}
            type="button"
            onClick={() => router.push(`/discover?q=${encodeURIComponent(w)}`)}
            className="rounded-full border-2 border-[#ffe9b8]/50 text-[#ffe9b8] px-3.5 py-1 text-sm font-bold hover:bg-white/10 transition-colors cursor-pointer"
          >
            {w}
          </button>
        ))}
        {categories.slice(0, 3).map((cat) => (
          <button
            key={cat.id}
            type="button"
            onClick={() => router.push(`/discover?category=${cat.slug}`)}
            className="rounded-full border-2 border-[#ffe9b8]/50 text-[#ffe9b8] px-3.5 py-1 text-sm font-bold hover:bg-white/10 transition-colors cursor-pointer"
          >
            {categoryName(cat.slug, cat.name)}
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
  const { t } = useLanguage();
  const [userLoc, setUserLoc] = useState<LatLng | null>(null);
  const [locLoading, setLocLoading] = useState(false);
  const [locLabel, setLocLabel] = useState<string | null>(null);

  function detectGps() {
    setLocLoading(true);
    if (!navigator.geolocation) {
      setUserLoc([-7.772333, 110.381763]);
      setLocLabel(t("simSouthGate"));
      setLocLoading(false);
      return;
    }
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setUserLoc([pos.coords.latitude, pos.coords.longitude]);
        setLocLabel(t("gpsActive"));
        setLocLoading(false);
      },
      () => {
        setUserLoc([-7.771002, 110.383236]);
        setLocLabel(t("simDenied"));
        setLocLoading(false);
      },
      { enableHighAccuracy: true, timeout: 4000 }
    );
  }

  const enriched = useMemo(() => {
    const mapped = stands.map((s) => ({
      ...s,
      distanceMeters: userLoc ? distanceMeters(userLoc, [s.lat, s.lng]) : null,
    }));
    if (userLoc) {
      mapped.sort((a, b) => (a.distanceMeters ?? 99999) - (b.distanceMeters ?? 99999));
    }
    return mapped.slice(0, 6);
  }, [stands, userLoc]);

  if (stands.length === 0) {
    return (
      <div className="bg-paper-2 border-2 border-dashed border-line rounded-3xl p-8 text-center">
        <p className="font-display font-black text-xl">{t("noOpenBooth")}</p>
        <p className="text-ink-2 mt-1">
{t("noOpenBoothDesc")}
        </p>
      </div>
    );
  }

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <p className="text-ink-2 max-w-lg">
          {t("statusFromSchedule")}
          {locLabel ? ` ${t("distanceFrom", { label: locLabel })}` : ""}
        </p>
        <button
          type="button"
          onClick={detectGps}
          disabled={locLoading}
          className="inline-flex items-center justify-center gap-2 rounded-full border-2 border-ink bg-paper-2 px-4 py-2 text-sm font-extrabold shadow-[0_2px_0_#17352b] hover:-translate-y-px transition-transform cursor-pointer self-start sm:self-auto"
        >
          {locLoading ? <Loader2 className="w-4 h-4 animate-spin" /> : <Navigation className="w-4 h-4" />}
          {locLabel ? t("sortNearest") : t("checkDistance")}
        </button>
      </div>

      <HorizontalCarousel ariaLabel="Booth yang sedang buka">
        {enriched.map((stand) => (
          <div
            key={stand.code}
            className="w-[45.5%] sm:w-[calc((100%-2rem)/3)] lg:w-[calc((100%-3rem)/4)] shrink-0 snap-start flex"
          >
            <StandCard stand={stand} />
          </div>
        ))}
      </HorizontalCarousel>
    </div>
  );
}
