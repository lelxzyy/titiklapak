"use client";

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import Image from "next/image";
import {
  Award,
  CheckCircle2,
  Stamp,
  MapPin,
  LocateFixed,
  AlertCircle,
  Navigation,
  Shuffle,
  ExternalLink,
  Compass,
  Route,
} from "lucide-react";
import { useLanguage } from "@/lib/i18n";
import { getLocationMeta } from "@/lib/locations-meta";
import { formatIDR } from "@/lib/stand-status";
import { safeImageSrc } from "@/lib/validators";
import {
  formatMetersLabel,
  MAX_STAMP_RADIUS_METERS,
  validateStampProximity,
} from "@/lib/quest-proximity";
import {
  QUEST_MISSION_SIZE,
  findNearestLocation,
  generateLocationQuestMission,
  getTodayMissionDateKey,
  type QuestLocationOption,
  type QuestStandOption,
} from "@/lib/quest-mission";
import type { GuestStamp } from "./QuestCheckInButton";
import { QuestReelStudio } from "./QuestReelStudio";

const GUEST_STAMPS_KEY = "titik_lapak_guest_stamps";
const MISSION_STORAGE_KEY = "titik_lapak_daily_mission_v2";

interface ServerStamp {
  id: string;
  zoneId: string;
  standCode: string;
  standName: string;
  createdAt: string;
}

interface StoredMission {
  dateKey: string;
  locationSlug: string;
  standCodes: string[];
  claimedStandCodes: string[];
}

interface LiveCoords {
  lat: number;
  lng: number;
  accuracy: number;
}

