export type StandOperationalStatus =
  | "OPEN"
  | "CLOSED"
  | "NOT_OPEN_YET"
  | "TEMPORARILY_UNAVAILABLE"
  | "RELOCATED";

export type ProductStockStatus = "AVAILABLE" | "LIMITED_STOCK" | "SOLD_OUT";

export interface StandStatusInput {
  manualStatus: string;
  openDays: string;
  openTime: string;
  closeTime: string;
  statusNote?: string | null;
  statusUpdatedAt: Date | string;
}

export interface ComputedStandStatus {
  status: StandOperationalStatus;
  label: string;
  shortLabel: string;
  colorHex: string;
  bgClass: string;
  textClass: string;
  isOpenNow: boolean;
  scheduleSummary: string;
  updatedAgo: string;
  statusUpdatedIso: string;
}

const VALID_STATUSES: StandOperationalStatus[] = [
  "OPEN",
  "CLOSED",
  "NOT_OPEN_YET",
  "TEMPORARILY_UNAVAILABLE",
  "RELOCATED",
];

function parseMinutes(hhmm: string): number {
  const [h, m] = hhmm.split(":").map((n) => parseInt(n, 10));
  if (Number.isNaN(h) || Number.isNaN(m)) return 0;
  return h * 60 + m;
}

export function formatRelativeTime(dateInput: Date | string): string {
  const date = typeof dateInput === "string" ? new Date(dateInput) : dateInput;
  const diffMs = Date.now() - date.getTime();
  const diffMins = Math.max(0, Math.floor(diffMs / 60000));
  if (diffMins < 1) return "Just now";
  if (diffMins < 60) return `${diffMins}m ago`;
  const diffHours = Math.floor(diffMins / 60);
  if (diffHours < 24) return `${diffHours}h ago`;
  const diffDays = Math.floor(diffHours / 24);
  return `${diffDays}d ago`;
}

export function computeStandStatus(stand: StandStatusInput): ComputedStandStatus {
  const manual = VALID_STATUSES.includes(
    stand.manualStatus as StandOperationalStatus
  )
    ? (stand.manualStatus as StandOperationalStatus)
    : "CLOSED";

  // Manual non-OPEN overrides ALWAYS take precedence over schedule:
  // never treat a stand as open based solely on schedule if the merchant marked it closed/etc.
  const effective: StandOperationalStatus = manual;

  // When manualStatus is OPEN, we respect the merchant's live active status on Sunmor
  // while still surfacing the operational schedule clearly.
  // (If schedule has openTime/closeTime, we include it in scheduleSummary.)
  const openMin = parseMinutes(stand.openTime);
  const closeMin = parseMinutes(stand.closeTime);
  const now = new Date();
  const nowMin = now.getHours() * 60 + now.getMinutes();
  const scheduleMatchesTime =
    openMin <= closeMin ? nowMin >= openMin && nowMin <= closeMin : true;

  const scheduleSummary = `${stand.openDays} · ${stand.openTime}–${stand.closeTime} WIB${
    effective === "OPEN" && !scheduleMatchesTime ? " (Live Override)" : ""
  }`;

  const updatedDate =
    typeof stand.statusUpdatedAt === "string"
      ? new Date(stand.statusUpdatedAt)
      : stand.statusUpdatedAt;

  const metaMap: Record<
    StandOperationalStatus,
    {
      label: string;
      shortLabel: string;
      colorHex: string;
      bgClass: string;
      textClass: string;
    }
  > = {
    OPEN: {
      label: "OPEN NOW",
      shortLabel: "OPEN",
      colorHex: "#72966B",
      bgClass: "bg-[#72966B]",
      textClass: "text-[#FFF9F0]",
    },
    CLOSED: {
      label: "CLOSED",
      shortLabel: "CLOSED",
      colorHex: "#C85C50",
      bgClass: "bg-[#C85C50]",
      textClass: "text-[#FFF9F0]",
    },
    NOT_OPEN_YET: {
      label: "NOT OPEN YET",
      shortLabel: "SOON",
      colorHex: "#E99A45",
      bgClass: "bg-[#E99A45]",
      textClass: "text-[#171717]",
    },
    TEMPORARILY_UNAVAILABLE: {
      label: "TEMP. UNAVAILABLE",
      shortLabel: "PAUSED",
      colorHex: "#C85C50",
      bgClass: "bg-[#C85C50]",
      textClass: "text-[#FFF9F0]",
    },
    RELOCATED: {
      label: "RELOCATED",
      shortLabel: "MOVED",
      colorHex: "#E99A45",
      bgClass: "bg-[#E99A45]",
      textClass: "text-[#171717]",
    },
  };

  const meta = metaMap[effective];

  return {
    status: effective,
    label: meta.label,
    shortLabel: meta.shortLabel,
    colorHex: meta.colorHex,
    bgClass: meta.bgClass,
    textClass: meta.textClass,
    isOpenNow: effective === "OPEN",
    scheduleSummary,
    updatedAgo: formatRelativeTime(updatedDate),
    statusUpdatedIso: updatedDate.toISOString(),
  };
}

export function formatIDR(amount: number): string {
  return new Intl.NumberFormat("id-ID", {
    style: "currency",
    currency: "IDR",
    maximumFractionDigits: 0,
  }).format(amount);
}
