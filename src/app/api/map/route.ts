import { NextResponse } from "next/server";
import { ensureSeeded, prisma } from "@/lib/db";
import { computeStandStatus } from "@/lib/stand-status";
import { isLocationActive, isZoneActive, isCategoryActive } from "@/lib/stand-visibility";

export async function GET(req: Request) {
  try {
    await ensureSeeded();
    const { searchParams } = new URL(req.url);
    const locationSlug = (searchParams.get("location") ?? "").trim().toLowerCase();

    const [boundaries, locations, zones, stands] = await Promise.all([
      prisma.mapBoundary.findMany({ orderBy: { updatedAt: "desc" }, take: 1 }),
      prisma.location.findMany({ orderBy: { createdAt: "asc" } }),
      prisma.zone.findMany({
        where:
          locationSlug && locationSlug !== "all"
            ? { location: { slug: locationSlug } }
            : undefined,
        include: { location: true },
        orderBy: { code: "asc" },
      }),
      prisma.stand.findMany({
        where: {
          isVerified: true,
          ...(locationSlug && locationSlug !== "all"
            ? { location: { slug: locationSlug } }
            : {}),
        },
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
    ]);

    const activeLocations = locations.filter(isLocationActive);
    const activeLocationIds = new Set(activeLocations.map((l) => l.id));
    const activeZones = zones.filter(
      (z) =>
        isZoneActive(z) &&
        isLocationActive(z.location) &&
        (!z.locationId || activeLocationIds.has(z.locationId))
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

    return NextResponse.json({
      boundary: boundaries[0] ?? null,
      locations: activeLocations,
      zones: activeZones,
      stands: enrichedStands,
    });
  } catch (err) {
    console.error("GET /api/map error:", err);
    return NextResponse.json(
      { error: "Failed to load map data." },
      { status: 500 }
    );
  }
}