function readStoredMission(): StoredMission | null {
  try {
    const raw = localStorage.getItem(MISSION_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as StoredMission;
    if (
      parsed &&
      typeof parsed.dateKey === "string" &&
      typeof parsed.locationSlug === "string" &&
      Array.isArray(parsed.standCodes)
    ) {
      return {
        ...parsed,
        claimedStandCodes: Array.isArray(parsed.claimedStandCodes)
          ? parsed.claimedStandCodes
          : [],
      };
    }
  } catch {
    // ignore corrupted storage
  }
  return null;
}

function saveStoredMission(mission: StoredMission) {
  try {
    localStorage.setItem(MISSION_STORAGE_KEY, JSON.stringify(mission));
  } catch {
    // ignore storage quota
  }
}

export function QuestClient({
  locations = [],
  stands = [],
  serverStamps = [],
  userName = null,
}: {
  locations?: QuestLocationOption[];
  stands?: QuestStandOption[];
  serverStamps?: ServerStamp[];
  userName?: string | null;
}) {
  const { lang, categoryName } = useLanguage();
  const isEn = lang === "en";

  const [gpsState, setGpsState] = useState<
    "idle" | "requesting" | "active" | "denied"
  >("idle");
  const [gpsError, setGpsError] = useState<string | null>(null);
  const [liveCoords, setLiveCoords] = useState<LiveCoords | null>(null);
  const [activeLocationSlug, setActiveLocationSlug] = useState<string | null>(
    null
  );
  const [missionCodes, setMissionCodes] = useState<string[]>([]);
  const [claimedCodes, setClaimedCodes] = useState<string[]>([]);
  const [claimingCode, setClaimingCode] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<{
    type: "success" | "error";
    text: string;
  } | null>(null);

  const watchIdRef = useRef<number | null>(null);
  const activeSlugRef = useRef<string | null>(null);

  useEffect(() => {
    activeSlugRef.current = activeLocationSlug;
  }, [activeLocationSlug]);

  const standByCode = useMemo(
    () => new Map(stands.map((s) => [s.code, s])),
    [stands]
  );

  // Gabungkan kode stand yang sudah ter-klaim dari server + localStorage misi hari ini
  const serverClaimedCodes = useMemo(
    () => new Set(serverStamps.map((s) => s.standCode)),
    [serverStamps]
  );

  const initMissionForLocation = useCallback(
    (locSlug: string, forceNew = false) => {
      const todayKey = getTodayMissionDateKey();
      const stored = readStoredMission();

      if (
        !forceNew &&
        stored &&
        stored.dateKey === todayKey &&
        stored.locationSlug === locSlug
      ) {
        const validCodes = stored.standCodes.filter((c) => standByCode.has(c));
        if (validCodes.length > 0) {
          setMissionCodes(validCodes);
          setClaimedCodes(stored.claimedStandCodes);
          return;
        }
      }

      const picked = generateLocationQuestMission(
        stands,
        locSlug,
        QUEST_MISSION_SIZE
      );
      const codes = picked.map((s) => s.code);
      setMissionCodes(codes);
      setClaimedCodes([]);
      saveStoredMission({
        dateKey: todayKey,
        locationSlug: locSlug,
        standCodes: codes,
        claimedStandCodes: [],
      });
    },
    [stands, standByCode]
  );

  const handlePositionUpdate = useCallback(
    (pos: GeolocationPosition) => {
      const coords: LiveCoords = {
        lat: pos.coords.latitude,
        lng: pos.coords.longitude,
        accuracy: Math.round(pos.coords.accuracy),
      };
      setLiveCoords(coords);
      setGpsState("active");
      setGpsError(null);

      // Kunci ke Sunmor terdekat pada deteksi pertama agar daftar misi tidak berubah-ubah saat jalan
      if (!activeSlugRef.current) {
        const nearest = findNearestLocation(coords.lat, coords.lng, locations);
        if (nearest) {
          activeSlugRef.current = nearest.location.slug;
          setActiveLocationSlug(nearest.location.slug);
          initMissionForLocation(nearest.location.slug, false);
        }
      }
    },
    [locations, initMissionForLocation]
  );

  const startGpsTracking = useCallback(() => {
    if (typeof navigator === "undefined" || !navigator.geolocation) {
      setGpsState("denied");
      setGpsError(
        isEn
          ? "This browser does not support location access."
          : "Browser ini belum mendukung akses lokasi."
      );
      return;
    }

    setGpsState("requesting");
    setGpsError(null);

    if (watchIdRef.current !== null) {
      navigator.geolocation.clearWatch(watchIdRef.current);
      watchIdRef.current = null;
    }

    watchIdRef.current = navigator.geolocation.watchPosition(
      handlePositionUpdate,
      (err) => {
        setGpsState("denied");
        if (err.code === err.PERMISSION_DENIED) {
          setGpsError(
            isEn
              ? "Location access was denied. Enable location permission in your browser settings to unlock your Sunmor mission."
              : "Izin lokasi ditolak. Aktifkan izin lokasi di pengaturan browser untuk membuka misi Sunmor terdekat."
          );
        } else {
          setGpsError(
            isEn
              ? "Unable to detect your location right now. Make sure location services are turned on and try again."
              : "Lokasi belum terdeteksi. Pastikan layanan lokasi perangkatmu aktif lalu coba lagi."
          );
        }
      },
      {
        enableHighAccuracy: true,
        timeout: 12_000,
        maximumAge: 0,
      }
    );
  }, [handlePositionUpdate, isEn]);

  // Jika user sebelumnya sudah mengizinkan GPS di browser, langsung aktifkan otomatis saat buka /quest
  useEffect(() => {
    let active = true;
    if (
      typeof navigator !== "undefined" &&
      "permissions" in navigator &&
      typeof navigator.permissions?.query === "function"
    ) {
      navigator.permissions
        .query({ name: "geolocation" })
        .then((perm) => {
          if (active && perm.state === "granted") {
            startGpsTracking();
          }
        })
        .catch(() => {});
    }
    return () => {
      active = false;
      if (
        watchIdRef.current !== null &&
        typeof navigator !== "undefined" &&
        navigator.geolocation
      ) {
        navigator.geolocation.clearWatch(watchIdRef.current);
        watchIdRef.current = null;
      }
    };
  }, [startGpsTracking]);

  const activeLocation = useMemo(
    () => locations.find((l) => l.slug === activeLocationSlug) ?? null,
    [locations, activeLocationSlug]
  );

  const activeMeta = getLocationMeta(activeLocationSlug);

  const missionStands = useMemo(
    () =>
      missionCodes
        .map((c) => standByCode.get(c))
        .filter((s): s is QuestStandOption => Boolean(s)),
    [missionCodes, standByCode]
  );

  const claimedSet = useMemo(() => {
    const s = new Set<string>(claimedCodes);
    for (const sc of serverClaimedCodes) s.add(sc);
    return s;
  }, [claimedCodes, serverClaimedCodes]);

  const completedCount = missionStands.filter((s) =>
    claimedSet.has(s.code)
  ).length;
  const totalMission = missionStands.length || QUEST_MISSION_SIZE;
  const isMaster = completedCount >= totalMission && totalMission > 0;

  const badgeTitle = isMaster
    ? isEn
      ? "SUNMOR CONQUEROR"
      : "PENAKLUK SUNMOR"
    : completedCount >= 2
    ? isEn
      ? "SNACK HUNTER"
      : "PEMBURU JAJANAN"
    : isEn
    ? "ROOKIE EXPLORER"
    : "PENJELAJAH PEMULA";

  const reelStamps = useMemo(
    () =>
      missionStands.map((st) => ({
        zoneCode: st.code,
        zoneName: st.name,
        collected: claimedSet.has(st.code),
        standCode: st.zoneCode,
        standName: categoryName(st.categorySlug, st.categoryName),
      })),
    [missionStands, claimedSet, categoryName]
  );

  // URL Auto-Rute semua stand misi (prioritaskan stand yang belum di-stempel)
  const autoRouteHref = useMemo(() => {
    const remaining = missionStands.filter((s) => !claimedSet.has(s.code));
    const targetStops = remaining.length >= 1 ? remaining : missionStands;
    const params = new URLSearchParams();
    if (activeLocation) params.set("location", activeLocation.slug);
    if (targetStops.length >= 2) {
      params.set("stops", targetStops.map((s) => s.code).join(","));
    } else if (targetStops.length === 1) {
      params.set("stand", targetStops[0].code);
    }
    params.set("quest", "1");
    if (liveCoords) {
      params.set("lat", liveCoords.lat.toFixed(6));
      params.set("lng", liveCoords.lng.toFixed(6));
    }
    return `/map?${params.toString()}`;
  }, [missionStands, claimedSet, activeLocation, liveCoords]);

  function handleRerollMission() {
    if (!activeLocationSlug) return;
    setFeedback(null);
    initMissionForLocation(activeLocationSlug, true);
  }

  async function handleClaimStandStamp(stand: QuestStandOption) {
    if (claimingCode || !liveCoords) return;
    setClaimingCode(stand.code);
    setFeedback(null);

    try {
      // Ambil titik GPS segar tepat saat tombol ditekan
      const freshPos = await new Promise<GeolocationPosition>(
        (resolve, reject) => {
          navigator.geolocation.getCurrentPosition(resolve, reject, {
            enableHighAccuracy: true,
            timeout: 8_000,
            maximumAge: 0,
          });
        }
      );

      const lat = freshPos.coords.latitude;
      const lng = freshPos.coords.longitude;
      const accuracy = Math.round(freshPos.coords.accuracy);
      setLiveCoords({ lat, lng, accuracy });

      const check = validateStampProximity({
        userLat: lat,
        userLng: lng,
        standLat: stand.lat,
        standLng: stand.lng,
        accuracyMeters: accuracy,
      });

      if (!check.ok) {
        setFeedback({
          type: "error",
          text:
            check.code === "LOW_ACCURACY"
              ? isEn
                ? "Location signal is not steady yet. Try again outside right in front of the stall."
                : "Sinyal lokasi belum stabil. Coba lagi di ruang terbuka depan stand."
              : isEn
              ? "Move right in front of the booth to claim this stamp."
              : "Mendekatlah tepat ke depan stand untuk klaim stempel.",
        });
        setClaimingCode(null);
        return;
      }

      const res = await fetch("/api/quest", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          standCode: stand.code,
          lat,
          lng,
          accuracy,
        }),
      });

      if (res.status === 403 || res.status === 400) {
        const errData = await res.json().catch(() => ({}));
        setFeedback({
          type: "error",
          text:
            errData.error ||
            (isEn
              ? "Location verification failed. Stand right in front of the booth."
              : "Verifikasi jarak gagal. Pastikan kamu berada tepat di depan stand."),
        });
        setClaimingCode(null);
        return;
      }

      // Simpan ke misi hari ini & kompatibilitas guest stamps
      setClaimedCodes((prev) => {
        const next = prev.includes(stand.code) ? prev : [...prev, stand.code];
        if (activeLocationSlug) {
          saveStoredMission({
            dateKey: getTodayMissionDateKey(),
            locationSlug: activeLocationSlug,
            standCodes: missionCodes,
            claimedStandCodes: next,
          });
        }
        return next;
      });

      try {
        const raw = localStorage.getItem(GUEST_STAMPS_KEY);
        const list: GuestStamp[] = raw ? JSON.parse(raw) : [];
        if (!list.some((g) => g.standCode === stand.code)) {
          list.push({
            zoneId: stand.zoneId,
            zoneCode: stand.zoneCode,
            zoneName: stand.zoneName,
            standCode: stand.code,
            standName: stand.name,
            verifiedDistanceMeters: check.distanceMeters ?? 0,
            createdAt: new Date().toISOString(),
          });
          localStorage.setItem(GUEST_STAMPS_KEY, JSON.stringify(list));
        }
      } catch {
        // ignore
      }

      setFeedback({
        type: "success",
        text: isEn
          ? `Stamp unlocked for ${stand.name}!`
          : `Stempel ${stand.name} berhasil diklaim!`,
      });
    } catch {
      setFeedback({
        type: "error",
        text: isEn
          ? "Could not detect your location right now. Please try again."
          : "Gagal membaca lokasi saat ini. Coba tekan lagi.",
      });
    } finally {
      setClaimingCode(null);
    }
  }

  // ==================== STATE 1: GPS GATE (BELUM ADA AKSES GPS) ====================
  if (gpsState !== "active" || !activeLocation) {
    return (
      <div className="bg-card border-2 border-ink rounded-3xl shadow-[0_5px_0_#17352b] p-6 sm:p-10 max-w-3xl mx-auto text-center space-y-6">
        <div className="w-16 h-16 rounded-full bg-sun border-2 border-ink mx-auto grid place-items-center shadow-[0_3px_0_#17352b]">
          <Compass
            className={`w-8 h-8 text-ink ${
              gpsState === "requesting" ? "animate-spin" : ""
            }`}
          />
        </div>

        <div className="space-y-2.5 max-w-xl mx-auto">
          <h2 className="font-display text-2xl sm:text-3xl font-black tracking-tight text-ink">
            {isEn
              ? "Enable Location to Start Your Mission"
              : "Aktifkan Lokasi untuk Mulai Misi"}
          </h2>
          <p className="text-sm text-ink-2 leading-relaxed">
            {isEn
              ? "Allow location access so we can find the nearest Sunmor area and deal 4 random booths for your snack mission."
              : "Izinkan akses lokasi agar kami menemukan Sunmor terdekat dan menyiapkan 4 stand misi jajan untukmu."}
          </p>
        </div>

        {/* Alur 3 Langkah Singkat — Responsif HP, iPad, Desktop */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-left">
          <div className="rounded-2xl border border-line bg-paper-2 p-3.5 space-y-1">
            <span className="text-xs font-black text-brick">01</span>
            <p className="text-sm font-extrabold text-ink">
              {isEn ? "Find Nearest Sunmor" : "Deteksi Sunmor Terdekat"}
            </p>
            <p className="text-xs text-ink-2 leading-snug">
              {isEn
                ? "Matches your position to the closest of 6 Jogja areas."
                : "Otomatis memilih lokasi terdekat dari 6 kawasan Sunmor Jogja."}
            </p>
          </div>
          <div className="rounded-2xl border border-line bg-paper-2 p-3.5 space-y-1">
            <span className="text-xs font-black text-brick">02</span>
            <p className="text-sm font-extrabold text-ink">
              {isEn ? "4 Random Booths" : "4 Stand Misi Acak"}
            </p>
            <p className="text-xs text-ink-2 leading-snug">
              {isEn
                ? "See your 4 target booths right away and follow the route."
                : "Daftar 4 stand misi langsung tampil dan siap diikuti rutenya."}
            </p>
          </div>
          <div className="rounded-2xl border border-line bg-paper-2 p-3.5 space-y-1">
            <span className="text-xs font-black text-brick">03</span>
            <p className="text-sm font-extrabold text-ink">
              {isEn ? "Stamp at the Booth" : "Stempel di Lokasi"}
            </p>
            <p className="text-xs text-ink-2 leading-snug">
              {isEn
                ? "The stamp button appears automatically once you arrive at the booth."
                : "Tombol stempel muncul otomatis saat kamu tiba di depan stand."}
            </p>
          </div>
        </div>

        {gpsError && (
          <p
            role="alert"
            className="text-xs sm:text-sm font-semibold text-[#9b2c19] bg-[#f8e2dc] border border-brick/40 rounded-2xl px-4 py-3 flex items-start justify-center gap-2 text-left max-w-xl mx-auto"
          >
            <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-brick" />
            <span>{gpsError}</span>
          </p>
        )}

        <div className="pt-1 flex flex-col sm:flex-row items-center justify-center gap-3">
          <button
            type="button"
            onClick={startGpsTracking}
            disabled={gpsState === "requesting"}
            className="w-full sm:w-auto min-h-[48px] inline-flex items-center justify-center gap-2 rounded-full bg-leaf text-white border-2 border-ink px-7 py-3 text-xs sm:text-sm font-extrabold uppercase tracking-wider shadow-[0_3px_0_#17352b] hover:bg-ink active:translate-y-px transition-all cursor-pointer disabled:opacity-65"
          >
            <LocateFixed
              className={`w-4 h-4 shrink-0 ${
                gpsState === "requesting" ? "animate-pulse" : ""
              }`}
            />
            <span>
              {gpsState === "requesting"
                ? isEn
                  ? "Finding Nearest Sunmor..."
                  : "Mencari Sunmor Terdekat..."
                : gpsState === "denied"
                ? isEn
                  ? "Retry Location Access"
                  : "Coba Aktifkan Lokasi Lagi"
                : isEn
                ? "Enable Location & Start Mission"
                : "Aktifkan Lokasi & Mulai Misi"}
            </span>
          </button>

          <Link
            href="/map"
            className="w-full sm:w-auto min-h-[48px] inline-flex items-center justify-center gap-2 rounded-full bg-paper-2 text-ink border-2 border-ink px-6 py-3 text-xs sm:text-sm font-extrabold uppercase tracking-wider hover:bg-sun transition-colors"
          >
            <MapPin className="w-4 h-4 shrink-0" />
            <span>{isEn ? "Open Zone Map" : "Lihat Peta Kawasan"}</span>
          </Link>
        </div>
      </div>
    );
  }

  // ==================== STATE 2: GPS AKTIF — MISI ACAK DI SUNMOR TERDEKAT ====================
  return (
    <div className="space-y-8">
      {/* Mission Summary Header — Clean & Responsive (HP / iPad / Desktop) */}
      <div className="bg-card border-2 border-ink rounded-3xl shadow-[0_4px_0_#17352b] p-5 sm:p-7 space-y-5">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div className="space-y-2 min-w-0">
            <div className="flex flex-wrap items-center gap-2.5">
              <span
                className={`inline-flex items-center gap-1.5 rounded-full border-2 border-ink px-3.5 py-1 text-[11px] font-black uppercase tracking-wider whitespace-nowrap ${
                  isMaster ? "bg-leaf text-white" : "bg-sun text-ink"
                }`}
              >
                <Award className="w-4 h-4 shrink-0" /> {badgeTitle}
              </span>
              <span className="text-xs font-extrabold uppercase text-ink-2">
                {completedCount} / {totalMission}{" "}
                {isEn ? "Mission Booths" : "Stand Misi"}
              </span>
            </div>

            <h2 className="font-display text-2xl sm:text-3xl font-black tracking-tight text-ink">
              {isMaster
                ? isEn
                  ? `Mission Complete at ${activeMeta.shortName}!`
                  : `Misi Selesai di ${activeMeta.shortName}!`
                : isEn
                ? `Your Snack Mission · ${activeMeta.shortName}`
                : `Misi Jajan · ${activeMeta.shortName}`}
            </h2>

            <p className="text-xs sm:text-sm text-ink-2 leading-relaxed max-w-2xl">
              {isEn
                ? `Visit these ${totalMission} random booths — the stamp button appears on each card once you arrive at the stall.`
                : `Kunjungi ${totalMission} stand pilihan di bawah. Tombol stempel akan muncul otomatis di kartunya saat kamu tiba di depan stand.`}
            </p>
          </div>

          {/* Action Buttons: Acak Ulang & Auto Rute Semua Misi */}
          <div className="flex flex-wrap items-center gap-2.5 shrink-0">
            <button
              type="button"
              onClick={handleRerollMission}
              className="min-h-[42px] inline-flex items-center justify-center gap-1.5 rounded-full border-2 border-ink bg-paper-2 hover:bg-sun text-ink px-4 py-2 text-xs font-extrabold uppercase tracking-wider transition-colors cursor-pointer"
            >
              <Shuffle className="w-3.5 h-3.5 shrink-0" />
              <span>{isEn ? "Shuffle Mission" : "Acak Ulang Misi"}</span>
            </button>
            <Link
              href={autoRouteHref}
              className="min-h-[42px] inline-flex items-center justify-center gap-1.5 rounded-full border-2 border-ink bg-ink hover:bg-leaf text-white px-4 py-2 text-xs font-extrabold uppercase tracking-wider transition-colors"
            >
              <Route className="w-3.5 h-3.5 shrink-0" />
              <span>
                {isEn
                  ? `Auto Route (${totalMission} Booths)`
                  : `Auto Rute (${totalMission} Stand)`}
              </span>
            </Link>
          </div>
        </div>

        {/* Progress Bar */}
        <div className="w-full h-3.5 rounded-full border-2 border-ink bg-paper overflow-hidden">
          <div
            className="h-full bg-leaf transition-all duration-500"
            style={{
              width: `${
                totalMission > 0
                  ? Math.round((completedCount / totalMission) * 100)
                  : 0
              }%`,
            }}
          />
        </div>

        {feedback && (
          <div
            role={feedback.type === "error" ? "alert" : "status"}
            className={`rounded-2xl border px-4 py-2.5 text-xs sm:text-sm font-semibold flex items-center gap-2 ${
              feedback.type === "success"
                ? "border-leaf/40 bg-[#eaf5ef] text-leaf"
                : "border-brick/40 bg-[#f8e2dc] text-[#9b2c19]"
            }`}
          >
            {feedback.type === "success" ? (
              <CheckCircle2 className="w-4 h-4 shrink-0" />
            ) : (
              <AlertCircle className="w-4 h-4 shrink-0 text-brick" />
            )}
            <span>{feedback.text}</span>
          </div>
        )}
      </div>

      {/* 4 Random Mission Stand Cards — 1 col mobile, 2x2 balanced grid on iPad/Tablet & Desktop */}
      <div className="space-y-3">
        <h3 className="font-display text-xl sm:text-2xl font-black text-ink">
          {isEn
            ? `Mission Booths in ${activeMeta.shortName}`
            : `Daftar Stand Misi di ${activeMeta.shortName}`}
        </h3>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4 sm:gap-5">
          {missionStands.map((stand, idx) => {
            const isStamped = claimedSet.has(stand.code);
            const proximity = liveCoords
              ? validateStampProximity({
                  userLat: liveCoords.lat,
                  userLng: liveCoords.lng,
                  standLat: stand.lat,
                  standLng: stand.lng,
                  accuracyMeters: liveCoords.accuracy,
                })
              : null;

            const distMeters = proximity?.distanceMeters ?? null;
            const inStampRadius = Boolean(proximity?.ok && !isStamped);
            const isLowAccuracy =
              proximity?.code === "LOW_ACCURACY" &&
              (distMeters ?? 999) <= MAX_STAMP_RADIUS_METERS;
            const isClaimingThis = claimingCode === stand.code;

            return (
              <article
                key={stand.code}
                className={`min-w-0 rounded-3xl border-2 p-4 sm:p-5 flex flex-col justify-between gap-4 transition-all ${
                  isStamped
                    ? "border-leaf bg-card shadow-[0_3px_0_#17624a]"
                    : inStampRadius
                    ? "border-leaf bg-[#f2fbf6] shadow-[0_4px_0_#17624a]"
                    : "border-ink bg-card shadow-[0_3px_0_#17352b]"
                }`}
              >
                {/* Top Card Info: Thumbnail + Stand Metadata */}
                <div className="flex items-start gap-3.5 sm:gap-4">
                  <div className="relative w-20 h-20 sm:w-24 sm:h-24 rounded-2xl border-2 border-ink overflow-hidden shrink-0 bg-paper-2">
                    <Image
                      src={safeImageSrc(stand.image)}
                      alt={stand.name}
                      fill
                      sizes="96px"
                      className="object-cover"
                    />
                    <span className="absolute top-1.5 left-1.5 rounded-full bg-ink/90 text-white px-2 py-0.5 text-[10px] font-black leading-none">
                      #{idx + 1}
                    </span>
                  </div>

                  <div className="min-w-0 flex-1 space-y-1">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[11px] font-black uppercase tracking-wider text-brick">
                        {stand.code} · {stand.zoneCode}
                      </span>
                      {isStamped && (
                        <span className="inline-flex items-center gap-1 rounded-full bg-leaf text-white px-2.5 py-0.5 text-[10px] font-black uppercase shrink-0">
                          <CheckCircle2 className="w-3 h-3" />
                          {isEn ? "STAMPED" : "TERKLAIM"}
                        </span>
                      )}
                    </div>

                    <h4 className="font-display text-base sm:text-lg font-black text-ink leading-snug line-clamp-2">
                      {stand.name}
                    </h4>

                    <p className="text-xs font-semibold text-ink-2">
                      {categoryName(stand.categorySlug, stand.categoryName)}
                      {stand.minPrice !== null
                        ? ` · ${isEn ? "From" : "Mulai"} ${formatIDR(stand.minPrice)}`
                        : ""}
                    </p>

                    {/* Live Distance Indicator */}
                    {!isStamped && distMeters !== null && (
                      <p
                        className={`text-xs font-bold pt-0.5 ${
                          inStampRadius ? "text-leaf" : "text-ink-2"
                        }`}
                      >
                        {inStampRadius
                          ? isEn
                            ? "You're here — ready to stamp!"
                            : "Kamu sudah di lokasi — siap stempel!"
                          : isLowAccuracy
                          ? isEn
                            ? "Waiting for a steadier location signal..."
                            : "Menunggu sinyal lokasi yang lebih stabil..."
                          : isEn
                          ? `${formatMetersLabel(distMeters)} away`
                          : `${formatMetersLabel(distMeters)} dari posisimu`}
                      </p>
                    )}
                  </div>
                </div>

                {/* Bottom Card Action: Tombol Stempel HANYA muncul saat masuk radius <= 15m */}
                <div className="pt-3 border-t border-dashed border-line flex flex-wrap items-center justify-between gap-2.5">
                  {isStamped ? (
                    <div className="w-full flex items-center justify-between gap-2 text-xs">
                      <span className="font-bold text-leaf flex items-center gap-1.5">
                        <CheckCircle2 className="w-4 h-4 shrink-0" />
                        {isEn ? "Mission stand completed" : "Misi stand ini selesai"}
                      </span>
                      <Link
                        href={`/stands/${encodeURIComponent(stand.code)}`}
                        className="font-extrabold text-ink hover:text-brick inline-flex items-center gap-1 shrink-0"
                      >
                        {isEn ? "Booth Detail" : "Detail Stand"}
                        <ExternalLink className="w-3.5 h-3.5" />
                      </Link>
                    </div>
                  ) : inStampRadius ? (
                    <button
                      type="button"
                      onClick={() => handleClaimStandStamp(stand)}
                      disabled={Boolean(claimingCode)}
                      className="w-full min-h-[44px] inline-flex items-center justify-center gap-2 rounded-full bg-leaf text-white border-2 border-ink px-5 py-2.5 text-xs sm:text-sm font-extrabold uppercase tracking-wider shadow-[0_3px_0_#17352b] hover:bg-ink active:translate-y-px transition-all cursor-pointer disabled:opacity-65"
                    >
                      {isClaimingThis ? (
                        <LocateFixed className="w-4 h-4 animate-pulse shrink-0" />
                      ) : (
                        <Stamp className="w-4 h-4 shrink-0" />
                      )}
                      <span>
                        {isClaimingThis
                          ? isEn
                            ? "Claiming Stamp..."
                            : "Mengklaim Stempel..."
                          : isEn
                          ? "Claim Stamp Now"
                          : "Klaim Stempel Sekarang"}
                      </span>
                    </button>
                  ) : (
                    <div className="w-full flex items-center gap-2">
                      <Link
                        href={`/map?stand=${encodeURIComponent(stand.code)}&quest=1${
                          liveCoords
                            ? `&lat=${liveCoords.lat.toFixed(6)}&lng=${liveCoords.lng.toFixed(6)}`
                            : ""
                        }`}
                        className="flex-1 min-h-[40px] inline-flex items-center justify-center gap-1.5 rounded-full border-2 border-ink bg-ink text-white px-4 py-2 text-xs font-extrabold uppercase tracking-wider hover:bg-leaf transition-colors"
                      >
                        <Navigation className="w-3.5 h-3.5 shrink-0" />
                        <span>{isEn ? "Route to Booth" : "Arahkan ke Stand"}</span>
                      </Link>
                      <Link
                        href={`/stands/${encodeURIComponent(stand.code)}`}
                        className="min-h-[40px] inline-flex items-center justify-center gap-1 rounded-full border-2 border-ink bg-paper-2 text-ink px-4 py-2 text-xs font-extrabold hover:bg-sun transition-colors shrink-0"
                      >
                        <span>{isEn ? "Menu" : "Lihat Menu"}</span>
                      </Link>
                    </div>
                  )}
                </div>
              </article>
            );
          })}
        </div>
      </div>

      {/* Studio Poster Stempel & Video Reel Jajanan (Sinkron dengan Misi & Kawasan Aktif) */}
      <QuestReelStudio
        lang={lang}
        badgeTitle={badgeTitle}
        defaultExplorerName={
          userName ?? (isEn ? "Sunmor Explorer" : "Penjelajah Sunmor")
        }
        defaultLocationLabel={activeMeta.shortName}
        collectedCount={completedCount}
        totalZones={totalMission}
        stamps={reelStamps}
      />
    </div>
  );
}
