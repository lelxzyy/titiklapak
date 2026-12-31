"use client";

import React from "react";
import { useLanguage } from "@/lib/i18n";

interface LoadingScreenProps {
  subtitle?: string;
  compact?: boolean;
  variant?: "default" | "catalog" | "map" | "quest" | "dashboard";
  className?: string;
}

export function LoadingScreen({
  subtitle,
  compact = false,
  variant = "default",
  className = "",
}: LoadingScreenProps) {
  const { t } = useLanguage();
  const resolvedSubtitle = subtitle ?? t("loadingDefaultSubtitle");

  if (compact) {
    return (
      <div
        role="status"
        aria-live="polite"
        className={`w-full py-6 px-4 space-y-3 animate-pulse ${className}`}
      >
        <div className="h-4 w-32 rounded-full bg-line/70 mx-auto" />
        <div className="h-24 w-full max-w-md mx-auto rounded-2xl bg-line/45" />
        {resolvedSubtitle && (
          <p className="text-[11px] font-semibold text-ink-2 text-center">
            {resolvedSubtitle}
          </p>
        )}
      </div>
    );
  }

  if (variant === "catalog") {
    return (
      <div
        role="status"
        aria-live="polite"
        className={`max-w-7xl mx-auto px-4 sm:px-6 py-10 space-y-6 animate-pulse ${className}`}
      >
        <div className="space-y-2.5">
          <div className="h-3 w-36 rounded-full bg-line/70" />
          <div className="h-10 w-80 max-w-full rounded-2xl bg-line/65" />
          <div className="h-4 w-2/3 max-w-xl rounded-full bg-line/50" />
        </div>
        <div className="h-16 rounded-3xl border-2 border-line bg-card/80" />
        <div className="grid grid-cols-2 lg:grid-cols-3 gap-4 sm:gap-5">
          {[0, 1, 2, 3, 4, 5].map((n) => (
            <div
              key={n}
              className="h-72 rounded-2xl border-2 border-line bg-card/75 overflow-hidden flex flex-col"
            >
              <div className="h-14 bg-line/60" />
              <div className="h-32 bg-line/35" />
              <div className="p-3.5 space-y-2 flex-1">
                <div className="h-3.5 w-20 rounded-full bg-line/60" />
                <div className="h-5 w-3/4 rounded-lg bg-line/70" />
                <div className="h-3 w-1/2 rounded-full bg-line/50" />
              </div>
            </div>
          ))}
        </div>
      </div>
    );
  }

  if (variant === "map") {
    return (
      <div
        role="status"
        aria-live="polite"
        className={`h-[calc(100dvh-4rem)] grid grid-cols-1 lg:grid-cols-12 animate-pulse ${className}`}
      >
        <div className="hidden lg:block lg:col-span-4 border-r-2 border-line bg-card/80 p-5 space-y-4">
          <div className="h-6 w-40 rounded-lg bg-line/70" />
          <div className="h-10 rounded-full bg-line/60" />
          <div className="h-24 rounded-2xl bg-line/45" />
          <div className="h-28 rounded-2xl bg-line/45" />
        </div>
        <div className="lg:col-span-8 wayfinding-grid flex items-center justify-center p-6">
          <p className="rounded-full border border-line bg-card px-4 py-2 text-xs font-bold text-ink-2">
            {resolvedSubtitle}
          </p>
        </div>
      </div>
    );
  }

  if (variant === "quest") {
    return (
      <div
        role="status"
        aria-live="polite"
        className={`max-w-5xl mx-auto px-4 sm:px-6 py-10 space-y-6 animate-pulse ${className}`}
      >
        <div className="h-32 rounded-3xl border-2 border-line bg-card/80" />
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          {[0, 1, 2, 3].map((n) => (
            <div key={n} className="h-36 rounded-2xl border-2 border-line bg-card/75" />
          ))}
        </div>
      </div>
    );
  }

  return (
    <div
      role="status"
      aria-live="polite"
      className={`max-w-6xl mx-auto px-4 sm:px-6 py-10 space-y-5 animate-pulse ${className}`}
    >
      <div className="space-y-2">
        <div className="h-3 w-32 rounded-full bg-line/70" />
        <div className="h-9 w-64 max-w-full rounded-xl bg-line/65" />
      </div>
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
        {[0, 1, 2, 3].map((n) => (
          <div key={n} className="h-24 rounded-2xl border-2 border-line bg-card/80" />
        ))}
      </div>
      <div className="h-56 rounded-3xl border-2 border-line bg-card/75" />
      {resolvedSubtitle && (
        <p className="text-xs font-semibold text-ink-2">{resolvedSubtitle}</p>
      )}
    </div>
  );
}
