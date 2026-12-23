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

const SunmorMap = dynamic(() => import("./SunmorMap"), {
  ssr: false,
  loading: () => (
    <div className="w-full h-full flex items-center justify-center bg-[#F5EBDD] text-xs font-extrabold uppercase tracking-widest">
      Loading Sunmor Digital Map...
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
}: {
  boundaryPolygon: LatLng[];
  locations?: MapLocation[];
  zones: MapZone[];
  stands: MapStand[];
  categories: CategoryOption[];
  initialStandCode?: string | null;
  initialLocationSlug?: string | null;
}) {
  const [searchQuery, setSearchQuery] = useState("");
  const [selectedCategory, setSelectedCategory] = useState("all");
  const [selectedStatus, setSelectedStatus] = useState("ALL");
  const [selectedZone, setSelectedZone] = useState("ALL");
  const [selectedLocation, setSelectedLocation] = useState<string>(
    initialLocationSlug || locations[0]?.slug || "all"
  );
  const [showFiltersMobile, setShowFiltersMobile] = useState(false);
  const [sheetMinimized, setSheetMinimized] = useState(false);

  const initialStand = useMemo(
    () =>
      initialStandCode
        ? stands.find(
            (s) => s.code.toUpperCase() === initialStandCode.toUpperCase()
          ) ?? null
        : null,
    [initialStandCode, stands]
  );

  const activeLocationObj = useMemo(
    () => locations.find((l) => l.slug === selectedLocation) ?? null,
    [locations, selectedLocation]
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
  const [userPosition, setUserPosition] = useState<LatLng | null>(null);
  const [gpsMode, setGpsMode] = useState<"off" | "live" | "simulated" | "manual">(
    "off"
  );
  const [pickUserMode, setPickUserMode] = useState(false);
  const [gpsError, setGpsError] = useState<string | null>(null);
  const watchIdRef = useRef<number | null>(null);
  const hasCenteredLiveGpsRef = useRef(false);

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
    fetchRoute(origin, selectedStand);
  };

  const stopNavigation = () => {
    setIsNavigating(false);
    setRouteCoords([]);
    setRouteDistance(null);
    setRouteDuration(null);
  };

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
    setCenterOverride([stand.lat, stand.lng]);
    setIsNavigating(false);
    setRouteCoords([]);
  }, []);

  const formatDuration = (sec: number | null) => {
    if (!sec) return "1 mnt";
    const mins = Math.max(1, Math.round(sec / 60));
    return `${mins} menit jalan kaki`;
  };

  return (
    <div className="flex flex-col h-[calc(100dvh-7.5rem)] lg:h-auto lg:min-h-[calc(100vh-7.5rem)] lg:grid lg:grid-cols-12 bg-[#F5EBDD] overflow-hidden lg:overflow-visible">
      {/* LEFT SIDEBAR (Desktop) / TOP CONTROLS (Mobile) */}
      <aside className="shrink-0 lg:col-span-4 xl:col-span-4 border-b-[1.5px] lg:border-b-0 lg:border-r-[1.5px] border-[#171717] bg-[#F5EBDD] flex flex-col max-h-[46vh] overflow-y-auto lg:max-h-[calc(100vh-7.5rem)]">
        {/* Top Search & GPS Toolbar */}
        <div className="p-3 lg:p-4 space-y-2 lg:space-y-3 border-b-[1.5px] border-[#171717] bg-[#FFF9F0]">
          <div className="flex items-center justify-between gap-2">
            <div>
              <span className="hidden sm:block text-[10px] font-extrabold uppercase tracking-[0.14em] text-[#E72B2B]">
                SUNMOR UGM DIGITAL MAP
              </span>
              <h1 className="text-sm sm:text-lg font-black uppercase tracking-tight text-[#171717] leading-none">
                EXPLORE &amp; NAVIGATE
              </h1>
            </div>
            <button
              type="button"
              onClick={() => setShowFiltersMobile((v) => !v)}
              className="lg:hidden inline-flex items-center gap-1 rounded-full border-[1.5px] border-[#171717] bg-[#F5EBDD] px-3 py-1 text-[11px] font-bold uppercase cursor-pointer"
            >
              <SlidersHorizontal className="w-3.5 h-3.5" />
              {showFiltersMobile ? "Tutup Filter" : "Filter"}
            </button>
          </div>

          {/* Location Switcher */}
          {locations.length > 0 && (
            <div className="flex flex-nowrap gap-1.5 overflow-x-auto no-scrollbar pb-0.5">
              <button
                type="button"
                onClick={() => handleSelectLocation("all")}
                className={`shrink-0 rounded-full border-[1.5px] border-[#171717] px-3 py-1 text-[10px] font-extrabold uppercase tracking-wider cursor-pointer ${
                  selectedLocation === "all"
                    ? "bg-[#171717] text-[#F5EBDD]"
                    : "bg-[#F5EBDD] text-[#171717]"
                }`}
              >
                Semua Lokasi
              </button>
              {locations.map((loc) => (
                <button
                  key={loc.id}
                  type="button"
                  onClick={() => handleSelectLocation(loc.slug)}
                  className={`shrink-0 rounded-full border-[1.5px] border-[#171717] px-3 py-1 text-[10px] font-extrabold uppercase tracking-wider cursor-pointer ${
                    selectedLocation === loc.slug
                      ? "bg-[#E72B2B] text-[#FFF9F0]"
                      : "bg-[#F5EBDD] text-[#171717]"
                  }`}
                >
                  {loc.name}
                </button>
              ))}
            </div>
          )}

          {/* Search Stand Input */}
          <div className="relative">
            <Search className="w-4 h-4 text-[#171717]/60 absolute left-3.5 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Cari stand, produk, atau kode (SM-B012)..."
              className="w-full pl-9 pr-3 py-1.5 lg:py-2 rounded-full border-[1.5px] border-[#171717] bg-[#F5EBDD] text-xs font-medium focus:outline-none focus:ring-2 focus:ring-[#E72B2B]"
            />
          </div>

          {/* GPS Controls */}
          <div className="flex flex-nowrap lg:flex-wrap gap-1.5 lg:gap-2 overflow-x-auto no-scrollbar pb-0.5 lg:pb-0">
            <button
              type="button"
              onClick={activateLiveGps}
              className={`inline-flex items-center gap-1.5 rounded-full border-[1.5px] border-[#171717] px-3 py-1.5 text-[11px] font-extrabold uppercase tracking-wider cursor-pointer transition-colors ${
                gpsMode === "live"
                  ? "bg-[#72966B] text-[#FFF9F0]"
                  : "bg-[#171717] text-[#F5EBDD] hover:bg-[#E72B2B]"
              }`}
            >
              <LocateFixed className="w-3.5 h-3.5" />
              Gunakan GPS
            </button>

            <button
              type="button"
              onClick={activateSimulatedGps}
              className={`inline-flex items-center gap-1.5 rounded-full border-[1.5px] border-[#171717] px-3 py-1.5 text-[11px] font-bold uppercase tracking-wider cursor-pointer transition-colors ${
                gpsMode === "simulated"
                  ? "bg-[#E99A45] text-[#171717]"
                  : "bg-[#F5EBDD] text-[#171717] hover:bg-[#E99A45]"
              }`}
            >
              <Navigation className="w-3.5 h-3.5" />
              Simulasi Sunmor
            </button>

            <button
              type="button"
              onClick={() => setPickUserMode((v) => !v)}
              className={`inline-flex items-center gap-1.5 rounded-full border-[1.5px] border-[#171717] px-3 py-1.5 text-[11px] font-bold uppercase tracking-wider cursor-pointer transition-colors ${
                pickUserMode
                  ? "bg-[#E72B2B] text-[#FFF9F0]"
                  : "bg-[#FFF9F0] text-[#171717] hover:bg-[#F5EBDD]"
              }`}
            >
              <MousePointerClick className="w-3.5 h-3.5" />
              {pickUserMode ? "Klik Peta..." : "Pilih Posisi Manual"}
            </button>
          </div>

          {gpsError && (
            <p className="text-[11px] font-semibold text-[#C85C50]">
              {gpsError}
            </p>
          )}
        </div>

        {/* Filter Chips */}
        <div
          className={`${
            showFiltersMobile ? "block" : "hidden lg:block"
          } p-4 space-y-3 border-b-[1.5px] border-[#171717] bg-[#F5EBDD]`}
        >
          <div>
            <p className="text-[10px] font-extrabold uppercase tracking-wider text-[#171717]/70 mb-1.5">
              Kategori ({filteredStands.length} Stand)
            </p>
            <div className="flex flex-wrap gap-1.5">
              <button
                type="button"
                onClick={() => setSelectedCategory("all")}
                className={`rounded-full border-[1.5px] border-[#171717] px-2.5 py-0.5 text-[10px] font-bold uppercase cursor-pointer ${
                  selectedCategory === "all"
                    ? "bg-[#171717] text-[#F5EBDD]"
                    : "bg-[#FFF9F0]"
                }`}
              >
                All
              </button>
              {categories.map((c) => (
                <button
                  key={c.id}
                  type="button"
                  onClick={() => setSelectedCategory(c.slug)}
                  className={`rounded-full border-[1.5px] border-[#171717] px-2.5 py-0.5 text-[10px] font-bold uppercase cursor-pointer ${
                    selectedCategory === c.slug
                      ? "bg-[#E72B2B] text-[#FFF9F0]"
                      : "bg-[#FFF9F0]"
                  }`}
                >
                  {c.name}
                </button>
              ))}
            </div>
          </div>

          <div className="grid grid-cols-2 gap-2">
            <div>
              <label className="block text-[10px] font-extrabold uppercase tracking-wider text-[#171717]/70 mb-1">
                Status Stand
              </label>
              <select
                value={selectedStatus}
                onChange={(e) => setSelectedStatus(e.target.value)}
                className="w-full rounded-lg border-[1.5px] border-[#171717] bg-[#FFF9F0] px-2.5 py-1.5 text-xs font-bold"
              >
                <option value="ALL">Semua Status</option>
                <option value="OPEN">Open Now</option>
                <option value="NOT_OPEN_YET">Not Open Yet</option>
                <option value="TEMPORARILY_UNAVAILABLE">Temp. Unavailable</option>
                <option value="RELOCATED">Relocated</option>
                <option value="CLOSED">Closed</option>
              </select>
            </div>
            <div>
              <label className="block text-[10px] font-extrabold uppercase tracking-wider text-[#171717]/70 mb-1">
                Zona Sunmor
              </label>
              <select
                value={selectedZone}
                onChange={(e) => setSelectedZone(e.target.value)}
                className="w-full rounded-lg border-[1.5px] border-[#171717] bg-[#FFF9F0] px-2.5 py-1.5 text-xs font-bold"
              >
                <option value="ALL">Semua Zona</option>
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
          <div className="mx-3 my-2 lg:m-4 lg:mb-0 p-2.5 lg:p-3.5 bg-[#FFF9F0] border-[1.5px] border-[#171717] editorial-shadow-sm space-y-1">
            <div className="flex items-center justify-between">
              <span className="inline-flex items-center gap-1.5 rounded-full bg-[#E72B2B] text-[#FFF9F0] border border-[#171717] px-2.5 py-0.5 text-[10px] font-black uppercase tracking-wider">
                <MapPin className="w-3 h-3" /> YOU ARE HERE!
              </span>
              <span className="text-[10px] font-bold uppercase text-[#171717]/60">
                {gpsMode === "live"
                  ? "Live GPS"
                  : gpsMode === "simulated"
                  ? "Simulasi"
                  : "Manual"}
              </span>
            </div>
            <p className="text-xs font-bold text-[#171717]">
              Lokasi kamu: {userLocationMeta.zoneName}
            </p>
            {userLocationMeta.nearestStand && (
              <div className="pt-1 border-t border-[#171717]/15 flex items-center justify-between gap-2 text-xs">
                <button
                  type="button"
                  onClick={() =>
                    handleSelectStand(userLocationMeta.nearestStand!)
                  }
                  className="text-left font-extrabold hover:text-[#E72B2B] cursor-pointer"
                >
                  Stand terdekat: {userLocationMeta.nearestStand.code} –{" "}
                  {userLocationMeta.nearestStand.name}
                </button>
                <span className="shrink-0 font-black text-[#E72B2B]">
                  {userLocationMeta.nearestDistanceMeters} m
                </span>
              </div>
            )}
          </div>
        )}

        {/* Selected Stand Desktop Panel OR Stand List */}
        <div className="hidden lg:block p-4 space-y-3 flex-1">
          {selectedStand ? (
            <div className="bg-[#FFF9F0] border-[1.5px] border-[#171717] editorial-shadow p-4 space-y-3">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <span className="text-[10px] font-black uppercase tracking-wider text-[#E72B2B]">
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
                    className="p-1 rounded-full border-[1.5px] border-[#171717] hover:bg-[#171717] hover:text-[#FFF9F0] cursor-pointer"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>
              </div>

              <div className="aspect-[16/9] w-full overflow-hidden border-[1.5px] border-[#171717]">
                <img
                  src={selectedStand.image}
                  alt={selectedStand.name}
                  className="w-full h-full object-cover"
                />
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2">
                <StandStatusBadge status={selectedStand.computedStatus.status} />
                <span className="text-[11px] font-semibold text-[#171717]/70 flex items-center gap-1">
                  <Clock className="w-3 h-3" />
                  Update {selectedStand.computedStatus.updatedAgo}
                </span>
              </div>

              {selectedStand.statusNote && (
                <p className="text-xs bg-[#F5EBDD] border border-[#171717]/30 p-2.5 font-medium">
                  &ldquo;{selectedStand.statusNote}&rdquo;
                </p>
              )}

              {/* Navigation Metrics */}
              {isNavigating && (
                <div
                  className={`p-3 border-[1.5px] border-[#171717] space-y-2 ${
                    arrivedAtStand ? "bg-[#72966B] text-[#FFF9F0]" : "bg-[#F5EBDD]"
                  }`}
                >
                  {arrivedAtStand ? (
                    <div className="flex items-center gap-2 text-xs font-black uppercase">
                      <CheckCircle2 className="w-4 h-4 shrink-0" />
                      KAMU SUDAH DEKAT / SAMPAI DI STAND TUJUAN!
                    </div>
                  ) : (
                    <>
                      <div className="flex items-center justify-between text-xs font-extrabold uppercase">
                        <span className="flex items-center gap-1.5">
                          <Footprints className="w-4 h-4 text-[#E72B2B]" />
                          Rute Pejalan Kaki
                        </span>
                        <span>
                          {routeLoading
                            ? "Menghitung..."
                            : `${routeDistance ?? selectedStandDistance ?? 0} meter`}
                        </span>
                      </div>
                      <p className="text-xs font-semibold">
                        Estimasi: {formatDuration(routeDuration)}
                        {routeSource === "sunmor-walkway-graph"
                          ? " · Jalur Walkway Sunmor"
                          : ""}
                      </p>
                      {gpsMode === "simulated" && (
                        <button
                          type="button"
                          onClick={stepCloserAlongRoute}
                          className="w-full rounded-full border-[1.5px] border-[#171717] bg-[#FFF9F0] text-[#171717] py-1.5 text-[10px] font-extrabold uppercase tracking-wider hover:bg-[#E99A45] cursor-pointer"
                        >
                          Simulasi Jalan Mendekat →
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
                    className="rounded-full border-[1.5px] border-[#171717] bg-[#C85C50] text-[#FFF9F0] py-2.5 text-[11px] font-extrabold uppercase tracking-wider cursor-pointer"
                  >
                    Hentikan Rute
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={startNavigation}
                    className="rounded-full border-[1.5px] border-[#171717] bg-[#E72B2B] text-[#FFF9F0] py-2.5 text-[11px] font-extrabold uppercase tracking-wider hover:bg-[#171717] transition-colors cursor-pointer"
                  >
                    Mulai Navigasi
                  </button>
                )}
                <Link
                  href={`/stands/${selectedStand.code}`}
                  className="inline-flex items-center justify-center gap-1 rounded-full border-[1.5px] border-[#171717] bg-[#171717] text-[#F5EBDD] py-2.5 text-[11px] font-extrabold uppercase tracking-wider hover:bg-[#E99A45] hover:text-[#171717] transition-colors"
                >
                  Menu &amp; Stok <ArrowRight className="w-3.5 h-3.5" />
                </Link>
              </div>
            </div>
          ) : (
            <div className="space-y-2">
              <p className="text-[11px] font-extrabold uppercase tracking-wider text-[#171717]/70">
                Daftar Stand ({filteredStands.length})
              </p>
              {filteredStands.map((stand) => (
                <button
                  key={stand.code}
                  type="button"
                  onClick={() => handleSelectStand(stand)}
                  className="w-full text-left bg-[#FFF9F0] border-[1.5px] border-[#171717] p-3 flex items-center justify-between gap-3 hover:bg-[#E99A45]/25 transition-colors cursor-pointer"
                >
                  <div className="min-w-0">
                    <div className="flex items-center gap-2 mb-0.5">
                      <span className="text-[10px] font-black uppercase text-[#E72B2B]">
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
                    <p className="text-[10px] font-medium text-[#171717]/65 truncate">
                      {stand.category.name} · {stand.zone.code}
                    </p>
                  </div>
                  <span className="text-xs font-black shrink-0">→</span>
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
          userPosition={userPosition}
          routeCoords={routeCoords}
          pickLocationMode={pickUserMode}
          onSelectStand={handleSelectStand}
          onMapClick={handleMapClick}
          centerOverride={centerOverride}
          zoom={16}
        />

        {/* Floating Map Legend (Top Right) */}
        <div className="hidden sm:flex absolute top-3 right-3 z-10 bg-[#FFF9F0] border-[1.5px] border-[#171717] px-3 py-2 gap-3 text-[10px] font-bold uppercase editorial-shadow-sm">
          <span className="flex items-center gap-1">
            <span className="w-2.5 h-2.5 rounded-full bg-[#72966B] border border-[#171717]" />
            Open
          </span>
          <span className="flex items-center gap-1">
            <span className="w-2.5 h-2.5 rounded-full bg-[#E99A45] border border-[#171717]" />
            Soon / Moved
          </span>
          <span className="flex items-center gap-1">
            <span className="w-2.5 h-2.5 rounded-full bg-[#C85C50] border border-[#171717]" />
            Closed
          </span>
        </div>

        {/* MOBILE BOTTOM SHEET FOR SELECTED STAND */}
        {selectedStand && (
          <div className="lg:hidden fixed bottom-[62px] left-2.5 right-2.5 z-40 bg-[#FFF9F0] border-[1.5px] border-[#171717] editorial-shadow p-3.5 space-y-2.5">
            <div className="flex items-start justify-between gap-2">
              <div className="min-w-0">
                <div className="flex items-center gap-2">
                  <span className="text-[10px] font-black text-[#E72B2B]">
                    {selectedStand.code}
                  </span>
                  <StandStatusBadge
                    status={selectedStand.computedStatus.status}
                    compact
                  />
                  {selectedStandDistance !== null && (
                    <span className="text-[10px] font-extrabold text-[#171717]/75">
                      · {selectedStandDistance} m
                    </span>
                  )}
                </div>
                <h3 className="text-sm font-black uppercase truncate mt-0.5">
                  {selectedStand.name}
                </h3>
                {!sheetMinimized && (
                  <p className="text-[11px] font-medium text-[#171717]/70 truncate">
                    {selectedStand.zone.name}
                  </p>
                )}
              </div>
              <div className="flex items-center gap-1.5 shrink-0">
                <BookmarkButton standCode={selectedStand.code} variant="icon" />
                <button
                  type="button"
                  onClick={() => setSheetMinimized((v) => !v)}
                  aria-label={sheetMinimized ? "Expand panel" : "Minimize panel"}
                  className="p-1.5 rounded-full border-[1.5px] border-[#171717] bg-[#F5EBDD]"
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
                  aria-label="Close stand panel"
                  className="p-1.5 rounded-full border-[1.5px] border-[#171717] bg-[#F5EBDD]"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>

            {!sheetMinimized && (
              <>
                {isNavigating && (
                  <div
                    className={`px-3 py-2 border-[1.5px] border-[#171717] text-xs font-bold flex items-center justify-between gap-2 ${
                      arrivedAtStand
                        ? "bg-[#72966B] text-[#FFF9F0]"
                        : "bg-[#F5EBDD]"
                    }`}
                  >
                    <span>
                      {arrivedAtStand
                        ? "KAMU SUDAH SAMPAI DI STAND!"
                        : `${
                            routeDistance ?? selectedStandDistance ?? 0
                          }m · ${formatDuration(routeDuration)}`}
                    </span>
                    {gpsMode === "simulated" && !arrivedAtStand && (
                      <button
                        type="button"
                        onClick={stepCloserAlongRoute}
                        className="rounded-full bg-[#171717] text-[#F5EBDD] px-2.5 py-0.5 text-[10px] font-extrabold uppercase"
                      >
                        Step →
                      </button>
                    )}
                  </div>
                )}

                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={isNavigating ? stopNavigation : startNavigation}
                    className={`rounded-full border-[1.5px] border-[#171717] py-2.5 text-[11px] font-extrabold uppercase tracking-wider ${
                      isNavigating
                        ? "bg-[#C85C50] text-[#FFF9F0]"
                        : "bg-[#E72B2B] text-[#FFF9F0]"
                    }`}
                  >
                    {isNavigating ? "Stop Route" : "Navigate Here"}
                  </button>
                  <Link
                    href={`/stands/${selectedStand.code}`}
                    className="inline-flex items-center justify-center rounded-full border-[1.5px] border-[#171717] bg-[#171717] text-[#F5EBDD] py-2.5 text-[11px] font-extrabold uppercase tracking-wider"
                  >
                    Detail (
                    {selectedStand.minPrice
                      ? formatIDR(selectedStand.minPrice)
                      : "Menu"}
                    )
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
