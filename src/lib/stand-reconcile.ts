import type { PrismaClient } from "@prisma/client";
import { haversineMeters, validateOperatingHours } from "@/lib/validators";

/**
 * Penertiban data booth lintas kawasan secara AMAN & NON-DESTRUKTIF:
 * - Memastikan booth berkode kawasan resmi (SM, MGW, SSA, SDR, MLB, DNG) selalu berada
 *   di `locationId`, `zoneId`, dan koridor koordinat yang sesuai kawasannya (mencegah kasus
 *   seperti MLB-A01 / MLB-A04 / SDR-B01 yang sempat nyasar ke Sunmor UGM).
 * - Menyinkronkan `locationId` agar selalu sama dengan `zone.locationId`.
 * - Merapikan jam operasional janggal (mis. 06:00–01:00 atau 06:00–23:59) ke jam wajar kawasan.
 * - TIDAK PERNAH menghapus booth, produk, akun, bookmark, maupun stempel pengunjung.
 */

const MAX_CORRIDOR_DRIFT_METERS = 1500;

export const PREFIX_TO_LOCATION_SLUG: Record<string, string> = {
  SM: "sunmor-ugm",
  MGW: "sunmor-maguwoharjo",
  SSA: "sunmor-ssa-bantul",
  SDR: "cfd-sudirman",
  MLB: "cfd-malioboro",
  DNG: "sunmor-denggung",
};

const DEFAULT_HOURS_BY_LOCATION: Record<
  string,
  { openTime: string; closeTime: string }
> = {
  "sunmor-ugm": { openTime: "06:00", closeTime: "12:00" },
  "sunmor-maguwoharjo": { openTime: "06:00", closeTime: "10:00" },
  "sunmor-ssa-bantul": { openTime: "06:00", closeTime: "11:00" },
  "cfd-sudirman": { openTime: "06:00", closeTime: "09:00" },
  "cfd-malioboro": { openTime: "05:00", closeTime: "09:00" },
  "sunmor-denggung": { openTime: "06:00", closeTime: "10:00" },
};

/** Koordinat koridor OSM kanonik untuk 66 booth bawaan di 6 kawasan Sunmor Jogja. */
export const CANONICAL_STAND_COORDS: Record<string, [number, number]> = {
  "SM-B012": [-7.770318, 110.383303],
  "SM-A001": [-7.772352, 110.381993],
  "SM-A004": [-7.772514, 110.382585],
  "SM-C003": [-7.770278, 110.384911],
  "SM-D005": [-7.769627, 110.387106],
  "SM-D002": [-7.770227, 110.386846],
  "SM-B008": [-7.77089, 110.38318],
  "SM-A007": [-7.771965, 110.382812],
  "SM-C009": [-7.770397, 110.385446],
  "SM-B015": [-7.77005, 110.383742],
  "SM-D011": [-7.768994, 110.387263],
  "SM-A010": [-7.771502, 110.383211],
  "SM-B019": [-7.770289, 110.384302],
  "SM-C014": [-7.770535, 110.38599],
  "SM-C018": [-7.770726, 110.386519],
  "SM-D016": [-7.768395, 110.387523],
  "MGW-A01": [-7.746864, 110.41965],
  "MGW-A02": [-7.747692, 110.419547],
  "MGW-A03": [-7.748526, 110.419543],
  "MGW-A04": [-7.749355, 110.419445],
  "MGW-B01": [-7.75019, 110.419502],
  "MGW-B02": [-7.750729, 110.419475],
  "MGW-B03": [-7.751265, 110.419555],
  "MGW-B04": [-7.751805, 110.41954],
  "MGW-C01": [-7.749888, 110.420049],
  "MGW-C02": [-7.750396, 110.422212],
  "MGW-C03": [-7.750151, 110.420786],
  "MGW-C04": [-7.750162, 110.42154],
  "SSA-A01": [-7.874358, 110.379666],
  "SSA-A02": [-7.874947, 110.3794],
  "SSA-A03": [-7.875593, 110.379458],
  "SSA-A04": [-7.876242, 110.379544],
  "SSA-A05": [-7.876522, 110.380017],
  "SSA-B01": [-7.876304, 110.380883],
  "SSA-B02": [-7.875753, 110.381203],
  "SSA-B03": [-7.875101, 110.38111],
  "SSA-B04": [-7.874453, 110.381027],
  "SSA-B05": [-7.874115, 110.380478],
  "SDR-A01": [-7.783033, 110.378854],
  "SDR-A02": [-7.783028, 110.378134],
  "SDR-A03": [-7.782976, 110.378494],
  "SDR-A04": [-7.782971, 110.377775],
  "SDR-B01": [-7.783023, 110.377395],
  "SDR-B02": [-7.783017, 110.376675],
  "SDR-B03": [-7.782966, 110.377036],
  "SDR-B04": [-7.782961, 110.376316],
  "MLB-A01": [-7.790899, 110.366099],
  "MLB-A02": [-7.791973, 110.365906],
  "MLB-A03": [-7.793061, 110.365828],
  "MLB-A04": [-7.794135, 110.365635],
  "MLB-A05": [-7.795224, 110.365557],
  "MLB-B01": [-7.796685, 110.365375],
  "MLB-B02": [-7.797676, 110.365195],
  "MLB-B03": [-7.798681, 110.365123],
  "MLB-B04": [-7.799672, 110.364936],
  "MLB-B05": [-7.800677, 110.364869],
  "DNG-A01": [-7.718122, 110.354884],
  "DNG-A02": [-7.718338, 110.35525],
  "DNG-A03": [-7.718469, 110.355656],
  "DNG-A04": [-7.718686, 110.356022],
  "DNG-A05": [-7.718982, 110.356099],
  "DNG-B01": [-7.719135, 110.355681],
  "DNG-B02": [-7.718922, 110.355312],
  "DNG-B03": [-7.718795, 110.354905],
  "DNG-B04": [-7.718582, 110.354537],
  "DNG-B05": [-7.71828, 110.354472],
};

