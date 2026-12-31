import type { PrismaClient } from "@prisma/client";
import { parseOpenDays } from "@/lib/stand-status";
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

/** 6 foto generik lama yang dulu dipakai ulang oleh seluruh 66 booth contoh. */
export const LEGACY_GENERIC_IMAGES = new Set<string>([
  "/images/bakso-bakar.jpg",
  "/images/dimsum-mentai.jpg",
  "/images/es-teh-jumbo.jpg",
  "/images/handmade-craft.jpg",
  "/images/snacks-jajanan.jpg",
  "/images/thrift-fashion.jpg",
]);

/** Pemetaan foto spesifik (17 foto beragam) per kode booth contoh agar cocok dengan menu aslinya. */
export const CANONICAL_SAMPLE_STAND_IMAGES: Record<string, string> = {
  // Sunmor UGM
  "SM-B012": "/images/es-teh-jumbo.jpg",
  "SM-A001": "/images/bakso-bakar.jpg",
  "SM-A004": "/images/dimsum-mentai.jpg",
  "SM-C003": "/images/thrift-fashion.jpg",
  "SM-D005": "/images/handmade-craft.jpg",
  "SM-D002": "/images/snacks-jajanan.jpg",
  "SM-B008": "/images/kopi-susu-aren.webp",
  "SM-A007": "/images/sate-taichan.webp",
  "SM-C009": "/images/kacamata-topi-sport.webp",
  "SM-B015": "/images/cireng-gorengan.webp",
  "SM-D011": "/images/handmade-craft.jpg",
  "SM-A010": "/images/soto-jogja.webp",
  "SM-B019": "/images/jus-buah-jeruk.webp",
  "SM-C014": "/images/batik-busana.webp",
  "SM-C018": "/images/gyoza-takoyaki.webp",
  "SM-D016": "/images/snacks-jajanan.jpg",
  // Sunmor Stadion Maguwoharjo
  "MGW-A01": "/images/soto-jogja.webp",
  "MGW-A02": "/images/es-dawet-degan.webp",
  "MGW-A03": "/images/sate-taichan.webp",
  "MGW-A04": "/images/kacamata-topi-sport.webp",
  "MGW-B01": "/images/thrift-fashion.jpg",
  "MGW-B02": "/images/snacks-jajanan.jpg",
  "MGW-B03": "/images/es-dawet-degan.webp",
  "MGW-B04": "/images/bakso-bakar.jpg",
  "MGW-C01": "/images/dimsum-mentai.jpg",
  "MGW-C02": "/images/kopi-susu-aren.webp",
  "MGW-C03": "/images/bubur-ayam.webp",
  "MGW-C04": "/images/kerajinan-bambu-kulit.webp",
  // Sunmor SSA Bantul
  "SSA-A01": "/images/soto-jogja.webp",
  "SSA-A02": "/images/snacks-jajanan.jpg",
  "SSA-A03": "/images/soto-jogja.webp",
  "SSA-A04": "/images/es-teh-jumbo.jpg",
  "SSA-A05": "/images/thrift-fashion.jpg",
  "SSA-B01": "/images/es-dawet-degan.webp",
  "SSA-B02": "/images/kerajinan-bambu-kulit.webp",
  "SSA-B03": "/images/sate-taichan.webp",
  "SSA-B04": "/images/snacks-jajanan.jpg",
  "SSA-B05": "/images/handmade-craft.jpg",
  // Jl. Jend. Sudirman (Bethesda)
  "SDR-A01": "/images/kopi-susu-aren.webp",
  "SDR-A02": "/images/snacks-jajanan.jpg",
  "SDR-A03": "/images/jus-buah-jeruk.webp",
  "SDR-A04": "/images/gyoza-takoyaki.webp",
  "SDR-B01": "/images/bubur-ayam.webp",
  "SDR-B02": "/images/kacamata-topi-sport.webp",
  "SDR-B03": "/images/es-dawet-degan.webp",
  "SDR-B04": "/images/handmade-craft.jpg",
  // Malioboro – Titik Nol
  "MLB-A01": "/images/kopi-susu-aren.webp",
  "MLB-A02": "/images/batik-busana.webp",
  "MLB-A03": "/images/cireng-gorengan.webp",
  "MLB-A04": "/images/jus-buah-jeruk.webp",
  "MLB-A05": "/images/kacamata-topi-sport.webp",
  "MLB-B01": "/images/soto-jogja.webp",
  "MLB-B02": "/images/kerajinan-bambu-kulit.webp",
  "MLB-B03": "/images/bubur-ayam.webp",
  "MLB-B04": "/images/kopi-susu-aren.webp",
  "MLB-B05": "/images/batik-busana.webp",
  // Sunmor Lapangan Pemda / Denggung
  "DNG-A01": "/images/soto-jogja.webp",
  "DNG-A02": "/images/cireng-gorengan.webp",
  "DNG-A03": "/images/bubur-ayam.webp",
  "DNG-A04": "/images/es-dawet-degan.webp",
  "DNG-A05": "/images/kerajinan-bambu-kulit.webp",
  "DNG-B01": "/images/kopi-susu-aren.webp",
  "DNG-B02": "/images/batik-busana.webp",
  "DNG-B03": "/images/sate-taichan.webp",
  "DNG-B04": "/images/handmade-craft.jpg",
  "DNG-B05": "/images/sate-taichan.webp",
};

