import React from "react";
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
  const styles: Record<
    string,
    { bg: string; text: string; dot: string; label: string; short: string }
  > = {
    OPEN: {
      bg: "bg-[#72966B]",
      text: "text-[#FFF9F0]",
      dot: "bg-[#FFF9F0]",
      label: "OPEN NOW",
      short: "OPEN",
    },
    CLOSED: {
      bg: "bg-[#C85C50]",
      text: "text-[#FFF9F0]",
      dot: "bg-[#FFF9F0]",
      label: "CLOSED",
      short: "CLOSED",
    },
    NOT_OPEN_YET: {
      bg: "bg-[#E99A45]",
      text: "text-[#171717]",
      dot: "bg-[#171717]",
      label: "NOT OPEN YET",
      short: "SOON",
    },
    TEMPORARILY_UNAVAILABLE: {
      bg: "bg-[#C85C50]",
      text: "text-[#FFF9F0]",
      dot: "bg-[#FFF9F0]",
      label: "TEMP. UNAVAILABLE",
      short: "PAUSED",
    },
    RELOCATED: {
      bg: "bg-[#E99A45]",
      text: "text-[#171717]",
      dot: "bg-[#171717]",
      label: "RELOCATED",
      short: "MOVED",
    },
  };

  const s = styles[status] ?? styles.CLOSED;

  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-full border-[1.5px] border-[#171717] px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-wider ${s.bg} ${s.text}`}
    >
      <span className={`h-1.5 w-1.5 rounded-full ${s.dot}`} />
      {compact ? s.short : s.label}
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
  const config: Record<
    string,
    { bg: string; text: string; label: string }
  > = {
    AVAILABLE: {
      bg: "bg-[#72966B]",
      text: "text-[#FFF9F0]",
      label: "AVAILABLE",
    },
    LIMITED_STOCK: {
      bg: "bg-[#E99A45]",
      text: "text-[#171717]",
      label: "LIMITED STOCK",
    },
    SOLD_OUT: {
      bg: "bg-[#C85C50]",
      text: "text-[#FFF9F0]",
      label: "SOLD OUT",
    },
  };

  const c = config[status] ?? config.AVAILABLE;

  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-full border-[1.5px] border-[#171717] px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-wider ${c.bg} ${c.text}`}
    >
      {c.label}
      {typeof qty === "number" && status !== "SOLD_OUT" ? ` · ${qty}` : ""}
    </span>
  );
}
