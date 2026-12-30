/**
 * Validator & sanitasi input terpusat untuk keamanan API:
 * - Anti NoSQL/SQL/HTML injection & prototype pollution pada auth dan mutasi data
 * - Pencegahan open redirect, XSS URL, poligon/warna tidak valid, dan jam janggal
 */

const TIME_HHMM_REGEX = /^([01]\d|2[0-3]):[0-5]\d$/;
const HEX_COLOR_REGEX = /^#[0-9a-fA-F]{6}$/;
const OBJECT_ID_REGEX = /^[0-9a-fA-F]{24}$/;
const EMAIL_REGEX = /^[a-z0-9.!#$%&'*+/=?^_`{|}~-]+@[a-z0-9-]+(?:\.[a-z0-9-]+)+$/i;
const CONTROL_CHAR_REGEX = /[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/;
const UNSAFE_NAME_CHAR_REGEX = /[<>`$;\\{}[\]]/;
const SAFE_PHONE_REGEX = /^[0-9+\-\s()]{6,20}$/;
const SAFE_DATA_IMAGE_REGEX =
  /^data:image\/(jpeg|jpg|png|webp);base64,[A-Za-z0-9+/]+=*$/;
export const MAX_DATA_IMAGE_URL_CHARS = 220_000;

const FORBIDDEN_OBJECT_KEYS = new Set(["__proto__", "constructor", "prototype"]);

/** Cek apakah nilai adalah objek plain aman tanpa kunci prototype pollution. */
function containsForbiddenKey(obj: unknown, depth = 0): boolean {
  if (depth > 6 || !obj || typeof obj !== "object") return false;
  if (Array.isArray(obj)) {
    return obj.some((item) => containsForbiddenKey(item, depth + 1));
  }
  for (const key of Object.keys(obj as Record<string, unknown>)) {
    if (FORBIDDEN_OBJECT_KEYS.has(key) || key.startsWith("$")) {
      return true;
    }
    if (containsForbiddenKey((obj as Record<string, unknown>)[key], depth + 1)) {
      return true;
    }
  }
  return false;
}

/**
 * Parsing body JSON yang aman dari payload raksasa, tipe non-objek,
 * operator MongoDB (`$ne`, `$gt`, dsb.), dan prototype pollution.
 */
export async function parseSafeJsonObject(
  req: Request,
  maxBytes = 16_384
): Promise<
  | { ok: true; data: Record<string, unknown> }
  | { ok: false; status: number; error: string }
> {
  const ct = req.headers.get("content-type") ?? "";
  if (ct && !ct.toLowerCase().includes("application/json")) {
    return {
      ok: false,
      status: 415,
      error: "Format permintaan harus berupa JSON.",
    };
  }

  let rawText: string;
  try {
    rawText = await req.text();
  } catch {
    return { ok: false, status: 400, error: "Gagal membaca isi permintaan." };
  }

  if (Buffer.byteLength(rawText, "utf8") > maxBytes) {
    return {
      ok: false,
      status: 413,
      error: "Ukuran data terlalu besar.",
    };
  }

  let parsed: unknown;
  try {
    parsed = JSON.parse(rawText);
  } catch {
    return { ok: false, status: 400, error: "Format JSON tidak valid." };
  }

  if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
    return { ok: false, status: 400, error: "Struktur permintaan tidak valid." };
  }

  if (containsForbiddenKey(parsed)) {
    return {
      ok: false,
      status: 400,
      error: "Karakter atau struktur input tidak diizinkan.",
    };
  }

  return { ok: true, data: parsed as Record<string, unknown> };
}

/**
 * Validasi string ketat: menolak tipe selain string (anti NoSQL object injection
 * seperti `{ "$ne": null }`) serta menolak null byte & control characters.
 */
export function asStrictString(value: unknown): string | null {
  if (typeof value !== "string") return null;
  if (CONTROL_CHAR_REGEX.test(value)) return null;
  return value;
}

export function isValidEmailStrict(value: unknown): value is string {
  const str = asStrictString(value);
  if (!str) return false;
  const trimmed = str.trim().toLowerCase();
  if (trimmed.length < 5 || trimmed.length > 120) return false;
  if (/[<>'"`\\;\s]/.test(trimmed)) return false;
  if (trimmed.includes("$")) return false;
  return EMAIL_REGEX.test(trimmed);
}

export function isSafePersonName(value: unknown): value is string {
  const str = asStrictString(value);
  if (!str) return false;
  const trimmed = str.trim();
  if (trimmed.length < 2 || trimmed.length > 80) return false;
  if (UNSAFE_NAME_CHAR_REGEX.test(trimmed)) return false;
  return true;
}

export function isSafePhoneInput(value: unknown): boolean {
  if (value === undefined || value === null || value === "") return true;
  const str = asStrictString(value);
  if (str === null) return false;
  const trimmed = str.trim();
  if (!trimmed) return true;
  return SAFE_PHONE_REGEX.test(trimmed);
}

/** Validasi nomor WhatsApp wajib untuk pendaftaran pedagang (9–15 digit angka). */
export function isValidMerchantWhatsApp(value: unknown): value is string {
  const str = asStrictString(value);
  if (str === null) return false;
  const trimmed = str.trim();
  if (!trimmed || !SAFE_PHONE_REGEX.test(trimmed)) return false;
  const digits = trimmed.replace(/\D/g, "");
  return digits.length >= 9 && digits.length <= 15;
}