export function inferExpectedLocationSlug(standCode: string): string | null {
  const prefix = standCode.trim().toUpperCase().split("-")[0];
  return PREFIX_TO_LOCATION_SLUG[prefix] ?? null;
}

export function inferExpectedZoneCode(standCode: string): string | null {
  const clean = standCode.trim().toUpperCase();
  const ugm = clean.match(/^SM-([A-Z])\d+$/);
  if (ugm) return `ZONA-${ugm[1]}`;

  const other = clean.match(/^(MGW|SSA|SDR|MLB|DNG)-([A-Z])\d+$/);
  if (other) return `${other[1]}-${other[2]}`;

  return null;
}

export interface ReconcileLocationInput {
  id: string;
  slug: string;
}

export interface ReconcileZoneInput {
  id: string;
  code: string;
  locationId: string | null;
  centerLat: number;
  centerLng: number;
}

export interface ReconcileStandInput {
  id: string;
  code: string;
  locationId: string | null;
  zoneId: string;
  lat: number;
  lng: number;
  openTime: string;
  closeTime: string;
}

export interface StandReconciliationPatch {
  id: string;
  code: string;
  data: {
    locationId?: string;
    zoneId?: string;
    lat?: number;
    lng?: number;
    openTime?: string;
    closeTime?: string;
  };
  reasons: string[];
}

/**
 * Menghitung daftar perbaikan non-destruktif untuk booth yang nyasar kawasan/zona,
 * koordinatnya melenceng dari koridor, atau jam bukanya tidak valid.
 */
