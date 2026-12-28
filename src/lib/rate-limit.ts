/**
 * Rate limit sederhana in-memory per kunci (IP/email/kode stand).
 * Cukup untuk satu instance; reset saat server restart.
 * Bukan pengganti rate limit di level proxy/CDN untuk skala besar.
 */

interface Bucket {
  count: number;
  resetAt: number;
}

const buckets = new Map<string, Bucket>();

function prune(now: number) {
  if (buckets.size < 5000) return;
  for (const [key, bucket] of buckets) {
    if (bucket.resetAt <= now) buckets.delete(key);
  }
}

/** True bila kunci sudah mencapai batas dalam jendela waktu berjalan. */
export function isRateLimited(key: string, limit: number): boolean {
  const now = Date.now();
  const bucket = buckets.get(key);
  if (!bucket || bucket.resetAt <= now) return false;
  return bucket.count >= limit;
}

/** Catat satu kejadian untuk kunci; mengembalikan jumlah dalam jendela ini. */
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

/** IP klien dari header proxy (Vercel/CDN), fallback sidik user-agent. */
export function getClientIp(req: Request): string {
  const forwarded = req.headers.get("x-forwarded-for");
  if (forwarded) return forwarded.split(",")[0].trim();
  const realIp = req.headers.get("x-real-ip");
  if (realIp) return realIp.trim();
  const ua = req.headers.get("user-agent") ?? "unknown";
  return `ua:${ua.slice(0, 80)}`;
}