/** Memilih foto produk contoh yang paling sesuai dengan nama produknya. */
export function resolveSampleProductImage(
  productName: string,
  fallbackStandImage: string
): string {
  const n = productName.toLowerCase();
  if (/\bsoto\b|\blontong sayur\b|\bpecel\b|\bgudeg\b/.test(n)) {
    return "/images/soto-jogja.webp";
  }
  if (/\bsate\b|\bsosis bakar\b|\btelur gulung\b/.test(n)) {
    return "/images/sate-taichan.webp";
  }
  if (/\bbubur\b|\bjenang\b|\bwedang ronde\b|\bnasi uduk\b/.test(n)) {
    return "/images/bubur-ayam.webp";
  }
  if (/\bbakso\b|\bpentol\b/.test(n)) {
    return "/images/bakso-bakar.jpg";
  }
  if (/\bdimsum\b|\bsiomay\b/.test(n)) {
    return "/images/dimsum-mentai.jpg";
  }
  if (/\bgyoza\b|\btakoyaki\b|\bonigiri\b/.test(n)) {
    return "/images/gyoza-takoyaki.webp";
  }
  if (/\bcireng\b|\btahu walik\b|\blumpia\b|\btahu petis\b|\bcilok\b/.test(n)) {
    return "/images/cireng-gorengan.webp";
  }
  if (
    /\bkopi\b|\bespresso\b|\bcold brew\b|\bamericano\b|\blatte\b|\bsusu murni\b/.test(
      n
    ) &&
    !/\bmatcha\b/.test(n)
  ) {
    return "/images/kopi-susu-aren.webp";
  }
  if (/\bdawet\b|\bcendol\b|\bdegan\b|\bkelapa muda\b|\bmatcha\b|\bcincau\b|\blychee\b|\bleci\b|\byakult\b/.test(n)) {
    return "/images/es-dawet-degan.webp";
  }
  if (/\bjeruk\b|\bjus\b|\bjuice\b|\bkunyit\b|\bberas kencur\b|\blemon\b/.test(n)) {
    return "/images/jus-buah-jeruk.webp";
  }
  if (/\bes teh\b|\bteh poci\b|\bteh tarik\b/.test(n)) {
    return "/images/es-teh-jumbo.jpg";
  }
  if (/\bbatik\b|\bdaster\b|\bkaos\b|\bkemeja\b/.test(n)) {
    return "/images/batik-busana.webp";
  }
  if (/\bkacamata\b|\btopi\b|\bbucket hat\b|\bsunglasses\b|\bkaus kaki\b/.test(n)) {
    return "/images/kacamata-topi-sport.webp";
  }
  if (/\bbambu\b|\bkulit\b|\bpouch\b|\brajut\b|\banyaman\b/.test(n)) {
    return "/images/kerajinan-bambu-kulit.webp";
  }
  return fallbackStandImage;
}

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
  openDays?: string;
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
    openDays?: string;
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

    // 5. Perbaiki hari buka tidak valid (mis. data lama "zzz") ke jadwal Sunmor default ("Sunday")
    if (
      stand.openDays !== undefined &&
      !parseOpenDays(stand.openDays).valid
    ) {
      data.openDays = "Sunday";
      reasons.push(`openDays:${stand.openDays || "empty"}->Sunday`);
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
  const sampleCodes = Object.keys(CANONICAL_STAND_COORDS).filter(
    (c) => c !== "SM-B012"
  );
  await prisma.stand.updateMany({
    where: {
      code: { in: sampleCodes },
      isSample: { isSet: false },
    },
    data: { isSample: true },
  });
}

