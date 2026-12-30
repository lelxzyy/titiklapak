import { haversineMeters } from "@/lib/validators";

export const QUEST_MISSION_SIZE = 4;

export interface QuestLocationOption {
  id: string;
  slug: string;
  name: string;
  city: string;
  centerLat: number;
  centerLng: number;
}

export interface QuestStandOption {
  code: string;
  name: string;
  image: string;
  categoryName: string;
  categorySlug: string;
  minPrice: number | null;
  lat: number;
  lng: number;
  zoneId: string;
  zoneCode: string;
  zoneName: string;
  locationId: string | null;
  locationSlug: string | null;
  locationName: string | null;
  isOpenNow?: boolean;
  isSample?: boolean | null;
}

export interface NearestLocationResult {
  location: QuestLocationOption;
  distanceMeters: number;
}

/**
 * Mencari kawasan Sunmor/CFD Jogja terdekat dari koordinat GPS pengguna.
 */
export function findNearestLocation(
  userLat: number,
  userLng: number,
  locations: QuestLocationOption[]
): NearestLocationResult | null {
  if (
    !Number.isFinite(userLat) ||
    !Number.isFinite(userLng) ||
    locations.length === 0
  ) {
    return null;
  }

  let best: QuestLocationOption = locations[0];
  let bestDist = Infinity;

  for (const loc of locations) {
    const d = haversineMeters(userLat, userLng, loc.centerLat, loc.centerLng);
    if (d < bestDist) {
      bestDist = d;
      best = loc;
    }
  }

  return {
    location: best,
    distanceMeters: Math.round(bestDist),
  };
}

function shuffleWithRng<T>(items: T[], rng: () => number): T[] {
  const arr = [...items];
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

/**
 * Membuat misi jajan acak berisi `count` stand di dalam 1 kawasan Sunmor terpilih.
 * Memprioritaskan keragaman zona dan kategori (mis. makanan, minuman, camilan, fashion/aksesoris)
 * agar pengalaman jelajah lebih seru dan adil bagi UMKM.
 */
export function generateLocationQuestMission(
  allStands: QuestStandOption[],
  locationSlug: string,
  count = QUEST_MISSION_SIZE,
  rng: () => number = Math.random
): QuestStandOption[] {
  const areaStands = allStands.filter((s) => s.locationSlug === locationSlug);
  // Stempel hanya bisa diklaim saat booth buka, jadi hindari misi yang mustahil selesai
  const openStands = areaStands.filter((s) => s.isOpenNow);
  const pool = openStands.length >= count ? openStands : areaStands;
  if (pool.length <= count) {
    return shuffleWithRng(pool, rng);
  }

  const shuffled = shuffleWithRng(pool, rng);
  const picked: QuestStandOption[] = [];
  const usedCodes = new Set<string>();
  const usedZones = new Set<string>();
  const usedCategories = new Set<string>();

  // Pass 1: pilih stand dengan zona DAN kategori berbeda terlebih dahulu
  for (const stand of shuffled) {
    if (picked.length >= count) break;
    if (!usedZones.has(stand.zoneCode) && !usedCategories.has(stand.categorySlug)) {
      picked.push(stand);
      usedCodes.add(stand.code);
      usedZones.add(stand.zoneCode);
      usedCategories.add(stand.categorySlug);
    }
  }

  // Pass 2: lengkapi dari zona yang belum terwakili
  for (const stand of shuffled) {
    if (picked.length >= count) break;
    if (!usedCodes.has(stand.code) && !usedZones.has(stand.zoneCode)) {
      picked.push(stand);
      usedCodes.add(stand.code);
      usedZones.add(stand.zoneCode);
      usedCategories.add(stand.categorySlug);
    }
  }

  // Pass 3: lengkapi dari kategori yang belum terwakili (berguna untuk kawasan 2 zona)
  for (const stand of shuffled) {
    if (picked.length >= count) break;
    if (!usedCodes.has(stand.code) && !usedCategories.has(stand.categorySlug)) {
      picked.push(stand);
      usedCodes.add(stand.code);
      usedCategories.add(stand.categorySlug);
    }
  }

  // Pass 4: isi sisa slot bila masih kurang
  for (const stand of shuffled) {
    if (picked.length >= count) break;
    if (!usedCodes.has(stand.code)) {
      picked.push(stand);
      usedCodes.add(stand.code);
    }
  }

  return picked;
}

/** Tanggal hari ini di Asia/Jakarta (YYYY-MM-DD) agar pergantian misi tidak bergeser karena UTC. */
export function getTodayMissionDateKey(): string {
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone: "Asia/Jakarta",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(new Date());
  const get = (t: string) => parts.find((p) => p.type === t)?.value ?? "";
  return `${get("year")}-${get("month")}-${get("day")}`;
}
