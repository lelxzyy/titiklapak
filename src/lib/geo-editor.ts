import type { LatLng } from "./sunmor-graph";
import { pointInPolygon } from "./sunmor-graph";

const METERS_PER_DEG_LAT = 111_320;

export function roundCoord(value: number, decimals = 6): number {
  const factor = 10 ** decimals;
  return Math.round(value * factor) / factor;
}

export function isValidLatLngTuple(pt: unknown): pt is LatLng {
  if (!Array.isArray(pt) || pt.length < 2) return false;
  const lat = Number(pt[0]);
  const lng = Number(pt[1]);
  return (
    Number.isFinite(lat) &&
    Number.isFinite(lng) &&
    lat >= -90 &&
    lat <= 90 &&
    lng >= -180 &&
    lng <= 180
  );
}

/** Parse raw `polygonJson` safely into a clean `LatLng[]` list. */
export function parsePolygonPoints(raw?: string | null): LatLng[] {
  if (!raw || typeof raw !== "string") return [];
  try {
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    const pts: LatLng[] = [];
    for (const item of parsed) {
      if (isValidLatLngTuple(item)) {
        pts.push([roundCoord(Number(item[0])), roundCoord(Number(item[1]))]);
      }
    }
    return pts;
  } catch {
    return [];
  }
}

/** Serialize polygon points cleanly with 6-decimal precision. */
export function formatPolygonJson(points: LatLng[]): string {
  const rounded = points.map(([lat, lng]) => [
    roundCoord(lat),
    roundCoord(lng),
  ]);
  return JSON.stringify(rounded);
}

/** Local equirectangular projection (meters) around a reference coordinate. */
function toLocalMeters(
  pt: LatLng,
  originLat: number,
  originLng: number,
  cosLat: number
): [number, number] {
  const x = (pt[1] - originLng) * METERS_PER_DEG_LAT * cosLat;
  const y = (pt[0] - originLat) * METERS_PER_DEG_LAT;
  return [x, y];
}

function fromLocalMeters(
  xy: [number, number],
  originLat: number,
  originLng: number,
  cosLat: number
): LatLng {
  const lat = originLat + xy[1] / METERS_PER_DEG_LAT;
  const lng = originLng + xy[0] / (METERS_PER_DEG_LAT * Math.max(cosLat, 1e-6));
  return [roundCoord(lat), roundCoord(lng)];
}

/**
 * Compute area-weighted polygon centroid (shoelace formula),
 * falling back to arithmetic mean if points are collinear or < 3.
 */
export function computePolygonCentroid(points: LatLng[]): LatLng | null {
  if (points.length === 0) return null;
  if (points.length < 3) {
    const avgLat = points.reduce((s, p) => s + p[0], 0) / points.length;
    const avgLng = points.reduce((s, p) => s + p[1], 0) / points.length;
    return [roundCoord(avgLat), roundCoord(avgLng)];
  }

  const originLat = points.reduce((s, p) => s + p[0], 0) / points.length;
  const originLng = points.reduce((s, p) => s + p[1], 0) / points.length;
  const cosLat = Math.cos((originLat * Math.PI) / 180);
  const local = points.map((p) =>
    toLocalMeters(p, originLat, originLng, cosLat)
  );

  let doubleArea = 0;
  let cx = 0;
  let cy = 0;
  for (let i = 0; i < local.length; i++) {
    const [x0, y0] = local[i];
    const [x1, y1] = local[(i + 1) % local.length];
    const cross = x0 * y1 - x1 * y0;
    doubleArea += cross;
    cx += (x0 + x1) * cross;
    cy += (y0 + y1) * cross;
  }

  if (Math.abs(doubleArea) < 1e-3) {
    return [roundCoord(originLat), roundCoord(originLng)];
  }

  const areaFactor = 3 * doubleArea;
  return fromLocalMeters(
    [cx / areaFactor, cy / areaFactor],
    originLat,
    originLng,
    cosLat
  );
}

/** Compute approximate polygon area in square meters (shoelace in local meters). */
export function computePolygonAreaSqm(points: LatLng[]): number {
  if (points.length < 3) return 0;
  const originLat = points.reduce((s, p) => s + p[0], 0) / points.length;
  const originLng = points.reduce((s, p) => s + p[1], 0) / points.length;
  const cosLat = Math.cos((originLat * Math.PI) / 180);
  const local = points.map((p) =>
    toLocalMeters(p, originLat, originLng, cosLat)
  );

  let doubleArea = 0;
  for (let i = 0; i < local.length; i++) {
    const [x0, y0] = local[i];
    const [x1, y1] = local[(i + 1) % local.length];
    doubleArea += x0 * y1 - x1 * y0;
  }
  return Math.round(Math.abs(doubleArea) / 2);
}