export function isValidObjectId(value: string): boolean {
  return OBJECT_ID_REGEX.test(value.trim());
}

export function isValidHexColor(value: string): boolean {
  return HEX_COLOR_REGEX.test(value.trim());
}

export function isValidCoord(lat: number, lng: number): boolean {
  return (
    Number.isFinite(lat) &&
    Number.isFinite(lng) &&
    lat >= -90 &&
    lat <= 90 &&
    lng >= -180 &&
    lng <= 180
  );
}

/** Validasi JSON array poligon koordinat `[[lat, lng], ...]` minimal 3 titik. */
export function isValidPolygonJson(raw: string): boolean {
  if (!raw || raw.length > 120_000) return false;
  try {
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed) || parsed.length < 3 || parsed.length > 1500) {
      return false;
    }
    for (const pt of parsed) {
      if (!Array.isArray(pt) || pt.length !== 2) return false;
      const lat = Number(pt[0]);
      const lng = Number(pt[1]);
      if (!isValidCoord(lat, lng)) return false;
    }
    return true;
  } catch {
    return false;
  }
}

/**
 * Validasi aman untuk parameter ?next= setelah login.
 * Mencegah open-redirect seperti `//evil.com`, `/\evil.com`, atau `https://evil.com`.
 */
export function sanitizeSafeNextPath(raw: string | null | undefined): string | null {
  if (!raw) return null;
  const trimmed = raw.trim();
  if (!trimmed.startsWith("/")) return null;
  if (trimmed.startsWith("//") || trimmed.startsWith("/\\")) return null;
  if (/[\r\n\t\\]/.test(trimmed)) return null;
  if (/^\/[a-zA-Z][a-zA-Z0-9+.-]*:/.test(trimmed)) return null;
  try {
    const parsed = new URL(trimmed, "https://titiklapak.internal");
    if (parsed.origin !== "https://titiklapak.internal") return null;
    return `${parsed.pathname}${parsed.search}${parsed.hash}`;
  } catch {
    return null;
  }
}

export function isValidTimeHHMM(value: string): boolean {
  return TIME_HHMM_REGEX.test(value.trim());
}

export function timeToMinutes(hhmm: string): number {
  const [h, m] = hhmm.trim().split(":").map(Number);
  return h * 60 + m;
}

export function validateOperatingHours(
  openTime: string,
  closeTime: string
): { valid: boolean; error?: string } {
  const o = openTime.trim();
  const c = closeTime.trim();
  if (!isValidTimeHHMM(o) || !isValidTimeHHMM(c)) {
    return {
      valid: false,
      error: "Format jam operasional harus HH:MM (contoh: 06:00 dan 12:00).",
    };
  }
  const openMin = timeToMinutes(o);
  const closeMin = timeToMinutes(c);
  if (closeMin <= openMin) {
    return {
      valid: false,
      error: "Jam tutup harus lebih lambat daripada jam buka.",
    };
  }
  if (closeMin - openMin > 16 * 60) {
    return {
      valid: false,
      error: "Durasi buka harian maksimal 16 jam.",
    };
  }
  return { valid: true };
}

export function isDataImageUrl(raw: string): boolean {
  const value = raw.trim();
  if (value.length > MAX_DATA_IMAGE_URL_CHARS) return false;
  return SAFE_DATA_IMAGE_REGEX.test(value);
}

function isPrivateOrLocalHostname(hostname: string): boolean {
  const host = hostname.toLowerCase().replace(/^\[|\]$/g, "");
  if (!host) return true;
  if (
    host === "localhost" ||
    host.endsWith(".localhost") ||
    host.endsWith(".local") ||
    host.endsWith(".internal") ||
    host.endsWith(".home.arpa")
  ) {
    return true;
  }
  // Tolak semua literal IPv6 (seperti ::1, fc00::, fe80::) dan literal IPv4 (mencegah SSRF ke 127.0.0.1 / 169.254.169.254 / 10.x / 192.168.x)
  if (host.includes(":") || /^\d{1,3}(?:\.\d{1,3}){3}$/.test(host) || /^\d+$/.test(host)) {
    return true;
  }
  if (!host.includes(".")) return true;
  return false;
}

export function isSafeImageUrl(raw: string): boolean {
  const value = raw.trim();
  if (!value) return false;
  if (value.startsWith("data:")) {
    return isDataImageUrl(value);
  }
  if (value.length > 500) return false;
  if (value.startsWith("/")) {
    return !value.startsWith("//") && !value.includes("..") && !/[\r\n\s<>'"]/.test(value);
  }
  try {
    const parsed = new URL(value);
    if (parsed.protocol !== "https:") return false;
    if (parsed.username || parsed.password) return false;
    if (isPrivateOrLocalHostname(parsed.hostname)) return false;
    return true;
  } catch {
    return false;
  }
}

/**
 * Mengembalikan URL gambar yang aman untuk komponen `next/image`,
 * fallback ke gambar default bila data DB kosong/tidak valid agar UI tidak pernah crash.
 */
export function safeImageSrc(
  raw: string | null | undefined,
  fallback = "/images/bakso-bakar.jpg"
): string {
  if (!raw || typeof raw !== "string") return fallback;
  const trimmed = raw.trim();
  return isSafeImageUrl(trimmed) ? trimmed : fallback;
}

export function haversineMeters(
  lat1: number,
  lng1: number,
  lat2: number,
  lng2: number
): number {
  const R = 6371000;
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const dLat = toRad(lat2 - lat1);
  const dLng = toRad(lng2 - lng1);
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}
