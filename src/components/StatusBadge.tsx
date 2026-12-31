"use client";

import React from "react";
import { useLanguage, type DictKey } from "@/lib/i18n";
import type {
  ProductStockStatus,
  StandOperationalStatus,
} from "@/lib/stand-status";

export function StandStatusBadge({
  status,
  compact = false,
}: {
  status: StandOperationalStatus | string;
  compact?: boolean;
}) {
  const { t } = useLanguage();
  const styles: Record<
    string,
    { bg: string; text: string; dot: string; labelKey: DictKey; shortKey: DictKey }
  > = {
    OPEN: {
      bg: "bg-[#dff2e4]",
      text: "text-[#11603f]",
      dot: "bg-[#17624a]",
      labelKey: "statusOpen",
      shortKey: "statusOpenShort",
    },
    CLOSED: {
      bg: "bg-[#f3e3d3]",
      text: "text-[#8a4b12]",
      dot: "bg-[#d97c06]",
      labelKey: "statusClosed",
      shortKey: "statusClosed",
    },
    NOT_OPEN_YET: {
      bg: "bg-[#fff0c2]",
      text: "text-[#7a5600]",
      dot: "bg-[#f2a81d]",
      labelKey: "statusNotYet",
      shortKey: "statusNotYet",
    },
    TEMPORARILY_UNAVAILABLE: {
      bg: "bg-[#f6ddd6]",
      text: "text-[#93331f]",
      dot: "bg-[#c7432b]",
      labelKey: "statusHoliday",
      shortKey: "statusHolidayShort",
    },
    RELOCATED: {
      bg: "bg-[#eadff5]",
      text: "text-[#5b3482]",
      dot: "bg-[#7a4fa3]",
      labelKey: "statusRelocated",
      shortKey: "statusRelocatedShort",
    },
  };

  const s = styles[status] ?? styles.CLOSED;

  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-[11px] font-extrabold whitespace-nowrap shrink-0 ${s.bg} ${s.text}`}
    >
      <span className={`h-1.5 w-1.5 rounded-full ${s.dot}`} />
      {t(compact ? s.shortKey : s.labelKey)}
    </span>
  );
}

export function StockStatusBadge({
  status,
  qty,
}: {
  status: ProductStockStatus | string;
  qty?: number;
}) {
  const { t } = useLanguage();
  const config: Record<string, { bg: string; text: string; labelKey: DictKey }> = {
    AVAILABLE: { bg: "bg-[#dff2e4]", text: "text-[#11603f]", labelKey: "stockAvailable" },
    LIMITED_STOCK: { bg: "bg-[#fff0c2]", text: "text-[#7a5600]", labelKey: "stockLimited" },
    SOLD_OUT: { bg: "bg-[#f6ddd6]", text: "text-[#93331f]", labelKey: "stockSoldOut" },
  };

  const c = config[status] ?? config.AVAILABLE;

  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-[11px] font-extrabold whitespace-nowrap shrink-0 ${c.bg} ${c.text}`}
    >
      {t(c.labelKey)}
      {typeof qty === "number" && status !== "SOLD_OUT" ? ` · ${qty}` : ""}
    </span>
  );
}
