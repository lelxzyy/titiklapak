import { NextResponse } from "next/server";
import {
  distanceMeters,
  findWalkwayRoute,
  type LatLng,
} from "@/lib/sunmor-graph";
import {
  getClientIp,
  isRateLimited,
  recordRateLimitHit,
} from "@/lib/rate-limit";
import { isValidCoord, parseSafeJsonObject } from "@/lib/validators";

interface StopInput {
  code: string;
  name: string;
  lat: number;
  lng: number;
}

function isInsideSunmorCore([lat, lng]: LatLng): boolean {
  return lat >= -7.775 && lat <= -7.766 && lng >= 110.38 && lng <= 110.389;
}

async function computeLegRoute(
  from: LatLng,
  to: LatLng
): Promise<{
  coordinates: LatLng[];
  distanceMeters: number;
  durationSeconds: number;
}> {
  const straight = distanceMeters(from, to);

  if (isInsideSunmorCore(from) && isInsideSunmorCore(to) && straight <= 1200) {
    return findWalkwayRoute(from, to);
  }

  try {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 2200);
    const url = `https://router.project-osrm.org/route/v1/foot/${from[1]},${from[0]};${to[1]},${to[0]}?overview=full&geometries=geojson`;
    const res = await fetch(url, { signal: controller.signal });
    clearTimeout(timeout);

    if (res.ok) {
      const data = await res.json();
      const route = data?.routes?.[0];
      if (route?.geometry?.coordinates?.length >= 2) {
        const coords: LatLng[] = route.geometry.coordinates.map(
          ([lng, lat]: [number, number]) => [lat, lng]
        );
        const dist = Math.round(route.distance);
        return {
          coordinates: coords,
          distanceMeters: dist,
          durationSeconds: Math.max(20, Math.round(dist / 1.25)),
        };
      }
    }
  } catch {
    // Fall back gracefully
  }

  const dist = Math.round(straight);
  return {
    coordinates: [from, to],
    distanceMeters: dist,
    durationSeconds: Math.max(15, Math.round(dist / 1.25)),
  };
}

function optimizeStopOrder(start: LatLng, stops: StopInput[]): StopInput[] {
  if (stops.length <= 1) return stops;

  const remaining = [...stops];
  const ordered: StopInput[] = [];
  let cursor: LatLng = start;

  while (remaining.length > 0) {
    let bestIdx = 0;
    let bestDist = Infinity;
    for (let i = 0; i < remaining.length; i++) {
      const d = distanceMeters(cursor, [remaining[i].lat, remaining[i].lng]);
      if (d < bestDist) {
        bestDist = d;
        bestIdx = i;
      }
    }
    const next = remaining.splice(bestIdx, 1)[0];
    ordered.push(next);
    cursor = [next.lat, next.lng];
  }

  const totalPathDist = (arr: StopInput[]) => {
    let sum = distanceMeters(start, [arr[0].lat, arr[0].lng]);
    for (let i = 1; i < arr.length; i++) {
      sum += distanceMeters(
        [arr[i - 1].lat, arr[i - 1].lng],
        [arr[i].lat, arr[i].lng]
      );
    }
    return sum;
  };

  let improved = true;
  while (improved) {
    improved = false;
    const currentDist = totalPathDist(ordered);
    for (let i = 0; i < ordered.length - 1; i++) {
      for (let j = i + 1; j < ordered.length; j++) {
        const candidate = [
          ...ordered.slice(0, i),
          ...ordered.slice(i, j + 1).reverse(),
          ...ordered.slice(j + 1),
        ];
        if (totalPathDist(candidate) + 1 < currentDist) {
          ordered.splice(0, ordered.length, ...candidate);
          improved = true;
          break;
        }
      }
      if (improved) break;
    }
  }

  return ordered;
}

