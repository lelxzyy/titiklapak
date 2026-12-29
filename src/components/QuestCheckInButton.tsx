"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { Stamp, CheckCircle2, LocateFixed, AlertCircle } from "lucide-react";
import { useLanguage } from "@/lib/i18n";
import { haversineMeters } from "@/lib/validators";

const GUEST_STAMPS_KEY = "titik_lapak_guest_stamps";
const MAX_CHECKIN_DISTANCE_METERS = 250;

export interface GuestStamp {
  zoneId: string;
  zoneCode: string;
  zoneName: string;
  standCode: string;
  standName: string;
  createdAt: string;
}

export function QuestCheckInButton({
  standCode,
  standName,
  standLat,
  standLng,
  zoneId,
  zoneCode,
  zoneName,
}: {
  standCode: string;
  standName: string;
  standLat: number;
  standLng: number;
  zoneId: string;
  zoneCode: string;
  zoneName: string;
}) {
  const { t, lang } = useLanguage();
  const [checkedIn, setCheckedIn] = useState(false);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    Promise.resolve().then(() => {
      if (!active) return;
      try {
        const raw = localStorage.getItem(GUEST_STAMPS_KEY);
        if (raw) {
          const list = JSON.parse(raw) as GuestStamp[];
          if (list.some((s) => s.zoneId === zoneId)) {
            setCheckedIn(true);
          }
        }
      } catch {
        // ignore
      }
    });

    fetch("/api/quest")
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => {
        if (
          active &&
          d?.authenticated &&
          Array.isArray(d.stamps) &&
          d.stamps.some((s: { zoneId: string }) => s.zoneId === zoneId)
        ) {
          setCheckedIn(true);
        }
      })
      .catch(() => {});

    return () => {
      active = false;
    };
  }, [zoneId]);

  async function handleCheckIn() {
    if (busy || checkedIn) return;
    setBusy(true);
    setMessage(null);
    setErrorMsg(null);

    if (typeof navigator === "undefined" || !navigator.geolocation) {
      setErrorMsg(
        lang === "en"
          ? "Your browser does not support GPS location verification for check-in."
          : "Browser tidak mendukung verifikasi lokasi GPS untuk check-in stempel."
      );
      setBusy(false);
      return;
    }

    try {
      const pos = await new Promise<GeolocationPosition>((resolve, reject) => {
        navigator.geolocation.getCurrentPosition(resolve, reject, {
          enableHighAccuracy: true,
          timeout: 8000,
          maximumAge: 15_000,
        });
      });

      const userLat = pos.coords.latitude;
      const userLng = pos.coords.longitude;
      const distMeters = Math.round(
        haversineMeters(userLat, userLng, standLat, standLng)
      );

      if (distMeters > MAX_CHECKIN_DISTANCE_METERS) {
        const distLabel =
          distMeters >= 1000
            ? `${(distMeters / 1000).toFixed(1)} km`
            : `${distMeters} m`;
        setErrorMsg(
          lang === "en"
            ? `You are about ${distLabel} away. Get within ${MAX_CHECKIN_DISTANCE_METERS} m of this booth at Sunmor to claim the stamp!`
            : `Kamu berada ±${distLabel} dari booth ini. Dekati area booth (maks. ${MAX_CHECKIN_DISTANCE_METERS} m) di lokasi Sunmor untuk klaim stempel!`
        );
        setBusy(false);
        return;
      }

      const res = await fetch("/api/quest", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          standCode,
          lat: userLat,
          lng: userLng,
        }),
      });

      if (res.status === 403 || res.status === 400) {
        const errData = await res.json().catch(() => ({}));
        setErrorMsg(
          errData.error ||
            (lang === "en"
              ? "Location verification failed. Move closer to the booth."
              : "Verifikasi lokasi gagal. Dekati booth terlebih dahulu.")
        );
        setBusy(false);
        return;
      }

      // Simpan juga di localStorage setelah lolos verifikasi jarak GPS
      const raw = localStorage.getItem(GUEST_STAMPS_KEY);
      const list: GuestStamp[] = raw ? JSON.parse(raw) : [];
      if (!list.some((s) => s.zoneId === zoneId)) {
        list.push({
          zoneId,
          zoneCode,
          zoneName,
          standCode,
          standName,
          createdAt: new Date().toISOString(),
        });
        localStorage.setItem(GUEST_STAMPS_KEY, JSON.stringify(list));
      }

      setCheckedIn(true);
      if (res.ok) {
        setMessage(t("stampSavedAccount", { code: zoneCode }));
      } else {
        setMessage(t("stampClaimedGuest", { code: zoneCode }));
      }
    } catch {
      setErrorMsg(
        lang === "en"
          ? "Please allow GPS location access so we can verify you are at this Sunmor booth."
          : "Aktifkan & izinkan akses GPS agar kami bisa memverifikasi kamu benar-benar berada di booth Sunmor."
      );
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="space-y-2">
      <div className="flex flex-wrap items-center gap-3">
        <button
          type="button"
          onClick={handleCheckIn}
          disabled={busy}
          className={`min-h-[40px] inline-flex items-center justify-center gap-2 rounded-full border-2 border-ink px-4 sm:px-5 py-2.5 text-xs font-extrabold uppercase tracking-wider cursor-pointer transition-colors disabled:opacity-65 ${
            checkedIn
              ? "bg-leaf text-white"
              : "bg-sun text-ink hover:bg-brick hover:text-white"
          }`}
        >
          {busy ? (
            <LocateFixed className="w-4 h-4 shrink-0 animate-pulse" />
          ) : checkedIn ? (
            <CheckCircle2 className="w-4 h-4 shrink-0" />
          ) : (
            <Stamp className="w-4 h-4 shrink-0" />
          )}
          <span>
            {busy
              ? lang === "en"
                ? "Verifying GPS..."
                : "Memverifikasi GPS..."
              : checkedIn
              ? t("stampCollected", { code: zoneCode })
              : t("checkInClaim", { code: zoneCode })}
          </span>
        </button>

        <Link
          href="/quest"
          className="inline-flex items-center min-h-[36px] text-xs font-extrabold uppercase tracking-wider text-brick hover:underline whitespace-nowrap"
        >
          {t("viewPasarQuest")}
        </Link>
      </div>
      {message && (
        <p className="text-xs font-semibold text-leaf flex items-center gap-1.5">
          <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
          <span>{message}</span>
        </p>
      )}
      {errorMsg && (
        <p role="alert" className="text-xs font-semibold text-[#9b2c19] bg-[#f8e2dc] border border-brick/40 rounded-xl px-3 py-2 flex items-start gap-2">
          <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-brick" />
          <span>{errorMsg}</span>
        </p>
      )}
    </div>
  );
}
