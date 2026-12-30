"use client";

import React, { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { Stamp, CheckCircle2, LocateFixed, AlertCircle, LogIn } from "lucide-react";
import { useLanguage } from "@/lib/i18n";
import { claimQuestStamp } from "@/lib/quest-claim";
import {
  formatMetersLabel,
  validateStampProximity,
} from "@/lib/quest-proximity";

export function QuestCheckInButton({
  standCode,
  standLat,
  standLng,
}: {
  standCode: string;
  standLat: number;
  standLng: number;
}) {
  const { t, lang } = useLanguage();
  const isEn = lang === "en";
  const [isGuest, setIsGuest] = useState(false);
  const [checkedIn, setCheckedIn] = useState(false);
  const [busy, setBusy] = useState(false);
  const [gpsStatus, setGpsStatus] = useState<"idle" | "checking" | "ready" | "denied">("idle");
  const [distanceMeters, setDistanceMeters] = useState<number | null>(null);
  const [inRadius, setInRadius] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const watchIdRef = useRef<number | null>(null);

  const startWatch = useCallback(() => {
    if (typeof navigator === "undefined" || !navigator.geolocation) {
      setGpsStatus("denied");
      return;
    }
    setGpsStatus("checking");
    setErrorMsg(null);
    if (watchIdRef.current !== null) {
      navigator.geolocation.clearWatch(watchIdRef.current);
    }
    watchIdRef.current = navigator.geolocation.watchPosition(
      (pos) => {
        const res = validateStampProximity({
          userLat: pos.coords.latitude,
          userLng: pos.coords.longitude,
          standLat,
          standLng,
          accuracyMeters: pos.coords.accuracy,
        });
        setDistanceMeters(res.distanceMeters);
        setInRadius(res.ok);
        setGpsStatus("ready");
      },
      () => {
        setGpsStatus("denied");
      },
      { enableHighAccuracy: true, timeout: 10_000, maximumAge: 0 }
    );
  }, [standLat, standLng]);

  useEffect(() => {
    let active = true;
    fetch("/api/quest")
      .then((r) => (r.ok ? r.json() : null))
      .then(async (data) => {
        if (!active || !data) return;
        if (!data.authenticated) {
          setIsGuest(true);
          return;
        }
        if (data.stamps.some((s: { standCode: string }) => s.standCode === standCode)) {
          setCheckedIn(true);
          return;
        }
        // Jika izin GPS sudah aktif di browser, pantau jarak otomatis
        const perm = await navigator.permissions?.query({ name: "geolocation" });
        if (active && perm?.state === "granted") startWatch();
      })
      .catch(() => {});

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
  }, [standCode, startWatch]);

  async function handleCheckIn() {
    if (busy || checkedIn || !inRadius) return;
    setBusy(true);
    setMessage(null);
    setErrorMsg(null);

    try {
      const pos = await new Promise<GeolocationPosition>((resolve, reject) => {
        navigator.geolocation.getCurrentPosition(resolve, reject, {
          enableHighAccuracy: true,
          timeout: 10_000,
          maximumAge: 0,
        });
      });

      const userLat = pos.coords.latitude;
      const userLng = pos.coords.longitude;
      const accuracy = Math.round(pos.coords.accuracy);

      const proximity = validateStampProximity({
        userLat,
        userLng,
        standLat,
        standLng,
        accuracyMeters: accuracy,
      });

      setDistanceMeters(proximity.distanceMeters);
      setInRadius(proximity.ok);

      if (!proximity.ok) {
        setErrorMsg(
          isEn
            ? "Move right in front of this booth to claim the stamp."
            : "Mendekatlah tepat ke depan stand untuk klaim stempel."
        );
        setBusy(false);
        return;
      }

      const result = await claimQuestStamp({
        standCode,
        lat: userLat,
        lng: userLng,
        accuracy,
        lang,
      });
      if (!result.ok) {
        setErrorMsg(result.error);
        return;
      }

      setCheckedIn(true);
      setMessage(t("stampSavedAccount", { code: standCode }));
    } catch {
      setErrorMsg(
        isEn
          ? "Could not verify your location right now."
          : "Gagal memeriksa lokasi saat ini."
      );
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="space-y-2">
      <div className="flex flex-wrap items-center gap-3">
        {isGuest ? (
          <Link
            href={`/login?next=${encodeURIComponent(`/stands/${standCode}`)}`}
            className="min-h-[40px] inline-flex items-center justify-center gap-2 rounded-full border-2 border-ink bg-paper-2 hover:bg-sun text-ink px-4 py-2 text-xs font-extrabold uppercase tracking-wider transition-colors"
          >
            <LogIn className="w-4 h-4 shrink-0" />
            <span>{t("stampLoginRequired")}</span>
          </Link>
        ) : checkedIn ? (
          <span className="min-h-[40px] inline-flex items-center justify-center gap-2 rounded-full border-2 border-ink bg-leaf text-white px-4 sm:px-5 py-2 text-xs font-extrabold uppercase tracking-wider">
            <CheckCircle2 className="w-4 h-4 shrink-0" />
            <span>{t("stampCollected", { code: standCode })}</span>
          </span>
        ) : inRadius ? (
          <button
            type="button"
            onClick={handleCheckIn}
            disabled={busy}
            className="min-h-[40px] inline-flex items-center justify-center gap-2 rounded-full border-2 border-ink bg-leaf text-white hover:bg-ink px-4 sm:px-5 py-2.5 text-xs font-extrabold uppercase tracking-wider cursor-pointer transition-colors disabled:opacity-65"
          >
            {busy ? (
              <LocateFixed className="w-4 h-4 shrink-0 animate-pulse" />
            ) : (
              <Stamp className="w-4 h-4 shrink-0" />
            )}
            <span>
              {busy
                ? isEn
                  ? "Claiming..."
                  : "Mengklaim..."
                : t("checkInClaim", { code: standCode })}
            </span>
          </button>
        ) : gpsStatus === "ready" && distanceMeters !== null ? (
          <span className="text-xs font-semibold text-ink-2">
            {isEn
              ? `${formatMetersLabel(distanceMeters)} away — stamp unlocks at booth`
              : `${formatMetersLabel(distanceMeters)} dari stand — stempel aktif di lokasi`}
          </span>
        ) : (
          <button
            type="button"
            onClick={startWatch}
            disabled={gpsStatus === "checking"}
            className="min-h-[40px] inline-flex items-center justify-center gap-2 rounded-full border-2 border-ink bg-paper-2 hover:bg-sun text-ink px-4 py-2 text-xs font-extrabold uppercase tracking-wider cursor-pointer transition-colors disabled:opacity-65"
          >
            <LocateFixed
              className={`w-4 h-4 shrink-0 ${
                gpsStatus === "checking" ? "animate-pulse" : ""
              }`}
            />
            <span>
              {gpsStatus === "checking"
                ? isEn
                  ? "Checking Location..."
                  : "Memeriksa Lokasi..."
                : isEn
                ? "Check Location for Stamp"
                : "Cek Lokasi untuk Stempel"}
            </span>
          </button>
        )}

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
        <p
          role="alert"
          className="text-xs font-semibold text-[#9b2c19] bg-[#f8e2dc] border border-brick/40 rounded-xl px-3 py-2 flex items-start gap-2"
        >
          <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-brick" />
          <span>{errorMsg}</span>
        </p>
      )}
    </div>
  );
}
