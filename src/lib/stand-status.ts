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

/* Nama hari (EN/ID) -> indeks getDay() */
const DAY_INDEX: Record<string, number> = {
  sunday: 0, minggu: 0,
  monday: 1, senin: 1,
  tuesday: 2, selasa: 2,
  wednesday: 3, rabu: 3,
  thursday: 4, kamis: 4,
  friday: 5, jumat: 5,
  saturday: 6, sabtu: 6,
};
const DAY_ID = ["Minggu", "Senin", "Selasa", "Rabu", "Kamis", "Jumat", "Sabtu"];

function parseMinutes(hhmm: string): number {
  const [h, m] = hhmm.split(":").map((n) => parseInt(n, 10));
  if (Number.isNaN(h) || Number.isNaN(m)) return 0;
  return h * 60 + m;
}

/** Waktu sekarang di Asia/Jakarta, apa pun timezone server/browser. */
function jakartaNow(): { day: number; minutes: number } {
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone: "Asia/Jakarta",
    weekday: "short",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  }).formatToParts(new Date());
  const get = (t: string) => parts.find((p) => p.type === t)?.value ?? "";
  const weekdayMap: Record<string, number> = {
    Sun: 0, Mon: 1, Tue: 2, Wed: 3, Thu: 4, Fri: 5, Sat: 6,
  };
  return {
    day: weekdayMap[get("weekday")] ?? new Date().getDay(),
    minutes: parseInt(get("hour"), 10) * 60 + parseInt(get("minute"), 10),
  };
}

function openDayIndexes(openDays: string): number[] | "daily" {
  const raw = openDays.trim().toLowerCase();
  if (raw === "every day" || raw === "setiap hari" || raw === "daily") return "daily";
  const days = raw
    .split(/[,/&]| dan /)
    .map((d) => DAY_INDEX[d.trim()])
    .filter((d): d is number => d !== undefined);
  return days.length ? days : "daily";
}

export function formatRelativeTime(dateInput: Date | string): string {
  const date = typeof dateInput === "string" ? new Date(dateInput) : dateInput;
  const diffMins = Math.max(0, Math.floor((Date.now() - date.getTime()) / 60000));
  if (diffMins < 1) return "baru saja";
  if (diffMins < 60) return `${diffMins} menit lalu`;
  const diffHours = Math.floor(diffMins / 60);
  if (diffHours < 24) return `${diffHours} jam lalu`;
  return `${Math.floor(diffHours / 24)} hari lalu`;
}

export function computeStandStatus(stand: StandStatusInput): ComputedStandStatus {
  const manual = VALID_STATUSES.includes(stand.manualStatus as StandOperationalStatus)
    ? (stand.manualStatus as StandOperationalStatus)
    : "CLOSED";

  const openMin = parseMinutes(stand.openTime);
  const closeMin = parseMinutes(stand.closeTime);
  const days = openDayIndexes(stand.openDays);
  const now = jakartaNow();
  const isOpenDay = days === "daily" || days.includes(now.day);
  const withinHours =
    openMin <= closeMin
      ? now.minutes >= openMin && now.minutes <= closeMin
      : now.minutes >= openMin || now.minutes <= closeMin;

  /*
    Status jujur mengikuti jadwal:
    - Status manual non-OPEN (libur/pindah/tutup/belum buka) selalu menang.
    - Manual OPEN hanya tampil "Buka sekarang" bila hari & jam sesuai jadwal.
      Di luar jadwal tampil Tutup/Belum buka beserta jadwal berikutnya,
      supaya pengunjung tidak datang ke booth yang sebenarnya tidak buka.
  */
  let effective: StandOperationalStatus = manual;
  if (manual === "OPEN") {
    if (!isOpenDay) effective = "CLOSED";
    else if (now.minutes < openMin) effective = "NOT_OPEN_YET";
    else if (!withinHours) effective = "CLOSED";
  }

  const dayLabel =
    days === "daily" ? "Setiap hari" : days.map((d) => DAY_ID[d]).join(", ");
  const scheduleSummary = `${dayLabel} · ${stand.openTime}–${stand.closeTime} WIB`;

  const updatedDate =
    typeof stand.statusUpdatedAt === "string"
      ? new Date(stand.statusUpdatedAt)
      : stand.statusUpdatedAt;

  const metaMap: Record<
    StandOperationalStatus,
    { label: string; shortLabel: string; colorHex: string; bgClass: string; textClass: string }
  > = {
    OPEN: {
      label: "Buka sekarang",
      shortLabel: "Buka",
      colorHex: "#17624a",
      bgClass: "bg-[#dff2e4]",
      textClass: "text-[#11603f]",
    },
    CLOSED: {
      label: isOpenDay ? "Tutup" : `Tutup · Buka ${dayLabel} ${stand.openTime}`,
      shortLabel: "Tutup",
      colorHex: "#d97c06",
      bgClass: "bg-[#f3e3d3]",
      textClass: "text-[#8a4b12]",
    },
    NOT_OPEN_YET: {
      label: `Belum buka · ${stand.openTime} WIB`,
      shortLabel: "Belum buka",
      colorHex: "#f2a81d",
      bgClass: "bg-[#fff0c2]",
      textClass: "text-[#7a5600]",
    },
    TEMPORARILY_UNAVAILABLE: {
      label: "Sedang libur",
      shortLabel: "Libur",
      colorHex: "#c7432b",
      bgClass: "bg-[#f6ddd6]",
      textClass: "text-[#93331f]",
    },
    RELOCATED: {
      label: "Pindah lokasi",
      shortLabel: "Pindah",
      colorHex: "#7a4fa3",
      bgClass: "bg-[#eadff5]",
      textClass: "text-[#5b3482]",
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