/** Build a clean square polygon centered at `(lat, lng)` with given half-size in meters. */
export function buildSquarePolygon(
  lat: number,
  lng: number,
  halfSizeMeters = 45
): LatLng[] {
  const clamped = Math.max(5, Math.min(2000, halfSizeMeters));
  const cosLat = Math.max(Math.cos((lat * Math.PI) / 180), 0.01);
  const dLat = clamped / METERS_PER_DEG_LAT;
  const dLng = clamped / (METERS_PER_DEG_LAT * cosLat);
  return [
    [roundCoord(lat - dLat), roundCoord(lng - dLng)],
    [roundCoord(lat - dLat), roundCoord(lng + dLng)],
    [roundCoord(lat + dLat), roundCoord(lng + dLng)],
    [roundCoord(lat + dLat), roundCoord(lng - dLng)],
  ];
}

/**
 * Convert a road centerline polyline (`>= 2` points) and corridor total width in meters
 * into a closed polygon tracing both sides of the street (supports curves, L-turns, and U-turns
 * using miter-clamped bevel joins so sharp corners never produce spikes).
 */
export function buildCorridorPolygon(
  centerline: LatLng[],
  widthMeters: number
): LatLng[] {
  if (centerline.length < 2) return [];
  const halfWidth = Math.max(2, Math.min(200, widthMeters / 2));

  // Filter consecutive duplicate points (< 0.5m)
  const originLat =
    centerline.reduce((s, p) => s + p[0], 0) / centerline.length;
  const originLng =
    centerline.reduce((s, p) => s + p[1], 0) / centerline.length;
  const cosLat = Math.max(Math.cos((originLat * Math.PI) / 180), 0.01);

  const localPts: Array<[number, number]> = [];
  for (const pt of centerline) {
    const xy = toLocalMeters(pt, originLat, originLng, cosLat);
    if (localPts.length === 0) {
      localPts.push(xy);
    } else {
      const prev = localPts[localPts.length - 1];
      if (Math.hypot(xy[0] - prev[0], xy[1] - prev[1]) >= 0.5) {
        localPts.push(xy);
      }
    }
  }
  if (localPts.length < 2) return [];

  // Unit left-normals for each segment
  const segNormals: Array<[number, number]> = [];
  for (let i = 0; i < localPts.length - 1; i++) {
    const dx = localPts[i + 1][0] - localPts[i][0];
    const dy = localPts[i + 1][1] - localPts[i][1];
    const len = Math.hypot(dx, dy) || 1;
    // Left perpendicular normal (-dy, dx) / len
    segNormals.push([-dy / len, dx / len]);
  }

  const leftSide: Array<[number, number]> = [];
  const rightSide: Array<[number, number]> = [];
  const MAX_MITER = 2.2;

  for (let i = 0; i < localPts.length; i++) {
    const [px, py] = localPts[i];
    if (i === 0) {
      const [nx, ny] = segNormals[0];
      leftSide.push([px + nx * halfWidth, py + ny * halfWidth]);
      rightSide.push([px - nx * halfWidth, py - ny * halfWidth]);
      continue;
    }
    if (i === localPts.length - 1) {
      const [nx, ny] = segNormals[segNormals.length - 1];
      leftSide.push([px + nx * halfWidth, py + ny * halfWidth]);
      rightSide.push([px - nx * halfWidth, py - ny * halfWidth]);
      continue;
    }

    const [n1x, n1y] = segNormals[i - 1];
    const [n2x, n2y] = segNormals[i];
    const bx = n1x + n2x;
    const by = n1y + n2y;
    const bLen = Math.hypot(bx, by);

    if (bLen < 0.25) {
      // Near 180-degree U-turn: bevel cleanly with both segment normals
      leftSide.push([px + n1x * halfWidth, py + n1y * halfWidth]);
      leftSide.push([px + n2x * halfWidth, py + n2y * halfWidth]);
      rightSide.push([px - n1x * halfWidth, py - n1y * halfWidth]);
      rightSide.push([px - n2x * halfWidth, py - n2y * halfWidth]);
      continue;
    }

    const mx = bx / bLen;
    const my = by / bLen;
    const dot = mx * n1x + my * n1y;
    const miterScale =
      dot > 0.15 ? Math.min(1 / dot, MAX_MITER) : MAX_MITER;
    const offset = halfWidth * miterScale;

    leftSide.push([px + mx * offset, py + my * offset]);
    rightSide.push([px - mx * offset, py - my * offset]);
  }

  const closedLocal = [...leftSide, ...rightSide.reverse()];
  return closedLocal.map((xy) =>
    fromLocalMeters(xy, originLat, originLng, cosLat)
  );
}

/** Strict 2D segment intersection test (excludes mere shared endpoints). */
function segmentsIntersect(
  a1: LatLng,
  a2: LatLng,
  b1: LatLng,
  b2: LatLng
): boolean {
  const cross = (o: LatLng, p: LatLng, q: LatLng) =>
    (p[0] - o[0]) * (q[1] - o[1]) - (p[1] - o[1]) * (q[0] - o[0]);

  const d1 = cross(b1, b2, a1);
  const d2 = cross(b1, b2, a2);
  const d3 = cross(a1, a2, b1);
  const d4 = cross(a1, a2, b2);

  if (
    ((d1 > 0 && d2 < 0) || (d1 < 0 && d2 > 0)) &&
    ((d3 > 0 && d4 < 0) || (d3 < 0 && d4 > 0))
  ) {
    return true;
  }
  return false;
}