export async function POST(req: Request) {
  try {
    const rateKey = `route-multi:${getClientIp(req)}`;
    if (isRateLimited(rateKey, 25)) {
      return NextResponse.json(
        { error: "Terlalu banyak permintaan rute multi-titik. Tunggu sebentar ya." },
        { status: 429, headers: { "Retry-After": "60" } }
      );
    }
    recordRateLimitHit(rateKey, 60_000);

    const parsed = await parseSafeJsonObject(req, 8_192);
    if (!parsed.ok) {
      return NextResponse.json({ error: parsed.error }, { status: parsed.status });
    }
    const body = parsed.data;
    const from = body.from as unknown;
    const rawStopsInput = body.stops as unknown;

    if (
      !Array.isArray(from) ||
      from.length !== 2 ||
      !isValidCoord(Number(from[0]), Number(from[1]))
    ) {
      return NextResponse.json(
        { error: "Posisi awal [lat, lng] tidak valid." },
        { status: 400 }
      );
    }

    if (!Array.isArray(rawStopsInput) || rawStopsInput.length < 2 || rawStopsInput.length > 4) {
      return NextResponse.json(
        { error: "Pilih antara 2 sampai 4 lapak untuk Titik Rute Jajan." },
        { status: 400 }
      );
    }

    const rawStops: StopInput[] = [];
    for (const item of rawStopsInput) {
      if (!item || typeof item !== "object") {
        return NextResponse.json(
          { error: "Data titik berhenti tidak valid." },
          { status: 400 }
        );
      }
      const s = item as Record<string, unknown>;
      const lat = Number(s.lat);
      const lng = Number(s.lng);
      const code = typeof s.code === "string" ? s.code.trim().slice(0, 20) : "";
      const name = typeof s.name === "string" ? s.name.trim().slice(0, 80) : code;
      if (!code || !isValidCoord(lat, lng)) {
        return NextResponse.json(
          { error: "Koordinat atau kode booth pada rute tidak valid." },
          { status: 400 }
        );
      }
      rawStops.push({ code, name, lat, lng });
    }

    // Tolak kombinasi booth lintas kawasan yang terlalu jauh (> 3 km antar-titik) untuk rute jalan kaki
    for (let i = 0; i < rawStops.length; i++) {
      for (let j = i + 1; j < rawStops.length; j++) {
        const pairDist = distanceMeters(
          [rawStops[i].lat, rawStops[i].lng],
          [rawStops[j].lat, rawStops[j].lng]
        );
        if (pairDist > 3000) {
          return NextResponse.json(
            {
              error:
                "Booth yang dipilih berada di kawasan Sunmor yang berbeda. Pilih booth dalam 1 kawasan yang sama untuk rute jalan kaki.",
            },
            { status: 400 }
          );
        }
      }
    }

    const start: LatLng = [Number(from[0]), Number(from[1])];
    const orderedStops = optimizeStopOrder(start, rawStops);

    const allCoords: LatLng[] = [];
    const legs: Array<{
      order: number;
      code: string;
      name: string;
      distanceMeters: number;
      durationSeconds: number;
    }> = [];

    let totalDistanceMeters = 0;
    let totalDurationSeconds = 0;
    let cursor: LatLng = start;

    for (let i = 0; i < orderedStops.length; i++) {
      const stop = orderedStops[i];
      const leg = await computeLegRoute(cursor, [stop.lat, stop.lng]);
      if (allCoords.length === 0) {
        allCoords.push(...leg.coordinates);
      } else {
        allCoords.push(...leg.coordinates.slice(1));
      }
      totalDistanceMeters += leg.distanceMeters;
      totalDurationSeconds += leg.durationSeconds;
      legs.push({
        order: i + 1,
        code: stop.code,
        name: stop.name,
        distanceMeters: leg.distanceMeters,
        durationSeconds: leg.durationSeconds,
      });
      cursor = [stop.lat, stop.lng];
    }

    return NextResponse.json({
      orderedStops,
      legs,
      coordinates: allCoords,
      distanceMeters: totalDistanceMeters,
      durationSeconds: totalDurationSeconds,
    });
  } catch (err) {
    console.error("POST /api/routing/multi error:", err);
    return NextResponse.json(
      { error: "Failed to optimize multi-stop route." },
      { status: 500 }
    );
  }
}
