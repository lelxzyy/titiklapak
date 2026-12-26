import { NextResponse } from "next/server";
import {
  distanceMeters,
  findWalkwayRoute,
  type LatLng,
} from "@/lib/sunmor-graph";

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
    const body = await req.json();
    const from = body.from as LatLng | undefined;
    const rawStops = (body.stops ?? []) as StopInput[];

    if (
      !Array.isArray(from) ||
      from.length !== 2 ||
      Number.isNaN(Number(from[0])) ||
      Number.isNaN(Number(from[1]))
    ) {
      return NextResponse.json(
        { error: "Valid starting position [lat, lng] is required." },
        { status: 400 }
      );
    }

    if (!Array.isArray(rawStops) || rawStops.length < 2 || rawStops.length > 6) {
      return NextResponse.json(
        { error: "Pilih antara 2 sampai 4 lapak untuk Titik Rute Jajan." },
        { status: 400 }
      );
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
