import { NextResponse } from "next/server";
import {
  distanceMeters,
  findWalkwayRoute,
  type LatLng,
} from "@/lib/sunmor-graph";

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

  // Use our dedicated Sunmor pedestrian walkway graph first for local campus paths,
  // or query OSRM foot router when user starts outside the campus core.
  const walkway = findWalkwayRoute(from, to);

  if (straightMeters > 900) {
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
      // Fall back gracefully to walkway graph
    }
  }

  return NextResponse.json({
    coordinates: walkway.coordinates,
    distanceMeters: walkway.distanceMeters,
    durationSeconds: walkway.durationSeconds,
    source: "sunmor-walkway-graph",
  });
}
