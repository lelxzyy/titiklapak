import { NextResponse } from "next/server";
import {
  distanceMeters,
  findWalkwayRoute,
  type LatLng,
} from "@/lib/sunmor-graph";

function isInsideSunmorCore([lat, lng]: LatLng): boolean {
  return lat >= -7.775 && lat <= -7.766 && lng >= 110.38 && lng <= 110.389;
}

export async function GET(req: Request) {
  const { searchParams } = new URL(req.url);
  const fromLat = Number(searchParams.get("fromLat"));
  const fromLng = Number(searchParams.get("fromLng"));
  const toLat = Number(searchParams.get("toLat"));
  const toLng = Number(searchParams.get("toLng"));

  if (
    [fromLat, fromLng, toLat, toLng].some((n) => Number.isNaN(n) || n === 0)
  ) {
    return NextResponse.json(
      { error: "Valid fromLat, fromLng, toLat, toLng are required." },
      { status: 400 }
    );
  }

  const from: LatLng = [fromLat, fromLng];
  const to: LatLng = [toLat, toLng];
  const straightMeters = distanceMeters(from, to);

  // Use dedicated Sunmor UGM pedestrian walkway graph (Lingkar Timur + Jl. Wirata Utara)
  if (isInsideSunmorCore(from) && isInsideSunmorCore(to) && straightMeters <= 1200) {
    const walkway = findWalkwayRoute(from, to);
    return NextResponse.json({
      coordinates: walkway.coordinates,
      distanceMeters: walkway.distanceMeters,
      durationSeconds: walkway.durationSeconds,
      source: "sunmor-walkway-graph",
    });
  }

  // For other Sunmor & CFD locations (Maguwoharjo, SSA Bantul, CFD Sudirman, Malioboro, Denggung), query OSRM foot router
  try {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 2500);
    const url = `https://router.project-osrm.org/route/v1/foot/${fromLng},${fromLat};${toLng},${toLat}?overview=full&geometries=geojson`;
    const res = await fetch(url, { signal: controller.signal });
    clearTimeout(timeout);

    if (res.ok) {
      const data = await res.json();
      const route = data?.routes?.[0];
      if (route?.geometry?.coordinates?.length >= 2) {
        const coords: LatLng[] = route.geometry.coordinates.map(
          ([lng, lat]: [number, number]) => [lat, lng]
        );
        return NextResponse.json({
          coordinates: coords,
          distanceMeters: Math.round(route.distance),
          durationSeconds: Math.max(20, Math.round(route.distance / 1.25)),
          source: "osrm-foot",
        });
      }
    }
  } catch {
    // Fall back gracefully if OSRM is unreachable
  }

  const fallbackDist = Math.round(straightMeters);
  return NextResponse.json({
    coordinates: [from, to],
    distanceMeters: fallbackDist,
    durationSeconds: Math.max(15, Math.round(fallbackDist / 1.25)),
    source: "direct-foot-fallback",
  });
}
