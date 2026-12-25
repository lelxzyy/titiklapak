"use client";

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import dynamic from "next/dynamic";
import Link from "next/link";
import {
  Search,
  Navigation,
  LocateFixed,
  MapPin,
  Clock,
  X,
  Footprints,
  CheckCircle2,
  MousePointerClick,
  ArrowRight,
  SlidersHorizontal,
  ChevronDown,
  ChevronUp,
  Route,
  Plus,
  Check,
  RotateCcw,
} from "lucide-react";
import type { MapLocation, MapStand, MapZone } from "./SunmorMap";
import {
  detectZone,
  distanceMeters,
  type LatLng,
} from "@/lib/sunmor-graph";
import { StandStatusBadge } from "./StatusBadge";
import { BookmarkButton } from "./BookmarkButton";
import { formatIDR } from "@/lib/stand-status";
import { useLanguage } from "@/lib/i18n";
import { LoadingScreen } from "./LoadingScreen";

const SunmorMap = dynamic(() => import("./SunmorMap"), {
  ssr: false,
  loading: () => (
    <div className="w-full h-full flex items-center justify-center bg-[#FBF3DF]">
      <LoadingScreen compact subtitle="Memuat peta interaktif..." />
    </div>
  ),
});

interface CategoryOption {
  id: string;
  name: string;
  slug: string;
}

