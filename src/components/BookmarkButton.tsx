"use client";

import React, { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { Bookmark } from "lucide-react";
import { useLanguage } from "@/lib/i18n";

// Lightweight shared client cache so StandCards don't each fire /api/bookmarks
let cachedCodes: Set<string> | null = null;
let inflightFetch: Promise<Set<string>> | null = null;
const listeners = new Set<(codes: Set<string>) => void>();

export function clearBookmarkCache() {
  cachedCodes = null;
  inflightFetch = null;
  listeners.forEach((fn) => fn(new Set()));
}

function fetchBookmarkedCodes(): Promise<Set<string>> {
  if (cachedCodes) return Promise.resolve(cachedCodes);
  if (inflightFetch) return inflightFetch;

  inflightFetch = fetch("/api/bookmarks")
    .then((r) => (r.ok ? r.json() : { standCodes: [] }))
    .then((d) => {
      const set = new Set<string>(d.standCodes ?? []);
      cachedCodes = set;
      inflightFetch = null;
      return set;
    })
    .catch(() => {
      inflightFetch = null;
      return new Set<string>();
    });

  return inflightFetch;
}

function broadcastUpdate(standCode: string, bookmarked: boolean) {
  const next = new Set(cachedCodes ?? []);
  if (bookmarked) {
    next.add(standCode);
  } else {
    next.delete(standCode);
  }
  cachedCodes = next;
  listeners.forEach((fn) => fn(next));
}

export function BookmarkButton({
  standCode,
  initialBookmarked,
  variant = "icon",
  className = "",
}: {
  standCode: string;
  initialBookmarked?: boolean;
  variant?: "icon" | "pill";
  className?: string;
}) {
  const router = useRouter();
  const { t } = useLanguage();
  const [saved, setSaved] = useState<boolean>(Boolean(initialBookmarked));
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    let active = true;
    const onUpdate = (codes: Set<string>) => {
      if (active) setSaved(codes.has(standCode));
    };
    listeners.add(onUpdate);

    if (initialBookmarked === undefined) {
      fetchBookmarkedCodes().then((codes) => {
        if (active) setSaved(codes.has(standCode));
      });
    } else {
      if (!cachedCodes) cachedCodes = new Set();
      if (initialBookmarked) cachedCodes.add(standCode);
    }

    return () => {
      active = false;
      listeners.delete(onUpdate);
    };
  }, [standCode, initialBookmarked]);

  async function handleToggle(e: React.MouseEvent) {
    e.preventDefault();
    e.stopPropagation();
    if (busy) return;
    setBusy(true);

    try {
      const res = await fetch("/api/bookmarks", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ standCode }),
      });

      if (res.status === 401) {
        router.push(`/login?next=${encodeURIComponent(window.location.pathname)}`);
        return;
      }

      if (res.ok) {
        const data = await res.json();
        setSaved(Boolean(data.bookmarked));
        broadcastUpdate(standCode, Boolean(data.bookmarked));
      }
    } finally {
      setBusy(false);
    }
  }

  if (variant === "pill") {
    return (
      <button
        type="button"
        onClick={handleToggle}
        disabled={busy}
        aria-label={saved ? t("removeSavedAria") : t("saveStandAria")}
        className={`inline-flex items-center justify-center gap-2 rounded-full border-2 border-[#17352B] px-5 py-3 text-xs font-extrabold uppercase tracking-[0.1em] transition-colors cursor-pointer ${
          saved
            ? "bg-[#C7432B] text-[#FFFDF7]"
            : "bg-[#FFFDF7] text-[#17352B] hover:bg-[#F2A81D]"
        } ${className}`}
      >
        <Bookmark className={`w-4 h-4 ${saved ? "fill-current" : ""}`} />
        {saved ? t("savedBtn") : t("saveBtn")}
      </button>
    );
  }

  return (
    <button
      type="button"
      onClick={handleToggle}
      disabled={busy}
      title={saved ? t("removeSavedAria") : t("saveStandAria")}
      aria-label={saved ? t("removeSavedAria") : t("saveStandAria")}
      className={`h-8 w-8 rounded-full border-[1.5px] border-[#17352B] flex items-center justify-center transition-colors cursor-pointer ${
        saved
          ? "bg-[#C7432B] text-[#FFFDF7]"
          : "bg-[#FFFDF7] text-[#17352B] hover:bg-[#F2A81D]"
      } ${className}`}
    >
      <Bookmark className={`w-3.5 h-3.5 ${saved ? "fill-current" : ""}`} />
    </button>
  );
}
