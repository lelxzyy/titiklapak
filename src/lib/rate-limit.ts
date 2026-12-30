/**
 * Rate limiter hybrid: in-memory cache + persistensi MongoDB (Prisma RateLimitBucket).
 * - Operasi sync tetap tersedia untuk rute ringan (chat/visit).
 * - Operasi async (checkPersistentRateLimit / hitPersistentRateLimit / clearPersistentRateLimit)
 *   digunakan untuk keamanan autentikasi (anti brute-force login & limit pembuatan akun)
 *   agar batas tetap terjaga meski instance server restart atau multi-instance di Vercel.
 */

import { prisma } from "@/lib/db";

interface Bucket {
  count: number;
  resetAt: number;
}

export interface RateLimitStatus {
  limited: boolean;
  count: number;
  remaining: number;
  retryAfterSeconds: number;
  resetAt: number;
}

const buckets = new Map<string, Bucket>();

function prune(now: number) {
  if (buckets.size < 5000) return;
  for (const [key, bucket] of buckets) {
    if (bucket.resetAt <= now) buckets.delete(key);
  }
}

/** True bila kunci sudah mencapai batas dalam jendela waktu berjalan (in-memory). */
export function isRateLimited(key: string, limit: number): boolean {
  const now = Date.now();
  const bucket = buckets.get(key);
  if (!bucket || bucket.resetAt <= now) return false;
  return bucket.count >= limit;
}

/** Catat satu kejadian untuk kunci (in-memory); mengembalikan jumlah dalam jendela ini. */
export function recordRateLimitHit(key: string, windowMs: number): number {
  const now = Date.now();
  prune(now);
  const bucket = buckets.get(key);
  if (!bucket || bucket.resetAt <= now) {
    buckets.set(key, { count: 1, resetAt: now + windowMs });
    return 1;
  }
  bucket.count += 1;
  return bucket.count;
}

export function clearRateLimit(key: string) {
  buckets.delete(key);
}

/** Cek status rate limit secara persisten (MongoDB + mirror in-memory). */
export async function checkPersistentRateLimit(
  key: string,
  limit: number
): Promise<RateLimitStatus> {
  const now = Date.now();
  let count = 0;
  let resetAt = now;

  const mem = buckets.get(key);
  if (mem && mem.resetAt > now) {
    count = mem.count;
    resetAt = mem.resetAt;
  }

  try {
    const dbRow = await prisma.rateLimitBucket.findFirst({ where: { key } });
    if (dbRow && dbRow.resetAt.getTime() > now) {
      if (dbRow.count >= count) {
        count = dbRow.count;
        resetAt = dbRow.resetAt.getTime();
        buckets.set(key, { count, resetAt });
      }
    }
  } catch {
    // Graceful fallback ke in-memory bila DB sementara belum tersedia
  }

  const limited = count >= limit;
  const retryAfterSeconds = limited
    ? Math.max(1, Math.ceil((resetAt - now) / 1000))
    : 0;

  return {
    limited,
    count,
    remaining: Math.max(0, limit - count),
    retryAfterSeconds,
    resetAt,
  };
}

/** Catat satu kejadian secara persisten (MongoDB + mirror in-memory). */
export async function hitPersistentRateLimit(
  key: string,
  windowMs: number,
  limit: number
): Promise<RateLimitStatus> {
  const now = Date.now();
  prune(now);

  let count = recordRateLimitHit(key, windowMs);
  let resetAt = buckets.get(key)?.resetAt ?? now + windowMs;

  try {
    const existing = await prisma.rateLimitBucket.findFirst({ where: { key } });
    if (!existing || existing.resetAt.getTime() <= now) {
      const nextReset = new Date(now + windowMs);
      if (existing) {
        await prisma.rateLimitBucket.update({
          where: { id: existing.id },
          data: { count: 1, resetAt: nextReset },
        });
      } else {
        await prisma.rateLimitBucket.create({
          data: { key, count: 1, resetAt: nextReset },
        });
      }
      count = Math.max(count, 1);
      resetAt = nextReset.getTime();
    } else {
      const nextCount = Math.max(existing.count + 1, count);
      await prisma.rateLimitBucket.update({
        where: { id: existing.id },
        data: { count: nextCount },
      });
      count = nextCount;
      resetAt = existing.resetAt.getTime();
    }
    buckets.set(key, { count, resetAt });
  } catch {
    // Tetap gunakan counter in-memory
  }

  const limited = count >= limit;
  const retryAfterSeconds = limited
    ? Math.max(1, Math.ceil((resetAt - now) / 1000))
    : 0;

  return {
    limited,
    count,
    remaining: Math.max(0, limit - count),
    retryAfterSeconds,
    resetAt,
  };
}

/** Hapus catatan rate limit setelah autentikasi berhasil. */
export async function clearPersistentRateLimit(key: string): Promise<void> {
  buckets.delete(key);
  try {
    await prisma.rateLimitBucket.deleteMany({ where: { key } });
  } catch {
    // Ignore if missing
  }
}

/** Format durasi tunggu manusiawi untuk pesan error ID/EN. */
export function formatRetryDuration(seconds: number, lang: "id" | "en"): string {
  const sec = Math.max(1, Math.ceil(seconds));
  if (sec < 60) {
    return lang === "en" ? `${sec} seconds` : `${sec} detik`;
  }
  const mins = Math.ceil(sec / 60);
  if (mins < 60) {
    return lang === "en"
      ? `${mins} minute${mins === 1 ? "" : "s"}`
      : `${mins} menit`;
  }
  const hours = Math.floor(mins / 60);
  const remMins = mins % 60;
  if (remMins === 0) {
    return lang === "en"
      ? `${hours} hour${hours === 1 ? "" : "s"}`
      : `${hours} jam`;
  }
  return lang === "en"
    ? `${hours} hr ${remMins} min`
    : `${hours} jam ${remMins} menit`;
}

/**
 * IP klien untuk kunci rate limit. Header hanya dipakai bila diisi oleh proxy tepercaya,
 * karena header lain bisa dikirim bebas oleh klien untuk menghindari batas.
 * - TRUSTED_IP_HEADER: isi manual bila ada CDN lain di depan (mis. "cf-connecting-ip"
 *   untuk Cloudflare), dan hanya bila server tidak bisa diakses melewati CDN itu.
 * - Vercel: menimpa x-vercel-forwarded-for, jadi nilainya tidak bisa dipalsukan.
 * - Lainnya: entri terakhir x-forwarded-for, yaitu yang ditambahkan proxy terdekat.
 */
export function getClientIp(req: Request): string {
  const customHeader = process.env.TRUSTED_IP_HEADER?.trim();
  const raw = customHeader
    ? req.headers.get(customHeader)
    : process.env.VERCEL
    ? req.headers.get("x-vercel-forwarded-for") ??
      req.headers.get("x-real-ip")
    : req.headers.get("x-forwarded-for")?.split(",").at(-1);
  return raw?.split(",")[0].trim().toLowerCase() || "unknown";
}