/**
 * Merapikan akun demo pedagang utama (merchant@titiklapak.com / Cak Gendut):
 * - Hanya memegang 1 booth utama (SM-B012) agar masuk akal saat demo/audit.
 * - Booth contoh lainnya (isSample: true) dialihkan ke merchant2 / null.
 * - Booth SM-B012 tidak diberi label "Data contoh" di katalog publik.
 * - Booth kustom buatan user (isSample: false selain SM-B012) tidak pernah disentuh.
 */
export async function reconcileDemoMerchantStands(
  prisma: PrismaClient
): Promise<void> {
  const demoMerchant = await prisma.user.findUnique({
    where: { email: "merchant@titiklapak.com" },
    select: { id: true },
  });
  if (!demoMerchant) return;

  const backupOwner = await prisma.user.findUnique({
    where: { email: "merchant2@titiklapak.com" },
    select: { id: true },
  });

  await prisma.stand.updateMany({
    where: { code: "SM-B012", merchantId: demoMerchant.id, isSample: true },
    data: { isSample: false },
  });

  await prisma.stand.updateMany({
    where: {
      merchantId: demoMerchant.id,
      code: { not: "SM-B012" },
      isSample: true,
    },
    data: { merchantId: backupOwner?.id ?? null },
  });

  await prisma.stand.updateMany({
    where: {
      code: { startsWith: "MLB-" },
      isSample: true,
      closeTime: "13:01",
    },
    data: { openDays: "Saturday, Sunday", openTime: "05:00", closeTime: "09:00" },
  });

  await prisma.location.updateMany({
    where: { slug: "sunmor-ssa-bantul" },
    data: {
      description:
        "Pasar Minggu pagi yang mengelilingi jalan lingkar aspal luar Stadion Sultan Agung (SSA) Bantul. Ramai kuliner, jajan tradisional, dan olahraga pagi. Buka Minggu 06.00–11.30 WIB.",
    },
  });
}

/**
 * Memperbarui foto 66 booth contoh & produknya yang masih memakai 6 foto generik lama
 * ke 17 foto beragam sesuai jenis dagangan. Foto kustom pedagang/admin tidak pernah disentuh.
 */
export async function syncSampleStandImages(prisma: PrismaClient): Promise<number> {
  const sampleStands = await prisma.stand.findMany({
    where: {
      code: { in: Object.keys(CANONICAL_SAMPLE_STAND_IMAGES) },
      OR: [{ isSample: true }, { code: "SM-B012" }],
    },
    select: {
      id: true,
      code: true,
      image: true,
      products: { select: { id: true, name: true, image: true } },
    },
  });

  let updatedCount = 0;
  for (const stand of sampleStands) {
    const targetStandImg = CANONICAL_SAMPLE_STAND_IMAGES[stand.code];
    if (!targetStandImg) continue;

    if (LEGACY_GENERIC_IMAGES.has(stand.image) && stand.image !== targetStandImg) {
      await prisma.stand.update({
        where: { id: stand.id },
        data: { image: targetStandImg },
      });
      updatedCount++;
    }

    const effectiveStandImg = LEGACY_GENERIC_IMAGES.has(stand.image)
      ? targetStandImg
      : stand.image;

    for (const prod of stand.products) {
      if (!LEGACY_GENERIC_IMAGES.has(prod.image)) continue;
      const targetProdImg = resolveSampleProductImage(prod.name, effectiveStandImg);
      if (targetProdImg !== prod.image) {
        await prisma.product.update({
          where: { id: prod.id },
          data: { image: targetProdImg },
        });
        updatedCount++;
      }
    }
  }

  return updatedCount;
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
        openDays: true,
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
