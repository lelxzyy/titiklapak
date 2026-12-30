import { haversineMeters } from "@/lib/validators";

/**
 * Radius validasi check-in mandiri Pasar Quest.
 * Pengunjung wajib berada tepat di dekat booth (maksimal 15 meter, ideal ≤ 10 meter)
 * agar stempel hanya bisa diklaim saat benar-benar berada di depan stand.
 */
export const MAX_STAMP_RADIUS_METERS = 15;
export const IDEAL_STAMP_RADIUS_METERS = 10;

/**
 * Batas akurasi GPS maksimal (meter).
 * Nilai > 120m menandakan estimasi kasar dari IP/WiFi/tower seluler, bukan kunci GPS asli.
 */
export const MAX_ACCEPTABLE_GPS_ACCURACY_METERS = 120;

export type ProximityFailureCode =
  | "INVALID_COORDS"
  | "LOW_ACCURACY"
  | "TOO_FAR";

export interface StampProximityResult {
  ok: boolean;
  code: "OK" | ProximityFailureCode;
  distanceMeters: number | null;
  withinIdealRadius: boolean;
  maxRadiusMeters: number;
  idealRadiusMeters: number;
  accuracyMeters: number | null;
}

export function validateStampProximity(input: {
  userLat: unknown;
  userLng: unknown;
  standLat: number;
  standLng: number;
  accuracyMeters?: unknown;
}): StampProximityResult {
  const userLat = Number(input.userLat);
  const userLng = Number(input.userLng);

  if (
    !Number.isFinite(userLat) ||
    !Number.isFinite(userLng) ||
    userLat < -90 ||
    userLat > 90 ||
    userLng < -180 ||
    userLng > 180 ||
    (userLat === 0 && userLng === 0)
  ) {
    return {
      ok: false,
      code: "INVALID_COORDS",
      distanceMeters: null,
      withinIdealRadius: false,
      maxRadiusMeters: MAX_STAMP_RADIUS_METERS,
      idealRadiusMeters: IDEAL_STAMP_RADIUS_METERS,
      accuracyMeters: null,
    };
  }

  const rawAcc =
    input.accuracyMeters === undefined || input.accuracyMeters === null
      ? null
      : Number(input.accuracyMeters);
  const accuracyMeters =
    rawAcc !== null && Number.isFinite(rawAcc) && rawAcc >= 0
      ? Math.round(rawAcc)
      : null;

  const rawDistance = haversineMeters(
    userLat,
    userLng,
    input.standLat,
    input.standLng
  );
  const distanceMeters = Math.round(rawDistance * 10) / 10;

  if (
    accuracyMeters !== null &&
    accuracyMeters > MAX_ACCEPTABLE_GPS_ACCURACY_METERS
  ) {
    return {
      ok: false,
      code: "LOW_ACCURACY",
      distanceMeters,
      withinIdealRadius: false,
      maxRadiusMeters: MAX_STAMP_RADIUS_METERS,
      idealRadiusMeters: IDEAL_STAMP_RADIUS_METERS,
      accuracyMeters,
    };
  }

  if (rawDistance > MAX_STAMP_RADIUS_METERS) {
    return {
      ok: false,
      code: "TOO_FAR",
      distanceMeters,
      withinIdealRadius: false,
      maxRadiusMeters: MAX_STAMP_RADIUS_METERS,
      idealRadiusMeters: IDEAL_STAMP_RADIUS_METERS,
      accuracyMeters,
    };
  }

  return {
    ok: true,
    code: "OK",
    distanceMeters,
    withinIdealRadius: rawDistance <= IDEAL_STAMP_RADIUS_METERS,
    maxRadiusMeters: MAX_STAMP_RADIUS_METERS,
    idealRadiusMeters: IDEAL_STAMP_RADIUS_METERS,
    accuracyMeters,
  };
}

export function formatMetersLabel(meters: number): string {
  if (meters >= 1000) {
    return `${(meters / 1000).toFixed(2)} km`;
  }
  if (meters < 100) {
    return `${meters.toFixed(1).replace(/\.0$/, "")} m`;
  }
  return `${Math.round(meters)} m`;
}