function boundingBox(poly: LatLng[]): [number, number, number, number] {
  let minLat = Infinity;
  let maxLat = -Infinity;
  let minLng = Infinity;
  let maxLng = -Infinity;
  for (const [lat, lng] of poly) {
    if (lat < minLat) minLat = lat;
    if (lat > maxLat) maxLat = lat;
    if (lng < minLng) minLng = lng;
    if (lng > maxLng) maxLng = lng;
  }
  return [minLat, maxLat, minLng, maxLng];
}

/**
 * Check whether two polygons overlap in interior area (bounding-box precheck,
 * strict edge crossings, or vertex/centroid containment).
 */
export function polygonsOverlap(polyA: LatLng[], polyB: LatLng[]): boolean {
  if (polyA.length < 3 || polyB.length < 3) return false;
  const [aMinLat, aMaxLat, aMinLng, aMaxLng] = boundingBox(polyA);
  const [bMinLat, bMaxLat, bMinLng, bMaxLng] = boundingBox(polyB);
  if (
    aMaxLat < bMinLat ||
    bMaxLat < aMinLat ||
    aMaxLng < bMinLng ||
    bMaxLng < aMinLng
  ) {
    return false;
  }

  // Strict edge-to-edge crossing
  for (let i = 0; i < polyA.length; i++) {
    const a1 = polyA[i];
    const a2 = polyA[(i + 1) % polyA.length];
    for (let j = 0; j < polyB.length; j++) {
      const b1 = polyB[j];
      const b2 = polyB[(j + 1) % polyB.length];
      if (segmentsIntersect(a1, a2, b1, b2)) return true;
    }
  }

  // Any vertex of A strictly inside B or vice versa
  for (const pt of polyA) {
    if (pointInPolygon(pt, polyB)) return true;
  }
  for (const pt of polyB) {
    if (pointInPolygon(pt, polyA)) return true;
  }

  // Centroid check for identical/concentric polygons
  const cA = computePolygonCentroid(polyA);
  if (cA && pointInPolygon(cA, polyB)) return true;
  const cB = computePolygonCentroid(polyB);
  if (cB && pointInPolygon(cB, polyA)) return true;

  return false;
}

/**
 * Suggest a clean next zone code for a location, e.g.:
 * - Sunmor UGM with ZONA-A..D -> ZONA-E
 * - Maguwoharjo with MGW-A..B -> MGW-C
 * - New "Pasar Kranggan" with no zones -> PK-A (or KRG-A)
 */
export function suggestNextZoneCode(
  locationNameOrSlug: string,
  existingLocationZoneCodes: string[],
  allExistingCodes: string[] = existingLocationZoneCodes
): string {
  const taken = new Set(allExistingCodes.map((c) => c.trim().toUpperCase()));

  // Infer prefix from existing zones in the same location first
  let prefix = "";
  for (const code of existingLocationZoneCodes) {
    const m = code.trim().toUpperCase().match(/^([A-Z0-9]+)-[A-Z0-9]+$/);
    if (m) {
      prefix = m[1];
      break;
    }
  }

  if (!prefix) {
    const cleaned = locationNameOrSlug
      .toUpperCase()
      .replace(/[^A-Z0-9\s-]/g, " ")
      .replace(/[-_]+/g, " ")
      .trim();
    const stopWords = new Set(["SUNMOR", "CFD", "PASAR", "STADION", "KAWASAN", "DI", "YOGYAKARTA", "JOGJA"]);
    const words = cleaned.split(/\s+/).filter(Boolean);
    const meaningful = words.filter((w) => !stopWords.has(w));
    const source = meaningful.length > 0 ? meaningful : words;

    if (source.length >= 2) {
      prefix = source
        .map((w) => w[0])
        .join("")
        .slice(0, 4);
    } else if (source.length === 1) {
      const w = source[0];
      const consonants = w[0] + w.slice(1).replace(/[AEIOU]/g, "");
      prefix = (consonants.length >= 3 ? consonants : w).slice(0, 3);
    } else {
      prefix = "ZONA";
    }
  }

  if (prefix.length < 2) prefix = `${prefix}Z`;

  const letters = "ABCDEFGHIJKLMNOPQRSTUVWXYZ";
  for (let i = 0; i < letters.length; i++) {
    const candidate = `${prefix}-${letters[i]}`;
    if (!taken.has(candidate)) return candidate;
  }
  for (let n = 1; n <= 99; n++) {
    const candidate = `${prefix}-${n}`;
    if (!taken.has(candidate)) return candidate;
  }
  return `${prefix}-NEW`;
}

/** Curated editorial color presets matching TitikLapak palette. */
export const ZONE_COLOR_PRESETS = [
  { hex: "#C7432B", label: "Terakota" },
  { hex: "#17624A", label: "Emerald" },
  { hex: "#F2A81D", label: "Marigold" },
  { hex: "#1D4E89", label: "Biru Laut" },
  { hex: "#8F2D56", label: "Marun" },
  { hex: "#2A7B6F", label: "Toska" },
  { hex: "#B55D1C", label: "Amber" },
  { hex: "#4A3F78", label: "Nila" },
] as const;
