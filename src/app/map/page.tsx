import type { Metadata } from "next";
import { ensureSeeded, prisma } from "@/lib/db";
import { getSessionUser } from "@/lib/auth";

export const metadata: Metadata = {
  title: "Peta Zona & Rute Jalan Kaki 6 Kawasan Sunmor Jogja",
  description:
    "Peta interaktif koridor jalan Sunmor UGM, Stadion Maguwoharjo, SSA Bantul, Sudirman, Malioboro, dan Denggung lengkap dengan rute jalan kaki dan mode multi-stop.",
};
import { computeStandStatus } from "@/lib/stand-status";
import { isLocationActive, isZoneActive, isCategoryActive } from "@/lib/stand-visibility";
import { isValidCoord } from "@/lib/validators";
import { Shell } from "@/components/Shell";
import { MapExplorerClient } from "@/components/MapExplorerClient";
import type { LatLng } from "@/lib/sunmor-graph";

export const dynamic = "force-dynamic";

export default async function MapPage({
  searchParams,
}: {
  searchParams: Promise<{
    stand?: string;
    location?: string;
    stops?: string;
    lat?: string;
    lng?: string;
    quest?: string;
  }>;
}) {
  const { stand, location, stops, lat, lng, quest } = await searchParams;
  await ensureSeeded();
  // Mode Quest di peta hanya untuk akun yang login; tamu tetap mendapat rutenya
  const questMode = quest === "1" && Boolean(await getSessionUser());

  const initialStopCodes = stops
    ? stops
        .split(",")
        .map((c) => c.trim().toUpperCase())
        .filter(Boolean)
        .slice(0, 4)
    : [];

  const parsedLat = lat ? Number(lat) : NaN;
  const parsedLng = lng ? Number(lng) : NaN;
  const initialUserPosition: [number, number] | null =
    isValidCoord(parsedLat, parsedLng) ? [parsedLat, parsedLng] : null;

  const [boundaries, locations, zones, stands, categories] = await Promise.all([
    prisma.mapBoundary.findMany({ orderBy: { updatedAt: "desc" }, take: 1 }),
    prisma.location.findMany({ orderBy: { createdAt: "asc" } }),
    prisma.zone.findMany({ orderBy: { code: "asc" } }),
    prisma.stand.findMany({
      where: { isVerified: true },
      include: {
        category: true,
        zone: true,
        location: true,
        products: {
          select: {
            id: true,
            name: true,
            price: true,
            stockQty: true,
            stockStatus: true,
          },
          orderBy: { price: "asc" },
        },
      },
      orderBy: { code: "asc" },
    }),
    prisma.category.findMany({ orderBy: { name: "asc" } }),
  ]);

  let boundaryPolygon: LatLng[] = [];
  if (boundaries[0]?.polygonJson) {
    try {
      boundaryPolygon = JSON.parse(boundaries[0].polygonJson) as LatLng[];
    } catch {
      boundaryPolygon = [];
    }
  }

  const activeCategories = categories.filter(isCategoryActive);
  const activeLocations = locations.filter(isLocationActive);
  const activeLocationIds = new Set(activeLocations.map((l) => l.id));
  const activeZones = zones.filter(
    (z) => isZoneActive(z) && (!z.locationId || activeLocationIds.has(z.locationId))
  );
  const activeStands = stands.filter(
    (s) =>
      isLocationActive(s.location) &&
      isZoneActive(s.zone) &&
      isCategoryActive(s.category)
  );

  const enrichedStands = activeStands.map((s) => ({
    ...s,
    computedStatus: computeStandStatus(s),
    minPrice:
      s.products.length > 0
        ? Math.min(...s.products.map((p) => p.price))
        : null,
    availableCount: s.products.filter((p) => p.stockStatus !== "SOLD_OUT")
      .length,
  }));

  return (
    <Shell hideFooter>
      <MapExplorerClient
        boundaryPolygon={boundaryPolygon}
        locations={activeLocations}
        zones={activeZones}
        stands={enrichedStands}
        categories={activeCategories}
        initialStandCode={stand ?? null}
        initialLocationSlug={location ?? null}
        initialStopCodes={initialStopCodes}
        initialUserPosition={initialUserPosition}
        questMode={questMode}
      />
    </Shell>
  );
}
