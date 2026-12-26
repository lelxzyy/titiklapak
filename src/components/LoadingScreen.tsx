"use client";

import React from "react";
import { useLanguage } from "@/lib/i18n";

interface LoadingScreenProps {
  subtitle?: string;
  compact?: boolean;
  className?: string;
}

export function LoadingScreen({
  subtitle,
  compact = false,
  className = "",
}: LoadingScreenProps) {
  const { t } = useLanguage();
  const resolvedSubtitle = subtitle ?? t("loadingDefaultSubtitle");

  if (compact) {
    return (
      <div
        role="status"
        aria-live="polite"
        className={`flex flex-col items-center justify-center gap-2.5 py-6 px-4 text-center ${className}`}
      >
        <div className="flex items-center gap-1.5" aria-hidden="true">
          <span className="h-2.5 w-2.5 rounded-full bg-brick border border-ink animate-bounce [animation-delay:-0.24s]" />
          <span className="h-2.5 w-2.5 rounded-full bg-sun border border-ink animate-bounce [animation-delay:-0.12s]" />
          <span className="h-2.5 w-2.5 rounded-full bg-leaf border border-ink animate-bounce" />
        </div>
        <p className="font-display text-sm font-black tracking-tight text-ink">
          {t("loadingTitle")}
        </p>
        {resolvedSubtitle && (
          <p className="text-[11px] font-semibold text-ink-2">{resolvedSubtitle}</p>
        )}
      </div>
    );
  }

  return (
    <div
      role="status"
      aria-live="polite"
      className={`min-h-[60vh] flex items-center justify-center px-4 py-12 ${className}`}
    >
      <div className="w-full max-w-sm bg-card border-2 border-ink rounded-3xl shadow-[0_4px_0_#17352b] p-7 text-center space-y-3.5">
        <div className="flex items-center justify-center gap-2" aria-hidden="true">
          <span className="h-3.5 w-3.5 rounded-full bg-brick border-2 border-ink animate-bounce [animation-delay:-0.24s]" />
          <span className="h-3.5 w-3.5 rounded-full bg-sun border-2 border-ink animate-bounce [animation-delay:-0.12s]" />
          <span className="h-3.5 w-3.5 rounded-full bg-leaf border-2 border-ink animate-bounce" />
        </div>
        <div className="space-y-1">
          <p className="font-display text-xl font-black tracking-tight text-ink">
            {t("loadingTitle")}
          </p>
          {resolvedSubtitle && (
            <p className="text-xs font-medium text-ink-2">{resolvedSubtitle}</p>
          )}
        </div>
      </div>
    </div>
  );
}