export function planStandReconciliations(
  stands: ReconcileStandInput[],
  locations: ReconcileLocationInput[],
  zones: ReconcileZoneInput[]
): StandReconciliationPatch[] {
  const locBySlug = new Map(locations.map((l) => [l.slug, l]));
  const locById = new Map(locations.map((l) => [l.id, l]));
  const zoneById = new Map(zones.map((z) => [z.id, z]));
  const zoneByCode = new Map(zones.map((z) => [z.code.toUpperCase(), z]));

  const patches: StandReconciliationPatch[] = [];

  for (const stand of stands) {
    const codeUpper = stand.code.trim().toUpperCase();
    const currentZone = zoneById.get(stand.zoneId) ?? null;
    const expectedSlug = inferExpectedLocationSlug(codeUpper);
    const expectedLoc = expectedSlug ? locBySlug.get(expectedSlug) ?? null : null;

    let targetZone = currentZone;
    let targetLocationId = stand.locationId;
    const data: StandReconciliationPatch["data"] = {};
    const reasons: string[] = [];

    // 1. Jika kode stand milik kawasan resmi (MLB, SDR, MGW, SSA, DNG, SM), pastikan location & zone cocok
    if (expectedLoc) {
      const zoneWrongArea =
        !currentZone || currentZone.locationId !== expectedLoc.id;
      if (zoneWrongArea) {
        const expectedZoneCode = inferExpectedZoneCode(codeUpper);
        const restoredZone =
          (expectedZoneCode ? zoneByCode.get(expectedZoneCode) : null) ??
          zones.find((z) => z.locationId === expectedLoc.id) ??
          null;
        if (restoredZone && restoredZone.id !== stand.zoneId) {
          targetZone = restoredZone;
          data.zoneId = restoredZone.id;
          reasons.push(`zone:${currentZone?.code ?? "unknown"}->${restoredZone.code}`);
        }
      }

      if (stand.locationId !== expectedLoc.id) {
        targetLocationId = expectedLoc.id;
        data.locationId = expectedLoc.id;
        const oldSlug = stand.locationId
          ? locById.get(stand.locationId)?.slug ?? "unknown"
          : "null";
        reasons.push(`location:${oldSlug}->${expectedLoc.slug}`);
      }
    } else if (
      currentZone?.locationId &&
      stand.locationId !== currentZone.locationId
    ) {
      // 2. Untuk booth berkode kustom, tetap jaga agar locationId === zone.locationId
      targetLocationId = currentZone.locationId;
      data.locationId = currentZone.locationId;
      reasons.push("sync-location-with-zone");
    }

    // 3. Pastikan titik pin koordinat berada di dalam koridor zona target (<= 1,5 km)
    if (targetZone) {
      const drift = haversineMeters(
        stand.lat,
        stand.lng,
        targetZone.centerLat,
        targetZone.centerLng
      );
      if (!Number.isFinite(drift) || drift > MAX_CORRIDOR_DRIFT_METERS) {
        const canonical = CANONICAL_STAND_COORDS[codeUpper];
        const nextLat = canonical ? canonical[0] : targetZone.centerLat;
        const nextLng = canonical ? canonical[1] : targetZone.centerLng;
        data.lat = nextLat;
        data.lng = nextLng;
        reasons.push(`coords-drift:${Math.round(drift)}m`);
      }
    }

    // 4. Perbaiki jam buka janggal (mis. 06:00-01:00 atau 06:00-23:59)
    const hoursCheck = validateOperatingHours(stand.openTime, stand.closeTime);
    if (!hoursCheck.valid) {
      const effectiveSlug =
        (targetLocationId ? locById.get(targetLocationId)?.slug : null) ??
        expectedSlug ??
        "sunmor-ugm";
      const defaults =
        DEFAULT_HOURS_BY_LOCATION[effectiveSlug] ??
        DEFAULT_HOURS_BY_LOCATION["sunmor-ugm"];
      data.openTime = defaults.openTime;
      data.closeTime = defaults.closeTime;
      reasons.push(
        `hours:${stand.openTime}-${stand.closeTime}->${defaults.openTime}-${defaults.closeTime}`
      );
    }

    if (reasons.length > 0) {
      patches.push({ id: stand.id, code: codeUpper, data, reasons });
    }
  }

  return patches;
}

/**
 * Tandai booth bawaan seed sebagai data contoh di database yang dibuat sebelum ada isSample.
 * Hanya mengisi booth yang labelnya belum pernah diatur, jadi pilihan admin tidak tertimpa.
 */
export async function labelSampleStands(prisma: PrismaClient): Promise<void> {
  await prisma.stand.updateMany({
    where: {
      code: { in: Object.keys(CANONICAL_STAND_COORDS) },
      isSample: { isSet: false },
    },
    data: { isSample: true },
  });
}

/**
 * Menjalankan penertiban aman di database produksi maupun lokal tanpa menghapus data apa pun.
 */
export async function reconcileStrayStands(prisma: PrismaClient): Promise<number> {
  const [locations, zones, stands] = await Promise.all([
    prisma.location.findMany({ select: { id: true, slug: true } }),
    prisma.zone.findMany({
      select: {
        id: true,
        code: true,
        locationId: true,
        centerLat: true,
        centerLng: true,
      },
    }),
    prisma.stand.findMany({
      select: {
        id: true,
        code: true,
        locationId: true,
        zoneId: true,
        lat: true,
        lng: true,
        openTime: true,
        closeTime: true,
      },
    }),
  ]);

  const patches = planStandReconciliations(stands, locations, zones);
  if (patches.length === 0) return 0;

  for (const patch of patches) {
    await prisma.stand.update({
      where: { id: patch.id },
      data: patch.data,
    });
  }

  console.info(
    `[TitikLapak] Menertibkan ${patches.length} booth nyasar:`,
    patches.map((p) => `${p.code} (${p.reasons.join(", ")})`).join(" | ")
  );
  return patches.length;
}
