"use client";

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import dynamic from "next/dynamic";
import Link from "next/link";
import Image from "next/image";
import { useRouter } from "next/navigation";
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
  ExternalLink,
  Stamp,
  Award,
} from "lucide-react";
import type { MapLocation, MapStand, MapZone } from "./SunmorMap";
import {
  detectZone,
  distanceMeters,
  type LatLng,
} from "@/lib/sunmor-graph";
import { getLocationMeta } from "@/lib/locations-meta";
import { claimQuestStamp } from "@/lib/quest-claim";
import { smartSearchStands } from "@/lib/smart-search";
import { isDataImageUrl, safeImageSrc } from "@/lib/validators";
import {
  validateStampProximity,
} from "@/lib/quest-proximity";
import { StandStatusBadge } from "./StatusBadge";
import { BookmarkButton } from "./BookmarkButton";
import { useLanguage, localizeRelativeTime } from "@/lib/i18n";
import { LoadingScreen } from "./LoadingScreen";

const SunmorMap = dynamic(() => import("./SunmorMap"), {
  ssr: false,
  loading: () => (
    <div className="w-full h-full flex items-center justify-center bg-[#FBF3DF]">
      <LoadingScreen compact />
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
  questMode = false,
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
  questMode?: boolean;
}) {
  const { t, lang, categoryName } = useLanguage();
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
    (selectedZone !== "ALL" ? 1 : 0);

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

  const allLocationBoundaries = useMemo<LatLng[][]>(() => {
    if (selectedLocation !== "all") return [];
    const polys: LatLng[][] = [];
    for (const loc of uniqueLocations) {
      if (!loc.boundaryJson) continue;
      try {
        const parsed = JSON.parse(loc.boundaryJson) as LatLng[];
        if (parsed.length >= 3) polys.push(parsed);
      } catch {
        continue;
      }
    }
    return polys;
  }, [selectedLocation, uniqueLocations]);

  const activeLocationMeta = useMemo(
    () => getLocationMeta(activeLocationObj),
    [activeLocationObj]
  );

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
  const [zoomOverride, setZoomOverride] = useState<number | null>(
    initialStand
      ? 17
      : activeLocationObj
      ? activeLocationObj.defaultZoom
      : 12
  );

  // User GPS / manual position state
  const [userPosition, setUserPosition] = useState<LatLng | null>(
    initialUserPosition
  );
  const [gpsAccuracy, setGpsAccuracy] = useState<number | null>(null);
  const [gpsMode, setGpsMode] = useState<"off" | "live" | "simulated" | "manual">(
    initialUserPosition ? "live" : "off"
  );
  const [pickUserMode, setPickUserMode] = useState(false);
  const [gpsError, setGpsError] = useState<string | null>(null);
  const watchIdRef = useRef<number | null>(null);
  const hasCenteredLiveGpsRef = useRef(false);

  // Pasar Quest in-map stamp sync state (agar tidak perlu bolak-balik ke /quest saat jalan)
  const router = useRouter();
  const [questClaimedCodes, setQuestClaimedCodes] = useState<string[]>([]);
  const [questClaimBusy, setQuestClaimBusy] = useState(false);
  const [questToast, setQuestToast] = useState<string | null>(null);
  const autoStartedSingleRef = useRef(false);

  // Multi-stop "Titik Rute Jajan" state (2-4 stops dalam 1 kawasan yang sama)
  const initialStops = useMemo(() => {
    const out: MapStand[] = [];
    let firstSlug: string | null = null;
    for (const c of initialStopCodes) {
      const found = stands.find((s) => s.code.toUpperCase() === c.toUpperCase());
      if (!found || out.some((x) => x.code === found.code)) continue;
      const slug = found.location?.slug ?? null;
      if (!firstSlug) {
        firstSlug = slug;
      } else if (slug && slug !== firstSlug) {
        continue;
      }
      out.push(found);
    }
    return out.slice(0, 4);
  }, [initialStopCodes, stands]);

  const [crawlStops, setCrawlStops] = useState<MapStand[]>(initialStops);
  const [crawlActive, setCrawlActive] = useState(false);
  const [crawlNotice, setCrawlNotice] = useState<string | null>(null);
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

  // Kawasan yang dikunci oleh rute aktif (mencegah rute multi-stop nyasar lintas kawasan Sunmor)
  const crawlLocationSlug = useMemo(() => {
    return crawlStops[0]?.location?.slug ?? null;
  }, [crawlStops]);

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

  // Filter stands (selalu sesuai kawasan aktif & terkunci ke kawasan rute saat mode multi-stop aktif)
  const effectiveLocationFilter =
    selectedLocation !== "all"
      ? selectedLocation
      : crawlLocationSlug ?? "all";

  const facetStands = useMemo(() => {
    return stands.filter((s) => {
      const standLocSlug = s.location?.slug ?? "";
      if (effectiveLocationFilter !== "all" && standLocSlug !== effectiveLocationFilter) {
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
      return true;
    });
  }, [
    stands,
    selectedCategory,
    selectedStatus,
    selectedZone,
    effectiveLocationFilter,
  ]);

  const mapSearchResult = useMemo(
    () => smartSearchStands(facetStands, searchQuery),
    [facetStands, searchQuery]
  );

  const filteredStands = mapSearchResult.items;

  // Nearest stand & current zone based on userPosition (hanya di kawasan aktif agar tidak menunjuk booth di kota lain)
  const userLocationMeta = useMemo(() => {
    if (!userPosition) return null;
    const zone = detectZone(userPosition, visibleZones.length > 0 ? visibleZones : zones);
    const pool = filteredStands.length > 0 ? filteredStands : stands;
    let nearest: MapStand | null = null;
    let nearestDist = Infinity;
    for (const s of pool) {
      const d = distanceMeters(userPosition, [s.lat, s.lng]);
      if (d < nearestDist) {
        nearestDist = d;
        nearest = s;
      }
    }
    return {
      zoneName: zone ? zone.name : t("outsideZone"),
      nearestStand: nearest,
      nearestDistanceMeters: Math.round(nearestDist),
    };
  }, [userPosition, visibleZones, zones, filteredStands, stands, t]);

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
      setGpsError(t("gpsUnsupported"));
      return;
    }
    stopLiveWatch();
    hasCenteredLiveGpsRef.current = false;
    setGpsMode("live");
    watchIdRef.current = navigator.geolocation.watchPosition(
      (pos) => {
        const next: LatLng = [pos.coords.latitude, pos.coords.longitude];
        setUserPosition(next);
        setGpsAccuracy(Math.round(pos.coords.accuracy));
        if (!hasCenteredLiveGpsRef.current) {
          hasCenteredLiveGpsRef.current = true;
          setCenterOverride(next);
        }
      },
      () => {
        setGpsError(
          t("gpsDeniedSim", {
            place:
              lang === "en"
                ? activeLocationMeta.simLabelEn
                : activeLocationMeta.simLabelId,
          })
        );
        const simStart: LatLng = activeLocationMeta.simStart;
        setGpsMode("simulated");
        setUserPosition(simStart);
        setCenterOverride(simStart);
        setZoomOverride(17);
      },
      { enableHighAccuracy: true, maximumAge: 3000, timeout: 6000 }
    );
  };

  const activateSimulatedGps = () => {
    stopLiveWatch();
    setGpsError(null);
    setPickUserMode(false);
    const simPos: LatLng = activeLocationMeta.simStart;
    setGpsMode("simulated");
    setUserPosition(simPos);
    setCenterOverride(simPos);
    setZoomOverride(17);
  };

  const handleSelectLocation = (slug: string) => {
    setSelectedLocation(slug);
    setSelectedZone("ALL");
    setSelectedStand(null);
    setGpsError(null);
    setCrawlNotice(null);
    stopNavigation();

    // Jika pindah ke kawasan berbeda dari rute yang sedang dipilih, bersihkan rute lama agar tidak nyasar lintas kawasan
    if (slug !== "all" && crawlLocationSlug && crawlLocationSlug !== slug) {
      setCrawlStops([]);
    }

    if (slug === "all") {
      setCenterOverride([-7.785, 110.382]);
      setZoomOverride(12);
      return;
    }
    const loc = locations.find((l) => l.slug === slug);
    if (loc) {
      setCenterOverride([loc.centerLat, loc.centerLng]);
      setZoomOverride(loc.defaultZoom || 16);
      if (gpsMode === "simulated") {
        setUserPosition(getLocationMeta(loc).simStart);
      }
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
      // Auto-place simulated user at the active location's corridor start
      const targetLocSlug = selectedStand.location?.slug ?? activeLocationObj?.slug;
      const targetLocObj =
        uniqueLocations.find((l) => l.slug === targetLocSlug) ??
        selectedStand.location ??
        activeLocationObj;
      origin = getLocationMeta(targetLocSlug, targetLocObj).simStart;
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
    setCrawlNotice(null);

    const standLocSlug = stand.location?.slug ?? null;

    // Hapus bila sudah ada di rute
    if (crawlStops.some((s) => s.code === stand.code)) {
      setCrawlStops((prev) => prev.filter((s) => s.code !== stand.code));
      return;
    }

    // Cegah mencampur booth dari 2 kawasan Sunmor berbeda dalam 1 rute jalan kaki
    if (crawlLocationSlug && standLocSlug && standLocSlug !== crawlLocationSlug) {
      const lockedLocObj = uniqueLocations.find(
        (l) => l.slug === crawlLocationSlug
      );
      const lockedName = getLocationMeta(crawlLocationSlug, lockedLocObj).shortName;
      setCrawlNotice(
        lang === "en"
          ? `Multi-stop route is locked to ${lockedName}. Reset the route first to switch areas.`
          : `Rute jalan kaki hanya bisa untuk booth dalam 1 kawasan (${lockedName}). Klik Reset dulu bila ingin pindah kawasan.`
      );
      return;
    }

    // Jika sedang di mode "Semua Kawasan", otomatis fokuskan peta & daftar booth ke kawasan booth pertama ini
    if (selectedLocation === "all" && standLocSlug) {
      setSelectedLocation(standLocSlug);
      setSelectedZone("ALL");
      const loc = locations.find((l) => l.slug === standLocSlug);
      if (loc) {
        setCenterOverride([loc.centerLat, loc.centerLng]);
        setZoomOverride(loc.defaultZoom || 16);
      }
    }

    setCrawlStops((prev) => {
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
        const targetLocSlug =
          targetStops[0]?.location?.slug ?? activeLocationObj?.slug;
        const targetLocObj =
          uniqueLocations.find((l) => l.slug === targetLocSlug) ??
          targetStops[0]?.location ??
          activeLocationObj;
        origin = getLocationMeta(targetLocSlug, targetLocObj).simStart;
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
          setCrawlNotice(null);
          setRouteCoords(data.coordinates ?? []);
          setRouteDistance(data.distanceMeters ?? null);
          setRouteDuration(data.durationSeconds ?? null);
          setCrawlLegs(data.legs ?? []);
          setRouteSource("multi-stop-optimizer");
        } else {
          const errData = await res.json().catch(() => ({}));
          setCrawlActive(false);
          setCrawlNotice(
            errData.error ||
              (lang === "en"
                ? "Could not calculate multi-stop route for these booths."
                : "Gagal menghitung rute multi-titik untuk booth terpilih.")
          );
        }
      } finally {
        setRouteLoading(false);
      }
    },
    [crawlStops, userPosition, activeLocationObj, uniqueLocations, lang]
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

  // Mode Pasar Quest di peta: sinkronkan status stempel, aktifkan GPS live & auto-navigasi 1 stand bila ada
  useEffect(() => {
    if (!questMode) return;
    let active = true;

    fetch("/api/quest")
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => {
        if (!active || !data) return;
        setQuestClaimedCodes(
          data.stamps.map((s: { standCode: string }) => s.standCode)
        );
      })
      .catch(() => {});

    // Pantau GPS real-time secara diam-diam saat di mode Quest agar tombol stempel otomatis muncul di <= 15m
    if (typeof navigator !== "undefined" && navigator.geolocation) {
      stopLiveWatch();
      hasCenteredLiveGpsRef.current = true; // pertahankan fokus kamera pada rute misi
      watchIdRef.current = navigator.geolocation.watchPosition(
        (pos) => {
          if (!active) return;
          setGpsMode("live");
          setUserPosition([pos.coords.latitude, pos.coords.longitude]);
          setGpsAccuracy(Math.round(pos.coords.accuracy));
        },
        () => {
          // biarkan posisi awal yang sudah dikirim dari /quest tetap dipakai
        },
        { enableHighAccuracy: true, maximumAge: 0, timeout: 10_000 }
      );
    }

    if (
      !autoStartedSingleRef.current &&
      initialStops.length < 2 &&
      initialStand &&
      initialUserPosition
    ) {
      autoStartedSingleRef.current = true;
      Promise.resolve().then(() => {
        if (!active) return;
        setIsNavigating(true);
        fetchRoute(initialUserPosition, initialStand);
      });
    }

    return () => {
      active = false;
    };
  }, [questMode, initialStops.length, initialStand, initialUserPosition, fetchRoute]);

  // Deteksi stand misi yang sudah masuk radius <= 15m (hanya dari GPS asli, bukan mode simulasi/manual)
  const questMissionPool: MapStand[] = !questMode
    ? []
    : crawlStops.length > 0
    ? crawlStops
    : selectedStand
    ? [selectedStand]
    : [];

  let nearbyQuestStampTarget: { stand: MapStand; distanceMeters: number } | null =
    null;
  if (questMode && gpsMode === "live" && userPosition) {
    for (const st of questMissionPool) {
      if (questClaimedCodes.includes(st.code)) continue;
      const check = validateStampProximity({
        userLat: userPosition[0],
        userLng: userPosition[1],
        standLat: st.lat,
        standLng: st.lng,
        accuracyMeters: gpsAccuracy,
      });
      if (check.ok) {
        nearbyQuestStampTarget = {
          stand: st,
          distanceMeters: check.distanceMeters ?? 0,
        };
        break;
      }
    }
  }

  const handleInMapQuestClaim = async (stand: MapStand) => {
    if (questClaimBusy || !navigator.geolocation) return;
    setQuestClaimBusy(true);
    setQuestToast(null);
    try {
      const pos = await new Promise<GeolocationPosition>((resolve, reject) => {
        navigator.geolocation.getCurrentPosition(resolve, reject, {
          enableHighAccuracy: true,
          timeout: 8_000,
          maximumAge: 0,
        });
      });
      const lat = pos.coords.latitude;
      const lng = pos.coords.longitude;
      const accuracy = Math.round(pos.coords.accuracy);
      setUserPosition([lat, lng]);
      setGpsAccuracy(accuracy);

      const check = validateStampProximity({
        userLat: lat,
        userLng: lng,
        standLat: stand.lat,
        standLng: stand.lng,
        accuracyMeters: accuracy,
      });
      if (!check.ok) {
        setQuestToast(
          lang === "en"
            ? `Move right in front of ${stand.name} to claim the stamp.`
            : `Mendekatlah tepat ke depan ${stand.name} untuk klaim stempel.`
        );
        return;
      }

      const result = await claimQuestStamp({
        standCode: stand.code,
        lat,
        lng,
        accuracy,
        lang,
      });
      if (!result.ok) {
        setQuestToast(result.error);
        return;
      }

      setQuestClaimedCodes((prev) =>
        prev.includes(stand.code) ? prev : [...prev, stand.code]
      );
      router.refresh();

      setQuestToast(
        lang === "en"
          ? `Stamp unlocked for ${stand.name}!`
          : `Stempel ${stand.name} berhasil diklaim!`
      );
    } catch {
      setQuestToast(
        lang === "en"
          ? "Could not read your location right now."
          : "Gagal membaca lokasi saat ini."
      );
    } finally {
      setQuestClaimBusy(false);
    }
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
    setShowFiltersMobile(false);
    setCenterOverride([stand.lat, stand.lng]);
    setZoomOverride(17);
    setIsNavigating(false);
    setRouteCoords([]);
  }, []);

  const resetMapFilters = () => {
    setSearchQuery("");
    setSelectedCategory("all");
    setSelectedStatus("ALL");
    setSelectedZone("ALL");
    setCrawlNotice(null);
  };

  const formatDuration = (sec: number | null) => {
    if (!sec) return t("oneMinute");
    const mins = Math.max(1, Math.round(sec / 60));
    return t("minutesWalk", { n: mins });
  };

  return (
    <div className="relative -mx-4 sm:-mx-6 lg:mx-0 flex flex-col h-[calc(100dvh-4.15rem)] md:h-[calc(100dvh-6.75rem)] lg:h-auto lg:min-h-[calc(100vh-7.5rem)] lg:grid lg:grid-cols-12 bg-[#FBF3DF] overflow-hidden lg:overflow-visible">
      {/* LEFT SIDEBAR (Desktop) / TOP CONTROLS (Mobile & Tablet) */}
      <aside className="absolute inset-x-0 top-0 z-30 pointer-events-none lg:pointer-events-auto lg:static lg:col-span-4 xl:col-span-4 lg:border-r-[1.5px] border-[#17352B] bg-transparent lg:bg-[#FBF3DF] flex flex-col max-h-[82dvh] overflow-y-auto lg:max-h-[calc(100vh-7.5rem)]">
        {/* Top Search & Kawasan Toolbar */}
        <div className="pointer-events-auto m-2.5 lg:m-0 p-2.5 lg:p-3.5 space-y-2 lg:space-y-2.5 rounded-2xl lg:rounded-none border-[1.5px] lg:border-0 lg:border-b-[1.5px] border-[#17352B] bg-[#FFFDF7] shadow-[0_12px_32px_rgba(23,53,43,0.22)] lg:shadow-none">
          <div className="hidden lg:block">
            <span className="block text-[10px] font-extrabold uppercase tracking-[0.14em] text-[#C7432B]">
              {t("mapEyebrow")}
            </span>
            <h1 className="text-lg font-black uppercase tracking-tight text-[#17352B] leading-none">
              {t("mapTitle")}
            </h1>
          </div>

          {/* Location Switcher — selalu tampil cepat di HP, Tablet, & Laptop */}
          {uniqueLocations.length > 0 && (
            <div className="space-y-1.5">
              <select
                id="map-location-select"
                name="location"
                value={selectedLocation}
                onChange={(e) => handleSelectLocation(e.target.value)}
                aria-label={t("allLocations")}
                className="w-full min-w-0 rounded-full border-[1.5px] border-[#17352B] bg-[#FBF3DF] pl-3.5 py-2 text-[11px] font-extrabold uppercase tracking-wider text-[#17352B] cursor-pointer focus:outline-none focus:ring-2 focus:ring-[#C7432B]"
              >
                <option value="all">{t("allLocations")} ({uniqueLocations.length})</option>
                {uniqueLocations.map((loc) => (
                  <option key={loc.id} value={loc.slug}>
                    {getLocationMeta(loc).shortName}
                  </option>
                ))}
              </select>
              {activeLocationObj && (
                <div className={`${showFiltersMobile ? "flex" : "hidden lg:flex"} flex-wrap items-center justify-between gap-1.5 px-1 text-[11px] text-[#17352B]/80`}>
                  <span className="inline-flex items-center gap-1 font-bold">
                    <Clock className="w-3 h-3 text-[#C7432B] shrink-0" />
                    {lang === "en"
                      ? activeLocationMeta.scheduleEn
                      : activeLocationMeta.scheduleId}
                  </span>
                  <div className="flex items-center gap-2">
                    <a
                      href={activeLocationMeta.mapsUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-0.5 font-extrabold text-[#17624A] hover:underline"
                    >
                      Maps <ExternalLink className="w-2.5 h-2.5" />
                    </a>
                    {activeLocationMeta.igUrl && (
                      <a
                        href={activeLocationMeta.igUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-0.5 font-extrabold text-[#C7432B] hover:underline"
                      >
                        Info/IG <ExternalLink className="w-2.5 h-2.5" />
                      </a>
                    )}
                  </div>
                  {(lang === "en" ? activeLocationMeta.noteEn : activeLocationMeta.noteId) && (
                    <span className="w-full text-[10px] font-semibold text-[#8a4b12]">
                      {t("notePrefix")}{" "}
                      {lang === "en"
                        ? activeLocationMeta.noteEn
                        : activeLocationMeta.noteId}
                    </span>
                  )}
                </div>
              )}
            </div>
          )}

          {/* Search Stand Input + Compact Mobile GPS & Filter buttons */}
          <div className="flex items-center gap-1.5 sm:gap-2">
            <div className="relative flex-1 min-w-0">
              <Search className="w-4 h-4 text-[#17352B]/60 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                id="map-search-input"
                name="mapSearch"
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder={t("mapSearchPlaceholder")}
                aria-label={t("mapSearchPlaceholder")}
                className="w-full pl-9 pr-3 py-2 rounded-full border-[1.5px] border-[#17352B] bg-[#FBF3DF] text-xs font-medium focus:outline-none focus:ring-2 focus:ring-[#C7432B]"
              />
            </div>
            <button
              type="button"
              onClick={activateLiveGps}
              aria-label={t("useMyGps")}
              title={t("useMyGps")}
              className={`lg:hidden shrink-0 w-9 h-9 grid place-items-center rounded-full border-[1.5px] border-[#17352B] cursor-pointer transition-colors ${
                gpsMode === "live"
                  ? "bg-[#17624A] text-[#FFFDF7]"
                  : "bg-[#FBF3DF] text-[#17352B] hover:bg-[#F2A81D]"
              }`}
            >
              <LocateFixed className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={() => setShowFiltersMobile((v) => !v)}
              aria-expanded={showFiltersMobile}
              aria-label={showFiltersMobile ? t("closeMapControls") : t("openMapControls")}
              className={`lg:hidden shrink-0 inline-flex items-center gap-1 rounded-full border-[1.5px] border-[#17352B] px-3 py-2 text-[11px] font-extrabold uppercase cursor-pointer transition-colors ${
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

          {searchQuery.trim() && mapSearchResult.suggestedQuery && filteredStands.length > 0 && (
            <div className="flex items-center justify-between gap-2 rounded-xl bg-[#eaf5ef] border border-[#17624A]/30 px-2.5 py-1.5 text-[11px] font-semibold text-[#17352B]">
              <span className="truncate">
                {lang === "en"
                  ? `Closest match: "${mapSearchResult.suggestedQuery}"`
                  : `Hasil terdekat: "${mapSearchResult.suggestedQuery}"`}
              </span>
              {mapSearchResult.suggestedQuery.toLowerCase() !==
                searchQuery.trim().toLowerCase() && (
                <button
                  type="button"
                  onClick={() => setSearchQuery(mapSearchResult.suggestedQuery!)}
                  className="shrink-0 text-[10px] font-extrabold text-[#17624A] hover:underline cursor-pointer"
                >
                  {lang === "en" ? "Use" : "Pakai"}
                </button>
              )}
            </div>
          )}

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

          {/* GPS Controls: rapi 3 kolom tanpa terpotong (...) di HP, Tablet, & Laptop */}
          <div className={`${showFiltersMobile ? "grid" : "hidden"} lg:grid grid-cols-3 gap-1.5`}>
            <button
              type="button"
              onClick={activateLiveGps}
              title={t("useGps")}
              aria-label={t("useGps")}
              className={`inline-flex items-center justify-center gap-1.5 rounded-full border-[1.5px] border-[#17352B] px-2.5 py-2 text-[11px] font-extrabold uppercase tracking-wide whitespace-nowrap cursor-pointer transition-colors ${
                gpsMode === "live"
                  ? "bg-[#17624A] text-[#FFFDF7]"
                  : "bg-[#17352B] text-[#FBF3DF] hover:bg-[#C7432B]"
              }`}
            >
              <LocateFixed className="w-3.5 h-3.5 shrink-0" />
              <span>GPS</span>
            </button>

            <button
              type="button"
              onClick={activateSimulatedGps}
              title={t("simulateSunmor")}
              aria-label={t("simulateSunmor")}
              className={`inline-flex items-center justify-center gap-1.5 rounded-full border-[1.5px] border-[#17352B] px-2.5 py-2 text-[11px] font-bold uppercase tracking-wide whitespace-nowrap cursor-pointer transition-colors ${
                gpsMode === "simulated"
                  ? "bg-[#F2A81D] text-[#17352B]"
                  : "bg-[#FBF3DF] text-[#17352B] hover:bg-[#F2A81D]"
              }`}
            >
              <Navigation className="w-3.5 h-3.5 shrink-0" />
              <span>{t("simulateSunmor")}</span>
            </button>

            <button
              type="button"
              onClick={() => setPickUserMode((v) => !v)}
              title={t("pickManual")}
              aria-label={t("pickManual")}
              className={`inline-flex items-center justify-center gap-1.5 rounded-full border-[1.5px] border-[#17352B] px-2.5 py-2 text-[11px] font-bold uppercase tracking-wide whitespace-nowrap cursor-pointer transition-colors ${
                pickUserMode
                  ? "bg-[#C7432B] text-[#FFFDF7]"
                  : "bg-[#FFFDF7] text-[#17352B] hover:bg-[#FBF3DF]"
              }`}
            >
              <MousePointerClick className="w-3.5 h-3.5 shrink-0" />
              <span>{pickUserMode ? t("clickMap") : t("manual")}</span>
            </button>
          </div>

          {gpsError && (
            <p className="text-[11px] font-semibold text-[#C7432B]">
              {gpsError}
            </p>
          )}
        </div>

        {/* Chip posisi ringkas (HP & Tablet) di bawah kartu pencarian — tidak pernah menabrak */}
        {userLocationMeta && !selectedStand && !showFiltersMobile && (
          <button
            type="button"
            onClick={() =>
              userLocationMeta.nearestStand &&
              handleSelectStand(userLocationMeta.nearestStand)
            }
            className="lg:hidden pointer-events-auto mx-2.5 mb-2 text-left rounded-full border-[1.5px] border-[#17352B] bg-[#FFFDF7]/95 px-3.5 py-2 shadow-[0_8px_24px_rgba(23,53,43,0.2)] cursor-pointer"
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

        {/* Filter Chips */}
        <div
          className={`${
            showFiltersMobile ? "block" : "hidden lg:block"
          } pointer-events-auto mx-2.5 lg:mx-0 p-3.5 space-y-2.5 rounded-2xl lg:rounded-none border-[1.5px] lg:border-0 lg:border-b-[1.5px] border-[#17352B] bg-[#FBF3DF] shadow-[0_12px_32px_rgba(23,53,43,0.22)] lg:shadow-none`}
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
            <div className="flex flex-wrap gap-1.5">
              <button
                type="button"
                onClick={() => setSelectedCategory("all")}
                className={`rounded-full border-[1.5px] border-[#17352B] px-2.5 py-1 text-[10px] font-bold uppercase cursor-pointer ${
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
                  className={`rounded-full border-[1.5px] border-[#17352B] px-2.5 py-1 text-[10px] font-bold uppercase cursor-pointer ${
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

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
            <div className="min-w-0">
              <label htmlFor="map-status-select" className="block text-[10px] font-extrabold uppercase tracking-wider text-[#17352B]/70 mb-1">
                {t("boothStatus")}
              </label>
              <select
                id="map-status-select"
                name="status"
                value={selectedStatus}
                onChange={(e) => setSelectedStatus(e.target.value)}
                className="w-full min-w-0 rounded-full border-[1.5px] border-[#17352B] bg-[#FFFDF7] pl-3 py-1.5 text-xs font-bold cursor-pointer"
              >
                <option value="ALL">{t("allStatuses")}</option>
                <option value="OPEN">{t("statusOpen")}</option>
                <option value="NOT_OPEN_YET">{t("statusNotYet")}</option>
                <option value="TEMPORARILY_UNAVAILABLE">{t("statusHoliday")}</option>
                <option value="RELOCATED">{t("statusRelocated")}</option>
                <option value="CLOSED">{t("statusClosed")}</option>
              </select>
            </div>
            <div className="min-w-0">
              <label htmlFor="map-zone-select" className="block text-[10px] font-extrabold uppercase tracking-wider text-[#17352B]/70 mb-1">
                {t("sunmorZone")}
              </label>
              <select
                id="map-zone-select"
                name="zone"
                value={selectedZone}
                onChange={(e) => setSelectedZone(e.target.value)}
                className="w-full min-w-0 rounded-full border-[1.5px] border-[#17352B] bg-[#FFFDF7] pl-3 py-1.5 text-xs font-bold cursor-pointer"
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
          <div className="hidden lg:block lg:m-3.5 lg:mb-0 lg:p-3.5 rounded-2xl bg-[#FFFDF7] border-[1.5px] border-[#17352B] editorial-shadow-sm space-y-1">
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
        {(crawlStops.length > 0 || crawlActive || crawlNotice) && (
          <div className="pointer-events-auto mx-2.5 lg:m-3.5 lg:mb-0 p-3 bg-[#FFFDF7] border-[1.5px] border-[#17352B] rounded-2xl editorial-shadow-sm space-y-2.5">
            <div className="flex items-center justify-between gap-2">
              <div className="flex flex-wrap items-center gap-1.5 min-w-0">
                <span className="inline-flex items-center gap-1.5 rounded-full bg-[#F2A81D] border border-[#17352B] px-2.5 py-0.5 text-[10px] font-black uppercase tracking-wider">
                  <Route className="w-3 h-3" /> {t("crawlTitle", { n: crawlStops.length })}
                </span>
                {crawlLocationSlug && (
                  <span className="inline-flex items-center gap-1 rounded-full bg-[#dff2e4] text-[#11603f] px-2 py-0.5 text-[10px] font-bold truncate">
                    <MapPin className="w-2.5 h-2.5 shrink-0" />
                    {
                      getLocationMeta(
                        crawlLocationSlug,
                        uniqueLocations.find((l) => l.slug === crawlLocationSlug)
                      ).shortName
                    }
                  </span>
                )}
              </div>
              <button
                type="button"
                onClick={() => {
                  setCrawlStops([]);
                  setCrawlNotice(null);
                  stopNavigation();
                }}
                className="text-[10px] font-extrabold uppercase text-[#C7432B] hover:underline cursor-pointer shrink-0"
              >
                Reset
              </button>
            </div>

            {crawlNotice && (
              <p role="alert" className="rounded-xl bg-[#f8e2dc] text-[#8d2c19] border border-[#C7432B]/40 px-2.5 py-2 text-[11px] font-semibold leading-snug">
                {crawlNotice}
              </p>
            )}

            {crawlActive && crawlLegs.length > 0 ? (
              <div className="space-y-1.5">
                <div className="flex items-center justify-between text-xs font-black text-[#C7432B]">
                  <span>Total: {t("meters", { n: routeDistance ?? 0 })}</span>
                  <span>{formatDuration(routeDuration)}</span>
                </div>
                <div className="space-y-1">
                  {crawlLegs.map((leg) => (
                    <div
                      key={leg.code}
                      className="flex items-center justify-between text-[11px] rounded-xl bg-[#FBF3DF] border border-[#17352B]/25 px-2.5 py-1.5"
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
                    ? t("crawlSorting")
                    : crawlActive
                    ? t("crawlReorder")
                    : t("crawlStart")}
                </button>
              ) : (
                <p className="text-[11px] font-semibold text-[#17352B]/70">
                  {t("crawlMinHint")}
                </p>
              )}
            </div>
          </div>
        )}

        {/* Selected Stand Desktop Panel OR Stand List */}
        <div className="hidden lg:block p-3.5 space-y-3 flex-1">
          {selectedStand ? (
            <div className="rounded-2xl bg-[#FFFDF7] border-[1.5px] border-[#17352B] editorial-shadow p-4 space-y-3">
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
                    aria-label={t("closeBoothPanel")}
                    className="p-1 rounded-full border-[1.5px] border-[#17352B] hover:bg-[#17352B] hover:text-[#FFFDF7] cursor-pointer"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>
              </div>

              <div className="relative aspect-[16/9] w-full rounded-xl overflow-hidden border-[1.5px] border-[#17352B]">
                <Image
                  src={safeImageSrc(selectedStand.image)}
                  alt={selectedStand.name}
                  fill
                  unoptimized={isDataImageUrl(safeImageSrc(selectedStand.image))}
                  sizes="(max-width: 1024px) 100vw, 380px"
                  className="object-cover"
                />
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex flex-wrap items-center gap-1.5">
                  <StandStatusBadge status={selectedStand.computedStatus.status} />
                  {selectedStand.isSample && (
                    <span className="inline-flex items-center rounded-full bg-[#FBF3DF] text-[#17352B] border border-[#17352B]/30 px-2 py-0.5 text-[10px] font-bold">
                      {t("sampleBoothBadge")}
                    </span>
                  )}
                </div>
                <span className="text-[11px] font-semibold text-[#17352B]/70 flex items-center gap-1">
                  <Clock className="w-3 h-3" />
                  {t("updated", {
                    ago: localizeRelativeTime(selectedStand.computedStatus.updatedAgo, lang),
                  })}
                </span>
              </div>

              {selectedStand.statusNote && (
                <p className="text-xs rounded-xl bg-[#FBF3DF] border border-[#17352B]/25 p-2.5 font-medium">
                  &ldquo;{selectedStand.statusNote}&rdquo;
                </p>
              )}

              {/* Navigation Metrics */}
              {isNavigating && (
                <div
                  className={`p-3 rounded-xl border-[1.5px] border-[#17352B] space-y-2 ${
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
                    className="inline-flex items-center justify-center rounded-full border-[1.5px] border-[#17352B] bg-[#C7432B] text-[#FFFDF7] px-3 py-2.5 text-[11px] font-extrabold uppercase tracking-wider whitespace-nowrap cursor-pointer"
                  >
                    {t("stopRoute")}
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={startNavigation}
                    className="inline-flex items-center justify-center rounded-full border-[1.5px] border-[#17352B] bg-[#C7432B] text-[#FFFDF7] px-3 py-2.5 text-[11px] font-extrabold uppercase tracking-wider whitespace-nowrap hover:bg-[#17352B] transition-colors cursor-pointer"
                  >
                    {t("startNavigation")}
                  </button>
                )}
                <Link
                  href={`/stands/${selectedStand.code}`}
                  className="inline-flex items-center justify-center gap-1 rounded-full border-[1.5px] border-[#17352B] bg-[#17352B] text-[#FBF3DF] px-3 py-2.5 text-[11px] font-extrabold uppercase tracking-wider whitespace-nowrap hover:bg-[#F2A81D] hover:text-[#17352B] transition-colors"
                >
                  {t("menuStock")} <ArrowRight className="w-3.5 h-3.5 shrink-0" />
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
                    <Check className="w-3.5 h-3.5" /> {t("crawlInRoute")}
                  </>
                ) : (
                  <>
                    <Plus className="w-3.5 h-3.5" /> {t("crawlAddRoute")}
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
                <div
                  key={stand.code}
                  role="button"
                  tabIndex={0}
                  onClick={() => handleSelectStand(stand)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter" || e.key === " ") {
                      e.preventDefault();
                      handleSelectStand(stand);
                    }
                  }}
                  className="w-full text-left rounded-2xl bg-[#FFFDF7] border-[1.5px] border-[#17352B] p-3 flex items-center justify-between gap-3 hover:bg-[#F2A81D]/25 transition-colors cursor-pointer"
                >
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-1.5 mb-0.5">
                      <span className="text-[10px] font-black uppercase text-[#C7432B]">
                        {stand.code}
                      </span>
                      <StandStatusBadge
                        status={stand.computedStatus.status}
                        compact
                      />
                      {stand.isSample && (
                        <span className="inline-flex items-center rounded-full bg-[#FBF3DF] text-[#17352B]/80 border border-[#17352B]/25 px-1.5 py-0.5 text-[9px] font-bold">
                          {t("sampleBoothBadge")}
                        </span>
                      )}
                    </div>
                    <p className="text-xs font-extrabold uppercase truncate">
                      {stand.name}
                    </p>
                    <p className="text-[10px] font-medium text-[#17352B]/65 truncate">
                      {selectedLocation === "all" && stand.location
                        ? `${getLocationMeta(stand.location).shortName} · `
                        : ""}
                      {categoryName(stand.category.slug, stand.category.name)} · {stand.zone.code}
                    </p>
                  </div>
                  <div className="flex items-center gap-1.5 shrink-0">
                    {(() => {
                      const inCrawl = crawlStops.some((s) => s.code === stand.code);
                      const differentArea = Boolean(
                        crawlLocationSlug &&
                          stand.location?.slug &&
                          stand.location.slug !== crawlLocationSlug
                      );
                      return (
                        <button
                          type="button"
                          disabled={differentArea}
                          onClick={(e) => {
                            e.stopPropagation();
                            toggleCrawlStop(stand);
                          }}
                          title={
                            differentArea
                              ? lang === "en"
                                ? "Different Sunmor area from active route"
                                : "Kawasan berbeda dari rute aktif"
                              : t("crawlAddRoute")
                          }
                          className={`px-2 py-1 rounded-full border border-[#17352B] text-[10px] font-extrabold uppercase transition-colors ${
                            differentArea
                              ? "bg-[#FBF3DF] opacity-40 cursor-not-allowed"
                              : inCrawl
                              ? "bg-[#17624A] text-[#FFFDF7] cursor-pointer"
                              : "bg-[#FBF3DF] hover:bg-[#F2A81D] cursor-pointer"
                          }`}
                        >
                          {inCrawl ? t("crawlShortAdded") : t("crawlShortAdd")}
                        </button>
                      );
                    })()}
                    <span className="text-xs font-black">→</span>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </aside>

      {/* RIGHT MAP CANVAS */}
      <div
        className={`sunmor-fullscreen-map flex-1 min-h-0 lg:col-span-8 xl:col-span-8 relative lg:h-[calc(100vh-7.5rem)] ${
          selectedStand ? "map-sheet-open" : ""
        }`}
      >
        <SunmorMap
          boundaryPolygon={activeBoundaryPolygon}
          extraBoundaries={allLocationBoundaries}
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
          zoomOverride={zoomOverride}
          fitBoundsTrigger={selectedStand ? null : selectedLocation}
          zoom={activeLocationObj?.defaultZoom ?? 16}
          youAreHereLabel={t("youAreHere")}
          clusterBoothUnit={lang === "en" ? "booths" : "booth"}
          mapAriaLabel={
            lang === "en"
              ? "Interactive Jogja Sunmor map"
              : "Peta interaktif Sunmor Jogja"
          }
        />

        {/* Floating Map Legend (Top Right) — warna mengikuti colorHex di stand-status.ts */}
        <div className="hidden lg:flex absolute top-3 right-3 z-10 rounded-full bg-[#FFFDF7] border-[1.5px] border-[#17352B] px-3.5 py-2 gap-3 text-[10px] font-bold uppercase editorial-shadow-sm">
          <span className="flex items-center gap-1">
            <span className="w-2.5 h-2.5 rounded-full bg-[#17624A] border border-[#17352B]" />
            {t("legendOpen")}
          </span>
          <span className="flex items-center gap-1">
            <span className="w-2.5 h-2.5 rounded-full bg-[#F2A81D] border border-[#17352B]" />
            {t("legendNotOpenYet")}
          </span>
          <span className="flex items-center gap-1">
            <span className="w-2.5 h-2.5 rounded-full bg-[#D97C06] border border-[#17352B]" />
            {t("legendClosed")}
          </span>
          <span className="flex items-center gap-1">
            <span className="w-2.5 h-2.5 rounded-full bg-[#C7432B] border border-[#17352B]" />
            {t("legendOnBreak")}
          </span>
          <span className="flex items-center gap-1">
            <span className="w-2.5 h-2.5 rounded-full bg-[#7A4FA3] border border-[#17352B]" />
            {t("legendMoved")}
          </span>
        </div>

        {/* Floating Pasar Quest HUD & Auto-Stamp Card on Map (tanpa perlu bolak-balik ke /quest) */}
        {questMode && (
          <div
            className={`absolute left-2.5 right-2.5 sm:left-3 sm:right-auto lg:bottom-4 z-40 sm:max-w-sm space-y-2 pointer-events-auto ${
              selectedStand
                ? "bottom-[15.5rem] md:bottom-[12.5rem]"
                : "bottom-[6.2rem] md:bottom-4"
            }`}
          >
            {nearbyQuestStampTarget && (
              <div className="rounded-2xl border-2 border-[#17352B] bg-[#eaf5ef] shadow-[0_8px_24px_rgba(23,53,43,0.28)] p-3.5 space-y-2.5">
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <p className="text-[10px] font-black uppercase tracking-wider text-[#17624A]">
                      {lang === "en" ? "ARRIVED AT BOOTH" : "TIBA DI STAND"}
                    </p>
                    <p className="text-sm font-black text-[#17352B] truncate">
                      {nearbyQuestStampTarget.stand.code} · {nearbyQuestStampTarget.stand.name}
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => handleInMapQuestClaim(nearbyQuestStampTarget.stand)}
                  disabled={questClaimBusy}
                  className="w-full min-h-[42px] inline-flex items-center justify-center gap-2 rounded-full bg-[#17624A] text-[#FFFDF7] border-2 border-[#17352B] px-4 py-2 text-xs font-extrabold uppercase tracking-wider hover:bg-[#17352B] cursor-pointer disabled:opacity-65"
                >
                  <Stamp className="w-4 h-4 shrink-0" />
                  <span>
                    {questClaimBusy
                      ? lang === "en"
                        ? "Claiming..."
                        : "Mengklaim..."
                      : lang === "en"
                      ? "Claim Stamp Now"
                      : "Klaim Stempel Sekarang"}
                  </span>
                </button>
              </div>
            )}

            {questToast && (
              <div className="rounded-xl border-[1.5px] border-[#17352B] bg-[#17352B] text-[#FFFDF7] px-3.5 py-2 text-xs font-bold flex items-center justify-between gap-2 shadow-lg">
                <span>{questToast}</span>
                <button
                  type="button"
                  onClick={() => setQuestToast(null)}
                  aria-label={lang === "en" ? "Close notification" : "Tutup notifikasi"}
                  className="p-0.5 hover:text-[#F2A81D] cursor-pointer"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>
            )}

            <div className="rounded-full border-[1.5px] border-[#17352B] bg-[#FFFDF7] shadow-[0_6px_18px_rgba(23,53,43,0.22)] px-3.5 py-2 flex items-center justify-between gap-3 text-xs">
              <span className="inline-flex items-center gap-1.5 font-extrabold text-[#17352B] truncate">
                <Award className="w-4 h-4 text-[#C7432B] shrink-0" />
                <span className="truncate">
                  {lang === "en" ? "Quest Route" : "Rute Misi"} ·{" "}
                  {questMissionPool.filter((s) => questClaimedCodes.includes(s.code)).length}/
                  {questMissionPool.length}
                </span>
              </span>
              <Link
                href="/quest"
                className="font-extrabold text-[#C7432B] hover:underline shrink-0 whitespace-nowrap"
              >
                {lang === "en" ? "← Pasar Quest" : "← Pasar Quest"}
              </Link>
            </div>
          </div>
        )}

        {/* MOBILE & TABLET BOTTOM SHEET FOR SELECTED STAND */}
        {selectedStand && (
          <div className="lg:hidden fixed bottom-[6rem] md:bottom-4 left-2.5 right-2.5 md:left-1/2 md:right-auto md:-translate-x-1/2 md:w-full md:max-w-lg z-40 rounded-2xl bg-[#FFFDF7] border-[1.5px] border-[#17352B] shadow-[0_16px_40px_rgba(23,53,43,0.3)] p-3 space-y-2">
            <div className="flex items-start justify-between gap-2">
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-1.5">
                  <span className="text-[10px] font-black text-[#C7432B]">
                    {selectedStand.code}
                  </span>
                  <StandStatusBadge
                    status={selectedStand.computedStatus.status}
                    compact
                  />
                  {selectedStand.isSample && (
                    <span className="inline-flex items-center rounded-full bg-[#FBF3DF] text-[#17352B] border border-[#17352B]/30 px-2 py-0.5 text-[9.5px] font-bold">
                      {t("sampleBoothBadge")}
                    </span>
                  )}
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
                  aria-label={sheetMinimized ? t("expandPanel") : t("collapsePanel")}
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
                  aria-label={t("closeBoothPanel")}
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
                    className={`px-3 py-2 rounded-xl border-[1.5px] border-[#17352B] text-xs font-bold flex items-center justify-between gap-2 ${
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
                    className="inline-flex items-center justify-center rounded-full border-[1.5px] border-[#17352B] bg-[#C7432B] text-[#FFFDF7] px-2 py-2.5 text-[10px] font-extrabold uppercase tracking-wider whitespace-nowrap"
                  >
                    {isNavigating ? t("stop") : t("navigateHere")}
                  </button>
                  <button
                    type="button"
                    onClick={() => toggleCrawlStop(selectedStand)}
                    className={`inline-flex items-center justify-center rounded-full border-[1.5px] border-[#17352B] px-2 py-2.5 text-[10px] font-extrabold uppercase tracking-wider whitespace-nowrap ${
                      crawlStops.some((s) => s.code === selectedStand.code)
                        ? "bg-[#17624A] text-[#FFFDF7]"
                        : "bg-[#F2A81D] text-[#17352B]"
                    }`}
                  >
                    {crawlStops.some((s) => s.code === selectedStand.code)
                      ? t("crawlShortAdded")
                      : t("crawlMobileAdd")}
                  </button>
                  <Link
                    href={`/stands/${selectedStand.code}`}
                    className="inline-flex items-center justify-center rounded-full border-[1.5px] border-[#17352B] bg-[#17352B] text-[#FBF3DF] px-2 py-2.5 text-[10px] font-extrabold uppercase tracking-wider whitespace-nowrap"
                  >
                    {t("detailShort")}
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