export function MapExplorerClient({
  boundaryPolygon,
  locations = [],
  zones,
  stands,
  categories,
  initialStandCode,
  initialLocationSlug,
  initialStopCodes = [],
  initialUserPosition = null,
}: {
  boundaryPolygon: LatLng[];
  locations?: MapLocation[];
  zones: MapZone[];
  stands: MapStand[];
  categories: CategoryOption[];
  initialStandCode?: string | null;
  initialLocationSlug?: string | null;
  initialStopCodes?: string[];
  initialUserPosition?: LatLng | null;
}) {
  const { t, categoryName } = useLanguage();
  const [searchQuery, setSearchQuery] = useState("");
  const [selectedCategory, setSelectedCategory] = useState("all");
  const [selectedStatus, setSelectedStatus] = useState("ALL");
  const [selectedZone, setSelectedZone] = useState("ALL");
  const [selectedLocation, setSelectedLocation] = useState<string>(
    initialLocationSlug || locations[0]?.slug || "all"
  );
  const [showFiltersMobile, setShowFiltersMobile] = useState(false);
  const [sheetMinimized, setSheetMinimized] = useState(false);

  const activeFilterCount =
    (selectedCategory !== "all" ? 1 : 0) +
    (selectedStatus !== "ALL" ? 1 : 0) +
    (selectedZone !== "ALL" ? 1 : 0) +
    (selectedLocation !== "all" ? 1 : 0);

  const hasActiveMapFilter = Boolean(searchQuery.trim() || activeFilterCount > 0);

  const initialStand = useMemo(
    () =>
      initialStandCode
        ? stands.find(
            (s) => s.code.toUpperCase() === initialStandCode.toUpperCase()
          ) ?? null
        : null,
    [initialStandCode, stands]
  );

  const uniqueLocations = useMemo(() => {
    const seen = new Set<string>();
    return locations.filter((loc) => {
      if (seen.has(loc.slug)) return false;
      seen.add(loc.slug);
      return true;
    });
  }, [locations]);

  const activeLocationObj = useMemo(
    () => uniqueLocations.find((l) => l.slug === selectedLocation) ?? null,
    [uniqueLocations, selectedLocation]
  );

  const activeBoundaryPolygon = useMemo(() => {
    if (activeLocationObj?.boundaryJson) {
      try {
        return JSON.parse(activeLocationObj.boundaryJson) as LatLng[];
      } catch {
        return boundaryPolygon;
      }
    }
    return boundaryPolygon;
  }, [activeLocationObj, boundaryPolygon]);

  const [selectedStand, setSelectedStand] = useState<MapStand | null>(
    initialStand
  );
  const [centerOverride, setCenterOverride] = useState<LatLng | null>(
    initialStand
      ? [initialStand.lat, initialStand.lng]
      : activeLocationObj
      ? [activeLocationObj.centerLat, activeLocationObj.centerLng]
      : null
  );

  // User GPS / manual position state
  const [userPosition, setUserPosition] = useState<LatLng | null>(
    initialUserPosition
  );
  const [gpsMode, setGpsMode] = useState<"off" | "live" | "simulated" | "manual">(
    initialUserPosition ? "live" : "off"
  );
  const [pickUserMode, setPickUserMode] = useState(false);
  const [gpsError, setGpsError] = useState<string | null>(null);
  const watchIdRef = useRef<number | null>(null);
  const hasCenteredLiveGpsRef = useRef(false);

  // Multi-stop "Titik Rute Jajan" state (2-4 stops)
  const initialStops = useMemo(() => {
    const out: MapStand[] = [];
    for (const c of initialStopCodes) {
      const found = stands.find((s) => s.code.toUpperCase() === c.toUpperCase());
      if (found && !out.some((x) => x.code === found.code)) {
        out.push(found);
      }
    }
    return out.slice(0, 4);
  }, [initialStopCodes, stands]);

  const [crawlStops, setCrawlStops] = useState<MapStand[]>(initialStops);
  const [crawlActive, setCrawlActive] = useState(false);
  const [crawlLegs, setCrawlLegs] = useState<
    Array<{
      order: number;
      code: string;
      name: string;
      distanceMeters: number;
      durationSeconds: number;
    }>
  >([]);
  const autoStartedStopsRef = useRef(false);

  const routeStopOrder = useMemo(() => {
    const map: Record<string, number> = {};
    if (crawlActive && crawlLegs.length > 0) {
      crawlLegs.forEach((leg) => {
        map[leg.code] = leg.order;
      });
    } else {
      crawlStops.forEach((s, idx) => {
        map[s.code] = idx + 1;
      });
    }
    return map;
  }, [crawlActive, crawlLegs, crawlStops]);

  // Navigation route state
  const [isNavigating, setIsNavigating] = useState(false);
  const [routeCoords, setRouteCoords] = useState<LatLng[]>([]);
  const [routeDistance, setRouteDistance] = useState<number | null>(null);
  const [routeDuration, setRouteDuration] = useState<number | null>(null);
  const [routeSource, setRouteSource] = useState<string | null>(null);
  const [routeLoading, setRouteLoading] = useState(false);

  // Filter zones & stands by location
  const visibleZones = useMemo(() => {
    if (selectedLocation === "all" || !activeLocationObj) return zones;
    return zones.filter((z) => z.locationId === activeLocationObj.id);
  }, [zones, selectedLocation, activeLocationObj]);

  // Filter stands
  const filteredStands = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return stands.filter((s) => {
      if (
        selectedLocation !== "all" &&
        s.location &&
        s.location.slug !== selectedLocation
      ) {
        return false;
      }
      if (selectedCategory !== "all" && s.category.slug !== selectedCategory) {
        return false;
      }
      if (
        selectedStatus !== "ALL" &&
        s.computedStatus.status !== selectedStatus
      ) {
        return false;
      }
      if (selectedZone !== "ALL" && s.zone.code !== selectedZone) {
        return false;
      }
      if (q) {
        const hay = [
          s.code,
          s.name,
          s.ownerName,
          s.category.name,
          s.zone.name,
          s.location?.name ?? "",
          ...s.products.map((p) => p.name),
        ]
          .join(" ")
          .toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [
    stands,
    searchQuery,
    selectedCategory,
    selectedStatus,
    selectedZone,
    selectedLocation,
  ]);

  // Nearest stand & current zone based on userPosition
  const userLocationMeta = useMemo(() => {
    if (!userPosition) return null;
    const zone = detectZone(userPosition, zones);
    let nearest: MapStand | null = null;
    let nearestDist = Infinity;
    for (const s of stands) {
      const d = distanceMeters(userPosition, [s.lat, s.lng]);
      if (d < nearestDist) {
        nearestDist = d;
        nearest = s;
      }
    }
    return {
      zoneName: zone ? zone.name : "Di Luar Batas Kawasan Sunmor UGM",
      nearestStand: nearest,
      nearestDistanceMeters: Math.round(nearestDist),
    };
  }, [userPosition, zones, stands]);

  // Selected stand distance from user
  const selectedStandDistance = useMemo(() => {
    if (!userPosition || !selectedStand) return null;
    return Math.round(
      distanceMeters(userPosition, [selectedStand.lat, selectedStand.lng])
    );
  }, [userPosition, selectedStand]);

  const arrivedAtStand =
    isNavigating &&
    selectedStandDistance !== null &&
    selectedStandDistance <= 25;

  // Stop live GPS watch on unmount
  useEffect(() => {
    return () => {
      if (watchIdRef.current !== null && navigator.geolocation) {
        navigator.geolocation.clearWatch(watchIdRef.current);
      }
    };
  }, []);

  const stopLiveWatch = () => {
    if (watchIdRef.current !== null && navigator.geolocation) {
      navigator.geolocation.clearWatch(watchIdRef.current);
      watchIdRef.current = null;
    }
  };

  const activateLiveGps = () => {
    setGpsError(null);
    setPickUserMode(false);
    if (!navigator.geolocation) {
      setGpsError("Browser tidak mendukung GPS. Gunakan Simulasi Sunmor.");
      return;
    }
    stopLiveWatch();
    hasCenteredLiveGpsRef.current = false;
    setGpsMode("live");
    watchIdRef.current = navigator.geolocation.watchPosition(
      (pos) => {
        const next: LatLng = [pos.coords.latitude, pos.coords.longitude];
        setUserPosition(next);
        if (!hasCenteredLiveGpsRef.current) {
          hasCenteredLiveGpsRef.current = true;
          setCenterOverride(next);
        }
      },
      () => {
        setGpsError(
          "Izin GPS ditolak. Mengaktifkan simulasi lokasi di Zona A Sunmor."
        );
        const simStart: LatLng = [-7.7728, 110.3827];
        setGpsMode("simulated");
        setUserPosition(simStart);
        setCenterOverride(simStart);
      },
      { enableHighAccuracy: true, maximumAge: 3000, timeout: 6000 }
    );
  };

  const activateSimulatedGps = () => {
    stopLiveWatch();
    setGpsError(null);
    setPickUserMode(false);
    const simPos: LatLng = activeLocationObj
      ? [activeLocationObj.centerLat - 0.0012, activeLocationObj.centerLng - 0.0005]
      : [-7.7729, 110.3827];
    setGpsMode("simulated");
    setUserPosition(simPos);
    setCenterOverride(simPos);
  };

  const handleSelectLocation = (slug: string) => {
    setSelectedLocation(slug);
    setSelectedZone("ALL");
    setSelectedStand(null);
    stopNavigation();
    const loc = locations.find((l) => l.slug === slug);
    if (loc) {
      setCenterOverride([loc.centerLat, loc.centerLng]);
    }
  };

  const handleMapClick = useCallback(
    (lat: number, lng: number) => {
      if (!pickUserMode) return;
      stopLiveWatch();
      setGpsMode("manual");
      setUserPosition([lat, lng]);
      setPickUserMode(false);
      setGpsError(null);
    },
    [pickUserMode]
  );

  // Fetch route from /api/routing whenever navigating and userPosition or selectedStand changes
  const fetchRoute = useCallback(async (from: LatLng, to: MapStand) => {
    setRouteLoading(true);
    try {
      const res = await fetch(
        `/api/routing?fromLat=${from[0]}&fromLng=${from[1]}&toLat=${to.lat}&toLng=${to.lng}`
      );
      if (res.ok) {
        const data = await res.json();
        setRouteCoords(data.coordinates ?? []);
        setRouteDistance(data.distanceMeters ?? null);
        setRouteDuration(data.durationSeconds ?? null);
        setRouteSource(data.source ?? null);
      }
    } catch {
      // ignore transient error
    } finally {
      setRouteLoading(false);
    }
  }, []);

  useEffect(() => {
    if (!isNavigating || !userPosition || !selectedStand) return;
    let active = true;
    fetch(
      `/api/routing?fromLat=${userPosition[0]}&fromLng=${userPosition[1]}&toLat=${selectedStand.lat}&toLng=${selectedStand.lng}`
    )
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (!active || !data) return;
        setRouteCoords(data.coordinates ?? []);
        setRouteDistance(data.distanceMeters ?? null);
        setRouteDuration(data.durationSeconds ?? null);
        setRouteSource(data.source ?? null);
        setRouteLoading(false);
      })
      .catch(() => {
        if (active) setRouteLoading(false);
      });
    return () => {
      active = false;
    };
  }, [isNavigating, userPosition, selectedStand]);

  const startNavigation = () => {
    if (!selectedStand) return;
    let origin = userPosition;
    if (!origin) {
      // Auto-place simulated user at Sunmor South Gate if GPS wasn't turned on yet
      origin = [-7.7729, 110.3827];
      setGpsMode("simulated");
      setUserPosition(origin);
    }
    setIsNavigating(true);
    setShowFiltersMobile(false);
    setSheetMinimized(false);
    fetchRoute(origin, selectedStand);
  };

  const stopNavigation = () => {
    setIsNavigating(false);
    setCrawlActive(false);
    setCrawlLegs([]);
    setRouteCoords([]);
    setRouteDistance(null);
    setRouteDuration(null);
  };

  const toggleCrawlStop = (stand: MapStand) => {
    setCrawlActive(false);
    setCrawlLegs([]);
    setCrawlStops((prev) => {
      if (prev.some((s) => s.code === stand.code)) {
        return prev.filter((s) => s.code !== stand.code);
      }
      if (prev.length >= 4) {
        return [...prev.slice(1), stand];
      }
      return [...prev, stand];
    });
  };

  const startMultiStopNavigation = useCallback(
    async (stopsOverride?: MapStand[]) => {
      const targetStops = stopsOverride ?? crawlStops;
      if (targetStops.length < 2) return;

      let origin = userPosition;
      if (!origin) {
        origin = activeLocationObj
          ? [
              activeLocationObj.centerLat - 0.0012,
              activeLocationObj.centerLng - 0.0005,
            ]
          : [-7.7729, 110.3827];
        setGpsMode("simulated");
        setUserPosition(origin);
      }

      setIsNavigating(false);
      setCrawlActive(true);
      setRouteLoading(true);

      try {
        const res = await fetch("/api/routing/multi", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            from: origin,
            stops: targetStops.map((s) => ({
              code: s.code,
              name: s.name,
              lat: s.lat,
              lng: s.lng,
            })),
          }),
        });
        if (res.ok) {
          const data = await res.json();
          setRouteCoords(data.coordinates ?? []);
          setRouteDistance(data.distanceMeters ?? null);
          setRouteDuration(data.durationSeconds ?? null);
          setCrawlLegs(data.legs ?? []);
          setRouteSource("multi-stop-optimizer");
        }
      } finally {
        setRouteLoading(false);
      }
    },
    [crawlStops, userPosition, activeLocationObj]
  );

  useEffect(() => {
    if (autoStartedStopsRef.current) return;
    if (initialStops.length >= 2) {
      autoStartedStopsRef.current = true;
      Promise.resolve().then(() => {
        startMultiStopNavigation(initialStops);
      });
    }
  }, [initialStops, startMultiStopNavigation]);

  // Simulated step-forward along the route to test live navigation progress
  const stepCloserAlongRoute = () => {
    if (!userPosition || !selectedStand) return;
    const nextPoint =
      routeCoords.length > 2
        ? routeCoords[Math.min(2, routeCoords.length - 1)]
        : ([
            userPosition[0] + (selectedStand.lat - userPosition[0]) * 0.45,
            userPosition[1] + (selectedStand.lng - userPosition[1]) * 0.45,
          ] as LatLng);
    setUserPosition(nextPoint);
  };

  const handleSelectStand = useCallback((stand: MapStand) => {
    setSelectedStand(stand);
    setSheetMinimized(false);
    setShowFiltersMobile(false);
    setCenterOverride([stand.lat, stand.lng]);
    setIsNavigating(false);
    setRouteCoords([]);
  }, []);

  const resetMapFilters = () => {
    setSearchQuery("");
    setSelectedCategory("all");
    setSelectedStatus("ALL");
    setSelectedZone("ALL");
    handleSelectLocation("all");
  };

  const formatDuration = (sec: number | null) => {
    if (!sec) return t("oneMinute");
    const mins = Math.max(1, Math.round(sec / 60));
    return t("minutesWalk", { n: mins });
  };

  return (
    <div className="relative -mx-4 sm:-mx-6 lg:mx-0 flex flex-col h-[calc(100dvh-4rem)] lg:h-auto lg:min-h-[calc(100vh-7.5rem)] lg:grid lg:grid-cols-12 bg-[#FBF3DF] overflow-hidden lg:overflow-visible">
      {/* LEFT SIDEBAR (Desktop) / TOP CONTROLS (Mobile) */}
      <aside className="absolute inset-x-0 top-0 z-30 pointer-events-none lg:pointer-events-auto lg:static lg:col-span-4 xl:col-span-4 lg:border-r-[1.5px] border-[#17352B] bg-transparent lg:bg-[#FBF3DF] flex flex-col max-h-[80dvh] overflow-y-auto lg:max-h-[calc(100vh-7.5rem)]">
        {/* Top Search & GPS Toolbar */}
        <div className="pointer-events-auto m-2.5 lg:m-0 p-2.5 lg:p-4 space-y-2 lg:space-y-3 rounded-2xl lg:rounded-none border-[1.5px] lg:border-0 lg:border-b-[1.5px] border-[#17352B] bg-[#FFFDF7] shadow-[0_12px_32px_rgba(23,53,43,0.22)] lg:shadow-none">
          <div className="hidden lg:block">
            <span className="block text-[10px] font-extrabold uppercase tracking-[0.14em] text-[#C7432B]">
              {t("mapEyebrow")}
            </span>
            <h1 className="text-lg font-black uppercase tracking-tight text-[#17352B] leading-none">
              {t("mapTitle")}
            </h1>
          </div>

          {/* Location Switcher (compact dropdown) */}
          {uniqueLocations.length > 0 && (
            <div className={`${showFiltersMobile ? "block" : "hidden"} lg:block`}>
              <select
                value={selectedLocation}
                onChange={(e) => handleSelectLocation(e.target.value)}
                aria-label={t("allLocations")}
                className="w-full rounded-full border-[1.5px] border-[#17352B] bg-[#FBF3DF] px-3.5 py-2 text-[11px] font-extrabold uppercase tracking-wider text-[#17352B] cursor-pointer focus:outline-none focus:ring-2 focus:ring-[#C7432B]"
              >
                <option value="all">{t("allLocations")}</option>
                {uniqueLocations.map((loc) => (
                  <option key={loc.id} value={loc.slug}>
                    {loc.name}
                  </option>
                ))}
              </select>
            </div>
          )}

          {/* Search Stand Input */}
          <div className="flex items-center gap-2">
            <div className="relative flex-1 min-w-0">
              <Search className="w-4 h-4 text-[#17352B]/60 absolute left-3.5 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder={t("mapSearchPlaceholder")}
                className="w-full pl-9 pr-3 py-2 lg:py-2 rounded-full border-[1.5px] border-[#17352B] bg-[#FBF3DF] text-xs font-medium focus:outline-none focus:ring-2 focus:ring-[#C7432B]"
              />
            </div>
            <button
              type="button"
              onClick={() => setShowFiltersMobile((v) => !v)}
              aria-expanded={showFiltersMobile}
              aria-label={showFiltersMobile ? "Tutup kontrol peta" : "Buka kontrol peta"}
              className={`lg:hidden shrink-0 inline-flex items-center gap-1.5 rounded-full border-[1.5px] border-[#17352B] px-3 py-2 text-[11px] font-extrabold uppercase cursor-pointer transition-colors ${
                showFiltersMobile || activeFilterCount > 0
                  ? "bg-[#17352B] text-[#FBF3DF]"
                  : "bg-[#F2A81D] text-[#17352B] hover:bg-[#F2A81D]/85"
              }`}
            >
              <SlidersHorizontal className="w-3.5 h-3.5" />
              <span>{t("filter")}</span>
              {activeFilterCount > 0 && (
                <span className="grid place-items-center min-w-[17px] h-[17px] px-1 rounded-full bg-[#F2A81D] text-[#17352B] text-[10px] font-black leading-none">
                  {activeFilterCount}
                </span>
              )}
              <ChevronDown
                className={`w-3.5 h-3.5 transition-transform duration-200 ${
                  showFiltersMobile ? "rotate-180" : ""
                }`}
              />
            </button>
          </div>

          {/* Hasil pencarian cepat (HP): ketuk untuk memilih booth */}
          {searchQuery.trim() && (
            <div className="lg:hidden divide-y divide-[#17352B]/10 rounded-xl border-[1.5px] border-[#17352B] bg-[#FFFDF7] overflow-hidden">
              {filteredStands.length === 0 ? (
                <p className="px-3 py-2.5 text-xs font-semibold text-[#17352B]/70">
                  {t("noBoothMatch")}
                </p>
              ) : (
                filteredStands.slice(0, 5).map((stand) => (
                  <button
                    key={stand.code}
                    type="button"
                    onClick={() => {
                      handleSelectStand(stand);
                      setSearchQuery("");
                    }}
                    className="w-full text-left px-3 py-2.5 flex items-center justify-between gap-3 cursor-pointer active:bg-[#F2A81D]/25"
                  >
                    <span className="min-w-0">
                      <span className="block text-[10px] font-black uppercase text-[#C7432B]">
                        {stand.code} · {stand.zone.code}
                      </span>
                      <span className="block text-xs font-extrabold uppercase truncate">
                        {stand.name}
                      </span>
                    </span>
                    <StandStatusBadge
                      status={stand.computedStatus.status}
                      compact
                    />
                  </button>
                ))
              )}
            </div>
          )}

          {/* GPS Controls */}
          <div className={`${showFiltersMobile ? "flex" : "hidden"} lg:flex flex-nowrap lg:flex-wrap gap-1.5 lg:gap-2 overflow-x-auto no-scrollbar pb-0.5 lg:pb-0`}>
            <button
              type="button"
              onClick={activateLiveGps}
              className={`shrink-0 whitespace-nowrap inline-flex items-center gap-1.5 rounded-full border-[1.5px] border-[#17352B] px-3 py-1.5 text-[11px] font-extrabold uppercase tracking-wider cursor-pointer transition-colors ${
                gpsMode === "live"
                  ? "bg-[#17624A] text-[#FFFDF7]"
                  : "bg-[#17352B] text-[#FBF3DF] hover:bg-[#C7432B]"
              }`}
            >
              <LocateFixed className="w-3.5 h-3.5" />
              {t("useGps")}
            </button>

            <button
              type="button"
              onClick={activateSimulatedGps}
              className={`shrink-0 whitespace-nowrap inline-flex items-center gap-1.5 rounded-full border-[1.5px] border-[#17352B] px-3 py-1.5 text-[11px] font-bold uppercase tracking-wider cursor-pointer transition-colors ${
                gpsMode === "simulated"
                  ? "bg-[#F2A81D] text-[#17352B]"
                  : "bg-[#FBF3DF] text-[#17352B] hover:bg-[#F2A81D]"
              }`}
            >
              <Navigation className="w-3.5 h-3.5" />
              {t("simulateSunmor")}
            </button>

            <button
              type="button"
              onClick={() => setPickUserMode((v) => !v)}
              className={`shrink-0 whitespace-nowrap inline-flex items-center gap-1.5 rounded-full border-[1.5px] border-[#17352B] px-3 py-1.5 text-[11px] font-bold uppercase tracking-wider cursor-pointer transition-colors ${
                pickUserMode
                  ? "bg-[#C7432B] text-[#FFFDF7]"
                  : "bg-[#FFFDF7] text-[#17352B] hover:bg-[#FBF3DF]"
              }`}
            >
              <MousePointerClick className="w-3.5 h-3.5" />
              {pickUserMode ? t("clickMap") : t("pickManual")}
            </button>
          </div>

          {gpsError && (
            <p className="text-[11px] font-semibold text-[#C7432B]">
              {gpsError}
            </p>
          )}
        </div>

        {/* Filter Chips */}
        <div
          className={`${
            showFiltersMobile ? "block" : "hidden lg:block"
          } pointer-events-auto mx-2.5 lg:mx-0 p-4 space-y-3 rounded-2xl lg:rounded-none border-[1.5px] lg:border-0 lg:border-b-[1.5px] border-[#17352B] bg-[#FBF3DF] shadow-[0_12px_32px_rgba(23,53,43,0.22)] lg:shadow-none`}
        >
          <div>
            <div className="flex items-center justify-between gap-2 mb-1.5">
              <p className="text-[10px] font-extrabold uppercase tracking-wider text-[#17352B]/70">
                {t("categoryCount", { n: filteredStands.length })}
              </p>
              {hasActiveMapFilter && (
                <button
                  type="button"
                  onClick={resetMapFilters}
                  className="inline-flex items-center gap-1 text-[10px] font-extrabold uppercase text-[#C7432B] hover:underline cursor-pointer"
                >
                  <RotateCcw className="w-3 h-3" />
                  {t("resetFilter")}
                </button>
              )}
            </div>
            <div className="flex flex-nowrap lg:flex-wrap gap-1.5 overflow-x-auto no-scrollbar pb-0.5 lg:pb-0">
              <button
                type="button"
                onClick={() => setSelectedCategory("all")}
                className={`shrink-0 rounded-full border-[1.5px] border-[#17352B] px-2.5 py-0.5 text-[10px] font-bold uppercase cursor-pointer ${
                  selectedCategory === "all"
                    ? "bg-[#17352B] text-[#FBF3DF]"
                    : "bg-[#FFFDF7]"
                }`}
              >
                {t("all")}
              </button>
              {categories.map((c) => (
                <button
                  key={c.id}
                  type="button"
                  onClick={() => setSelectedCategory(c.slug)}
                  className={`shrink-0 rounded-full border-[1.5px] border-[#17352B] px-2.5 py-0.5 text-[10px] font-bold uppercase cursor-pointer ${
                    selectedCategory === c.slug
                      ? "bg-[#C7432B] text-[#FFFDF7]"
                      : "bg-[#FFFDF7]"
                  }`}
                >
                  {categoryName(c.slug, c.name)}
                </button>
              ))}
            </div>
          </div>

          <div className="grid grid-cols-2 gap-2">
            <div>
              <label className="block text-[10px] font-extrabold uppercase tracking-wider text-[#17352B]/70 mb-1">
                {t("boothStatus")}
              </label>
              <select
                value={selectedStatus}
                onChange={(e) => setSelectedStatus(e.target.value)}
                className="w-full rounded-lg border-[1.5px] border-[#17352B] bg-[#FFFDF7] px-2.5 py-1.5 text-xs font-bold"
              >
                <option value="ALL">{t("allStatuses")}</option>
                <option value="OPEN">{t("statusOpen")}</option>
                <option value="NOT_OPEN_YET">{t("statusNotYet")}</option>
                <option value="TEMPORARILY_UNAVAILABLE">{t("statusHoliday")}</option>
                <option value="RELOCATED">{t("statusRelocated")}</option>
                <option value="CLOSED">{t("statusClosed")}</option>
              </select>
            </div>
            <div>
              <label className="block text-[10px] font-extrabold uppercase tracking-wider text-[#17352B]/70 mb-1">
                {t("sunmorZone")}
              </label>
              <select
                value={selectedZone}
                onChange={(e) => setSelectedZone(e.target.value)}
                className="w-full rounded-lg border-[1.5px] border-[#17352B] bg-[#FFFDF7] px-2.5 py-1.5 text-xs font-bold"
              >
                <option value="ALL">{t("allZones")}</option>
                {visibleZones.map((z) => (
                  <option key={z.id} value={z.code}>
                    {z.code}
                  </option>
                ))}
              </select>
            </div>
          </div>
        </div>

        {/* YOU ARE HERE Card */}
        {userLocationMeta && (
          <div className="hidden lg:block lg:m-4 lg:mb-0 lg:p-3.5 bg-[#FFFDF7] border-[1.5px] border-[#17352B] editorial-shadow-sm space-y-1">
            <div className="flex items-center justify-between">
              <span className="inline-flex items-center gap-1.5 rounded-full bg-[#C7432B] text-[#FFFDF7] border border-[#17352B] px-2.5 py-0.5 text-[10px] font-black uppercase tracking-wider">
                <MapPin className="w-3 h-3" /> {t("youAreHere")}
              </span>
              <span className="text-[10px] font-bold uppercase text-[#17352B]/60">
                {gpsMode === "live"
                  ? t("liveGps")
                  : gpsMode === "simulated"
                  ? t("simulation")
                  : t("manual")}
              </span>
            </div>
            <p className="text-xs font-bold text-[#17352B]">
              {t("yourLocation", { zone: userLocationMeta.zoneName })}
            </p>
            {userLocationMeta.nearestStand && (
              <div className="pt-1 border-t border-[#17352B]/15 flex items-center justify-between gap-2 text-xs">
                <button
                  type="button"
                  onClick={() =>
                    handleSelectStand(userLocationMeta.nearestStand!)
                  }
                  className="text-left font-extrabold hover:text-[#C7432B] cursor-pointer"
                >
                  {t("nearestBooth", {
                    code: userLocationMeta.nearestStand.code,
                    name: userLocationMeta.nearestStand.name,
                  })}
                </button>
                <span className="shrink-0 font-black text-[#C7432B]">
                  {userLocationMeta.nearestDistanceMeters} m
                </span>
              </div>
            )}
          </div>
        )}

        {/* TITIK RUTE JAJAN (Multi-Stop Food Crawl Planner) */}
        {(crawlStops.length > 0 || crawlActive) && (
          <div className="pointer-events-auto mx-2.5 lg:m-4 lg:mb-0 p-3 bg-[#FFFDF7] border-[1.5px] border-[#17352B] rounded-2xl lg:rounded-none editorial-shadow-sm space-y-2.5">
            <div className="flex items-center justify-between gap-2">
              <span className="inline-flex items-center gap-1.5 rounded-full bg-[#F2A81D] border border-[#17352B] px-2.5 py-0.5 text-[10px] font-black uppercase tracking-wider">
                <Route className="w-3 h-3" /> TITIK RUTE JAJAN ({crawlStops.length}/4)
              </span>
              <button
                type="button"
                onClick={() => {
                  setCrawlStops([]);
                  stopNavigation();
                }}
                className="text-[10px] font-extrabold uppercase text-[#C7432B] hover:underline cursor-pointer"
              >
                Reset
              </button>
            </div>

            {crawlActive && crawlLegs.length > 0 ? (
              <div className="space-y-1.5">
                <div className="flex items-center justify-between text-xs font-black text-[#C7432B]">
                  <span>Total: {routeDistance ?? 0} meter</span>
                  <span>{formatDuration(routeDuration)}</span>
                </div>
                <div className="space-y-1">
                  {crawlLegs.map((leg) => (
                    <div
                      key={leg.code}
                      className="flex items-center justify-between text-[11px] bg-[#FBF3DF] border border-[#17352B]/30 px-2.5 py-1"
                    >
                      <span className="font-bold truncate">
                        {leg.order}. {leg.code} – {leg.name}
                      </span>
                      <span className="shrink-0 font-black text-[#17352B]/75 ml-2">
                        +{leg.distanceMeters}m
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            ) : (
              <div className="flex flex-wrap gap-1.5">
                {crawlStops.map((s, idx) => (
                  <button
                    key={s.code}
                    type="button"
                    onClick={() => toggleCrawlStop(s)}
                    className="inline-flex items-center gap-1 rounded-full border border-[#17352B] bg-[#FBF3DF] px-2.5 py-0.5 text-[10px] font-bold cursor-pointer hover:bg-[#C7432B] hover:text-[#FFFDF7]"
                  >
                    <span>
                      {idx + 1}. {s.code}
                    </span>
                    <X className="w-3 h-3" />
                  </button>
                ))}
              </div>
            )}

            <div className="flex gap-2">
              {crawlStops.length >= 2 ? (
                <button
                  type="button"
                  onClick={() => startMultiStopNavigation()}
                  disabled={routeLoading}
                  className="flex-1 rounded-full border-[1.5px] border-[#17352B] bg-[#C7432B] text-[#FFFDF7] py-2 text-[11px] font-extrabold uppercase tracking-wider hover:bg-[#17352B] transition-colors cursor-pointer"
                >
                  {routeLoading
                    ? "Mengurutkan Rute..."
                    : crawlActive
                    ? "Urutkan Ulang Rute"
                    : "Urutkan & Mulai Rute Jajan →"}
                </button>
              ) : (
                <p className="text-[11px] font-semibold text-[#17352B]/70">
                  Pilih minimal 2 lapak (maks. 4) untuk mengurutkan rute jalan kaki.
                </p>
              )}
            </div>
          </div>
        )}

        {/* Selected Stand Desktop Panel OR Stand List */}
        <div className="hidden lg:block p-4 space-y-3 flex-1">
          {selectedStand ? (
            <div className="bg-[#FFFDF7] border-[1.5px] border-[#17352B] editorial-shadow p-4 space-y-3">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <span className="text-[10px] font-black uppercase tracking-wider text-[#C7432B]">
                    {selectedStand.code} · {selectedStand.zone.code}
                  </span>
                  <h2 className="text-lg font-black uppercase tracking-tight leading-tight">
                    {selectedStand.name}
                  </h2>
                </div>
                <div className="flex items-center gap-1.5 shrink-0">
                  <BookmarkButton standCode={selectedStand.code} variant="icon" />
                  <button
                    type="button"
                    onClick={() => {
                      setSelectedStand(null);
                      stopNavigation();
                    }}
                    className="p-1 rounded-full border-[1.5px] border-[#17352B] hover:bg-[#17352B] hover:text-[#FFFDF7] cursor-pointer"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>
              </div>

              <div className="aspect-[16/9] w-full overflow-hidden border-[1.5px] border-[#17352B]">
                <img
                  src={selectedStand.image}
                  alt={selectedStand.name}
                  className="w-full h-full object-cover"
                />
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2">
                <StandStatusBadge status={selectedStand.computedStatus.status} />
                <span className="text-[11px] font-semibold text-[#17352B]/70 flex items-center gap-1">
                  <Clock className="w-3 h-3" />
                  {t("updated", { ago: selectedStand.computedStatus.updatedAgo })}
                </span>
              </div>

              {selectedStand.statusNote && (
                <p className="text-xs bg-[#FBF3DF] border border-[#17352B]/30 p-2.5 font-medium">
                  &ldquo;{selectedStand.statusNote}&rdquo;
                </p>
              )}

              {/* Navigation Metrics */}
              {isNavigating && (
                <div
                  className={`p-3 border-[1.5px] border-[#17352B] space-y-2 ${
                    arrivedAtStand ? "bg-[#17624A] text-[#FFFDF7]" : "bg-[#FBF3DF]"
                  }`}
                >
                  {arrivedAtStand ? (
                    <div className="flex items-center gap-2 text-xs font-black uppercase">
                      <CheckCircle2 className="w-4 h-4 shrink-0" />
                      {t("arrivedDesktop")}
                    </div>
                  ) : (
                    <>
                      <div className="flex items-center justify-between text-xs font-extrabold uppercase">
                        <span className="flex items-center gap-1.5">
                          <Footprints className="w-4 h-4 text-[#C7432B]" />
                          {t("walkingRoute")}
                        </span>
                        <span>
                          {routeLoading
                            ? t("calculating")
                            : t("meters", { n: routeDistance ?? selectedStandDistance ?? 0 })}
                        </span>
                      </div>
                      <p className="text-xs font-semibold">
                        {t("estimate", { duration: formatDuration(routeDuration) })}
                        {routeSource === "sunmor-walkway-graph"
                          ? t("walkway")
                          : ""}
                      </p>
                      {gpsMode === "simulated" && (
                        <button
                          type="button"
                          onClick={stepCloserAlongRoute}
                          className="w-full rounded-full border-[1.5px] border-[#17352B] bg-[#FFFDF7] text-[#17352B] py-1.5 text-[10px] font-extrabold uppercase tracking-wider hover:bg-[#F2A81D] cursor-pointer"
                        >
                          {t("simWalkCloser")}
                        </button>
                      )}
                    </>
                  )}
                </div>
              )}

              <div className="grid grid-cols-2 gap-2 pt-1">
                {isNavigating ? (
                  <button
                    type="button"
                    onClick={stopNavigation}
                    className="rounded-full border-[1.5px] border-[#17352B] bg-[#C7432B] text-[#FFFDF7] py-2.5 text-[11px] font-extrabold uppercase tracking-wider cursor-pointer"
                  >
                    {t("stopRoute")}
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={startNavigation}
                    className="rounded-full border-[1.5px] border-[#17352B] bg-[#C7432B] text-[#FFFDF7] py-2.5 text-[11px] font-extrabold uppercase tracking-wider hover:bg-[#17352B] transition-colors cursor-pointer"
                  >
                    {t("startNavigation")}
                  </button>
                )}
                <Link
                  href={`/stands/${selectedStand.code}`}
                  className="inline-flex items-center justify-center gap-1 rounded-full border-[1.5px] border-[#17352B] bg-[#17352B] text-[#FBF3DF] py-2.5 text-[11px] font-extrabold uppercase tracking-wider hover:bg-[#F2A81D] hover:text-[#17352B] transition-colors"
                >
                  {t("menuStock")} <ArrowRight className="w-3.5 h-3.5" />
                </Link>
              </div>
              <button
                type="button"
                onClick={() => toggleCrawlStop(selectedStand)}
                className={`w-full inline-flex items-center justify-center gap-1.5 rounded-full border-[1.5px] border-[#17352B] py-2 text-[11px] font-extrabold uppercase tracking-wider cursor-pointer transition-colors ${
                  crawlStops.some((s) => s.code === selectedStand.code)
                    ? "bg-[#17624A] text-[#FFFDF7]"
                    : "bg-[#FBF3DF] text-[#17352B] hover:bg-[#F2A81D]"
                }`}
              >
                {crawlStops.some((s) => s.code === selectedStand.code) ? (
                  <>
                    <Check className="w-3.5 h-3.5" /> Di Rute Jajan (Klik Hapus)
                  </>
                ) : (
                  <>
                    <Plus className="w-3.5 h-3.5" /> Tambah ke Titik Rute Jajan
                  </>
                )}
              </button>
            </div>
          ) : (
            <div className="space-y-2">
              <p className="text-[11px] font-extrabold uppercase tracking-wider text-[#17352B]/70">
                {t("boothList", { n: filteredStands.length })}
              </p>
              {filteredStands.map((stand) => (
                <button
                  key={stand.code}
                  type="button"
                  onClick={() => handleSelectStand(stand)}
                  className="w-full text-left bg-[#FFFDF7] border-[1.5px] border-[#17352B] p-3 flex items-center justify-between gap-3 hover:bg-[#F2A81D]/25 transition-colors cursor-pointer"
                >
                  <div className="min-w-0">
                    <div className="flex items-center gap-2 mb-0.5">
                      <span className="text-[10px] font-black uppercase text-[#C7432B]">
                        {stand.code}
                      </span>
                      <StandStatusBadge
                        status={stand.computedStatus.status}
                        compact
                      />
                    </div>
                    <p className="text-xs font-extrabold uppercase truncate">
                      {stand.name}
                    </p>
                    <p className="text-[10px] font-medium text-[#17352B]/65 truncate">
                      {stand.category.name} · {stand.zone.code}
                    </p>
                  </div>
                  <div className="flex items-center gap-1.5 shrink-0">
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        toggleCrawlStop(stand);
                      }}
                      title="Tambah ke Titik Rute Jajan"
                      className={`px-2 py-1 rounded-full border border-[#17352B] text-[10px] font-extrabold uppercase cursor-pointer ${
                        crawlStops.some((s) => s.code === stand.code)
                          ? "bg-[#17624A] text-[#FFFDF7]"
                          : "bg-[#FBF3DF] hover:bg-[#F2A81D]"
                      }`}
                    >
                      {crawlStops.some((s) => s.code === stand.code) ? "✓ Rute" : "+ Rute"}
                    </button>
                    <span className="text-xs font-black">→</span>
                  </div>
                </button>
              ))}
            </div>
          )}
        </div>
      </aside>

      {/* RIGHT MAP CANVAS */}
      <div className="flex-1 min-h-0 lg:col-span-8 xl:col-span-8 relative lg:h-[calc(100vh-7.5rem)]">
        <SunmorMap
          boundaryPolygon={activeBoundaryPolygon}
          zones={visibleZones}
          stands={filteredStands}
          selectedStandCode={selectedStand?.code}
          routeStopOrder={routeStopOrder}
          userPosition={userPosition}
          routeCoords={routeCoords}
          pickLocationMode={pickUserMode}
          onSelectStand={handleSelectStand}
          onMapClick={handleMapClick}
          centerOverride={centerOverride}
          zoom={16}
        />

        {/* Floating Map Legend (Top Right) */}
        <div className="hidden lg:flex absolute top-3 right-3 z-10 bg-[#FFFDF7] border-[1.5px] border-[#17352B] px-3 py-2 gap-3 text-[10px] font-bold uppercase editorial-shadow-sm">
          <span className="flex items-center gap-1">
            <span className="w-2.5 h-2.5 rounded-full bg-[#17624A] border border-[#17352B]" />
            {t("legendOpen")}
          </span>
          <span className="flex items-center gap-1">
            <span className="w-2.5 h-2.5 rounded-full bg-[#F2A81D] border border-[#17352B]" />
            {t("legendSoonMoved")}
          </span>
          <span className="flex items-center gap-1">
            <span className="w-2.5 h-2.5 rounded-full bg-[#C7432B] border border-[#17352B]" />
            {t("legendClosed")}
          </span>
        </div>

        {/* Chip posisi ringkas (HP) saat belum memilih booth */}
        {userLocationMeta && !selectedStand && (
          <button
            type="button"
            onClick={() =>
              userLocationMeta.nearestStand &&
              handleSelectStand(userLocationMeta.nearestStand)
            }
            className="lg:hidden absolute top-[4.75rem] left-2.5 right-16 z-20 text-left rounded-full border-[1.5px] border-[#17352B] bg-[#FFFDF7]/95 px-3.5 py-2 shadow-[0_8px_24px_rgba(23,53,43,0.2)] cursor-pointer"
          >
            <span className="block text-[11px] font-extrabold truncate">
              <MapPin className="inline w-3.5 h-3.5 -mt-0.5 text-[#C7432B]" />{" "}
              {userLocationMeta.zoneName}
              {userLocationMeta.nearestStand
                ? ` · ${t("nearestShort", { code: userLocationMeta.nearestStand.code, n: userLocationMeta.nearestDistanceMeters })}`
                : ""}
            </span>
          </button>
        )}

        {/* Tombol GPS melayang (HP): selalu terjangkau jempol */}
        <button
          type="button"
          onClick={activateLiveGps}
          aria-label={t("useMyGps")}
          className={`lg:hidden absolute top-[4.75rem] right-2.5 z-20 w-11 h-11 grid place-items-center rounded-full border-[1.5px] border-[#17352B] shadow-[0_8px_24px_rgba(23,53,43,0.25)] cursor-pointer ${
            gpsMode === "live"
              ? "bg-[#17624A] text-[#FFFDF7]"
              : "bg-[#FFFDF7] text-[#17352B]"
          }`}
        >
          <LocateFixed className="w-5 h-5" />
        </button>

        {/* MOBILE BOTTOM SHEET FOR SELECTED STAND */}
        {selectedStand && (
          <div className="lg:hidden fixed bottom-[4.75rem] left-2.5 right-2.5 z-40 rounded-2xl bg-[#FFFDF7] border-[1.5px] border-[#17352B] shadow-[0_16px_40px_rgba(23,53,43,0.3)] p-3 space-y-2">
            <div className="flex items-start justify-between gap-2">
              <div className="min-w-0">
                <div className="flex items-center gap-2">
                  <span className="text-[10px] font-black text-[#C7432B]">
                    {selectedStand.code}
                  </span>
                  <StandStatusBadge
                    status={selectedStand.computedStatus.status}
                    compact
                  />
                  {selectedStandDistance !== null && (
                    <span className="text-[10px] font-extrabold text-[#17352B]/75">
                      · {selectedStandDistance} m
                    </span>
                  )}
                </div>
                <h3 className="text-sm font-black uppercase truncate mt-0.5">
                  {selectedStand.name}
                </h3>
                {!sheetMinimized && !isNavigating && (
                  <p className="text-[11px] font-medium text-[#17352B]/70 truncate">
                    {selectedStand.zone.name}
                  </p>
                )}
              </div>
              <div className="flex items-center gap-1.5 shrink-0">
                <BookmarkButton standCode={selectedStand.code} variant="icon" />
                <button
                  type="button"
                  onClick={() => setSheetMinimized((v) => !v)}
                  aria-label={sheetMinimized ? "Perbesar panel" : "Perkecil panel"}
                  className="p-1.5 rounded-full border-[1.5px] border-[#17352B] bg-[#FBF3DF]"
                >
                  {sheetMinimized ? (
                    <ChevronUp className="w-3.5 h-3.5" />
                  ) : (
                    <ChevronDown className="w-3.5 h-3.5" />
                  )}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setSelectedStand(null);
                    stopNavigation();
                  }}
                  aria-label="Tutup panel booth"
                  className="p-1.5 rounded-full border-[1.5px] border-[#17352B] bg-[#FBF3DF]"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>

            {!sheetMinimized && (
              <>
                {isNavigating && (
                  <div
                    className={`px-3 py-2 border-[1.5px] border-[#17352B] text-xs font-bold flex items-center justify-between gap-2 ${
                      arrivedAtStand
                        ? "bg-[#17624A] text-[#FFFDF7]"
                        : "bg-[#FBF3DF]"
                    }`}
                  >
                    <span>
                      {arrivedAtStand
                        ? t("arrived")
                        : `${
                            routeDistance ?? selectedStandDistance ?? 0
                          }m · ${formatDuration(routeDuration)}`}
                    </span>
                    {gpsMode === "simulated" && !arrivedAtStand && (
                      <button
                        type="button"
                        onClick={stepCloserAlongRoute}
                        className="rounded-full bg-[#17352B] text-[#FBF3DF] px-2.5 py-0.5 text-[10px] font-extrabold uppercase"
                      >
                        {t("moveStep")}
                      </button>
                    )}
                  </div>
                )}

                <div className="grid grid-cols-3 gap-1.5">
                  <button
                    type="button"
                    onClick={isNavigating ? stopNavigation : startNavigation}
                    className="rounded-full border-[1.5px] border-[#17352B] bg-[#C7432B] text-[#FFFDF7] py-2.5 text-[10px] font-extrabold uppercase tracking-wider"
                  >
                    {isNavigating ? t("stop") : t("navigateHere")}
                  </button>
                  <button
                    type="button"
                    onClick={() => toggleCrawlStop(selectedStand)}
                    className={`rounded-full border-[1.5px] border-[#17352B] py-2.5 text-[10px] font-extrabold uppercase tracking-wider ${
                      crawlStops.some((s) => s.code === selectedStand.code)
                        ? "bg-[#17624A] text-[#FFFDF7]"
                        : "bg-[#F2A81D] text-[#17352B]"
                    }`}
                  >
                    {crawlStops.some((s) => s.code === selectedStand.code)
                      ? "✓ Rute"
                      : "+ Rute Jajan"}
                  </button>
                  <Link
                    href={`/stands/${selectedStand.code}`}
                    className="inline-flex items-center justify-center rounded-full border-[1.5px] border-[#17352B] bg-[#17352B] text-[#FBF3DF] py-2.5 text-[10px] font-extrabold uppercase tracking-wider"
                  >
                    Detail
                  </Link>
                </div>
              </>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
