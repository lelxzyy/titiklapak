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
  sunday: 0, minggu: 0, ahad: 0,
  monday: 1, senin: 1,
  tuesday: 2, selasa: 2,
  wednesday: 3, rabu: 3,
  thursday: 4, kamis: 4,
  friday: 5, jumat: 5, "jum'at": 5,
  saturday: 6, sabtu: 6,
};
const DAY_ID = ["Minggu", "Senin", "Selasa", "Rabu", "Kamis", "Jumat", "Sabtu"];
const DAY_EN = [
  "Sunday",
  "Monday",
  "Tuesday",
  "Wednesday",
  "Thursday",
  "Friday",
  "Saturday",
];

export const WEEKDAY_OPTIONS = [
  { index: 0, key: "Sunday", id: "Minggu", idShort: "Min", en: "Sunday", enShort: "Sun" },
  { index: 1, key: "Monday", id: "Senin", idShort: "Sen", en: "Monday", enShort: "Mon" },
  { index: 2, key: "Tuesday", id: "Selasa", idShort: "Sel", en: "Tuesday", enShort: "Tue" },
  { index: 3, key: "Wednesday", id: "Rabu", idShort: "Rab", en: "Wednesday", enShort: "Wed" },
  { index: 4, key: "Thursday", id: "Kamis", idShort: "Kam", en: "Thursday", enShort: "Thu" },
  { index: 5, key: "Friday", id: "Jumat", idShort: "Jum", en: "Friday", enShort: "Fri" },
  { index: 6, key: "Saturday", id: "Sabtu", idShort: "Sab", en: "Saturday", enShort: "Sat" },
] as const;

export interface ParsedOpenDays {
  valid: boolean;
  days: number[];
  isDaily: boolean;
  normalized: string;
}

/**
 * Validasi & normalisasi ketat daftar hari buka.
 * Menolak teks ngawur seperti "zzz" atau "Sunday, xyz" (tidak lagi dianggap buka setiap hari).
 */
export function parseOpenDays(openDays: string): ParsedOpenDays {
  const raw = openDays.trim().toLowerCase();
  if (!raw) {
    return { valid: false, days: [], isDaily: false, normalized: "" };
  }
  if (raw === "every day" || raw === "everyday" || raw === "setiap hari" || raw === "daily") {
    return {
      valid: true,
      days: [0, 1, 2, 3, 4, 5, 6],
      isDaily: true,
      normalized: "Every day",
    };
  }

  const tokens = raw
    .split(/[,/&]|\bdan\b|\band\b/i)
    .map((t) => t.trim())
    .filter(Boolean);

  if (tokens.length === 0) {
    return { valid: false, days: [], isDaily: false, normalized: "" };
  }

  const daySet = new Set<number>();
  for (const token of tokens) {
    const idx = DAY_INDEX[token];
    if (idx === undefined) {
      return { valid: false, days: [], isDaily: false, normalized: "" };
    }
    daySet.add(idx);
  }

  const days = Array.from(daySet).sort((a, b) => a - b);
  const isDaily = days.length === 7;
  const normalized = isDaily ? "Every day" : days.map((d) => DAY_EN[d]).join(", ");
  return { valid: true, days, isDaily, normalized };
}

export function formatOpenDaysSelection(days: number[]): string {
  const unique = Array.from(
    new Set(days.filter((d) => Number.isInteger(d) && d >= 0 && d <= 6))
  ).sort((a, b) => a - b);
  if (unique.length === 0) return "";
  if (unique.length === 7) return "Every day";
  return unique.map((d) => DAY_EN[d]).join(", ");
}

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
  const parsed = parseOpenDays(openDays);
  if (!parsed.valid) return [];
  return parsed.isDaily ? "daily" : parsed.days;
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
    days === "daily"
      ? "Setiap hari"
      : days.length > 0
      ? days.map((d) => DAY_ID[d]).join(", ")
      : "Jadwal belum valid";
  const scheduleSummary =
    days === "daily" || days.length > 0
      ? `${dayLabel} · ${stand.openTime}–${stand.closeTime} WIB`
      : "Jadwal belum valid";

  const updatedDate =
    typeof stand.statusUpdatedAt === "string"
      ? new Date(stand.statusUpdatedAt)
      : stand.statusUpdatedAt;

  const hasValidDays = days === "daily" || days.length > 0;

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
      label:
        isOpenDay || !hasValidDays
          ? "Tutup"
          : `Tutup · Buka ${dayLabel} ${stand.openTime}`,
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
