import { NextResponse } from "next/server";
import { ensureSeeded, prisma } from "@/lib/db";
import { computeStandStatus } from "@/lib/stand-status";

export async function GET() {
  try {
    await ensureSeeded();
    const [boundaries, zones, stands] = await Promise.all([
      prisma.mapBoundary.findMany({ orderBy: { updatedAt: "desc" }, take: 1 }),
      prisma.zone.findMany({ orderBy: { code: "asc" } }),
      prisma.stand.findMany({
        include: {
          category: true,
          zone: true,
          products: { orderBy: { price: "asc" } },
        },
        orderBy: { code: "asc" },
      }),
    ]);

    const enrichedStands = stands.map((s) => ({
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
      zones,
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
