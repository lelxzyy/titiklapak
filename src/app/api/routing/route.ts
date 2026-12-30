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
import { isValidCoord } from "@/lib/validators";

function isInsideSunmorCore([lat, lng]: LatLng): boolean {
  return lat >= -7.775 && lat <= -7.766 && lng >= 110.38 && lng <= 110.389;
}

export async function GET(req: Request) {
  const rateKey = `route:${getClientIp(req)}`;
  if (isRateLimited(rateKey, 45)) {
    return NextResponse.json(
      { error: "Terlalu banyak permintaan rute. Tunggu sebentar ya." },
      { status: 429, headers: { "Retry-After": "60" } }
    );
  }
  recordRateLimitHit(rateKey, 60_000);

  const { searchParams } = new URL(req.url);
  const rawFromLat = searchParams.get("fromLat");
  const rawFromLng = searchParams.get("fromLng");
  const rawToLat = searchParams.get("toLat");
  const rawToLng = searchParams.get("toLng");

  if (!rawFromLat || !rawFromLng || !rawToLat || !rawToLng) {
    return NextResponse.json(
      { error: "Koordinat asal dan tujuan wajib diisi." },
      { status: 400 }
    );
  }

  const fromLat = Number(rawFromLat);
  const fromLng = Number(rawFromLng);
  const toLat = Number(rawToLat);
  const toLng = Number(rawToLng);

  if (!isValidCoord(fromLat, fromLng) || !isValidCoord(toLat, toLng)) {
    return NextResponse.json(
      { error: "Koordinat rute tidak valid." },
      { status: 400 }
    );
  }

  const from: LatLng = [fromLat, fromLng];
  const to: LatLng = [toLat, toLng];
  const straightMeters = distanceMeters(from, to);

  // Gunakan graf koridor jalan kaki Sunmor UGM (Lingkar Timur + Jl. Wirata Utara)
  if (isInsideSunmorCore(from) && isInsideSunmorCore(to) && straightMeters <= 1200) {
    const walkway = findWalkwayRoute(from, to);
    return NextResponse.json({
      coordinates: walkway.coordinates,
      distanceMeters: walkway.distanceMeters,
      durationSeconds: walkway.durationSeconds,
      source: "sunmor-walkway-graph",
    });
  }

  // Untuk kawasan Sunmor lainnya, gunakan OSRM foot router dengan timeout aman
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
    // Fallback mulus bila OSRM tidak terjangkau
  }

  const fallbackDist = Math.round(straightMeters);
  return NextResponse.json({
    coordinates: [from, to],
    distanceMeters: fallbackDist,
    durationSeconds: Math.max(15, Math.round(fallbackDist / 1.25)),
    source: "direct-foot-fallback",
  });
}
