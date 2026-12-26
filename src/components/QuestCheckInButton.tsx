"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { Stamp, CheckCircle2 } from "lucide-react";
import { useLanguage } from "@/lib/i18n";

const GUEST_STAMPS_KEY = "titik_lapak_guest_stamps";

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
  zoneId,
  zoneCode,
  zoneName,
}: {
  standCode: string;
  standName: string;
  zoneId: string;
  zoneCode: string;
  zoneName: string;
}) {
  const { t } = useLanguage();
  const [checkedIn, setCheckedIn] = useState(false);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<string | null>(null);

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
    if (busy) return;
    setBusy(true);
    setMessage(null);

    try {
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

      const res = await fetch("/api/quest", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ standCode }),
      });

      setCheckedIn(true);
      if (res.ok) {
        setMessage(t("stampSavedAccount", { code: zoneCode }));
      } else {
        setMessage(t("stampClaimedGuest", { code: zoneCode }));
      }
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
          className={`inline-flex items-center justify-center gap-2 rounded-full border-2 border-ink px-4 sm:px-5 py-2.5 text-xs font-extrabold uppercase tracking-wider cursor-pointer transition-colors ${
            checkedIn
              ? "bg-leaf text-white"
              : "bg-sun text-ink hover:bg-brick hover:text-white"
          }`}
        >
          {checkedIn ? (
            <CheckCircle2 className="w-4 h-4 shrink-0" />
          ) : (
            <Stamp className="w-4 h-4 shrink-0" />
          )}
          <span>
            {checkedIn
              ? t("stampCollected", { code: zoneCode })
              : t("checkInClaim", { code: zoneCode })}
          </span>
        </button>

        <Link
          href="/quest"
          className="text-xs font-extrabold uppercase tracking-wider text-brick hover:underline whitespace-nowrap"
        >
          {t("viewPasarQuest")}
        </Link>
      </div>
      {message && <p className="text-[11px] font-bold text-leaf">{message}</p>}
    </div>
  );
}
