import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { requireRole } from "@/lib/auth";
import { computeStandStatus } from "@/lib/stand-status";

export async function GET() {
  try {
    const user = await requireRole(["ADMIN"]);
    if (!user) {
      return NextResponse.json(
        { error: "Akses ditolak. Khusus Admin." },
        { status: 401 }
      );
    }

    const [stands, products, users, categories, zones, locations, boundary] =
      await Promise.all([
        prisma.stand.findMany({
          select: {
            id: true,
            code: true,
            name: true,
            ownerName: true,
            manualStatus: true,
            statusNote: true,
            statusUpdatedAt: true,
            openDays: true,
            openTime: true,
            closeTime: true,
            isFeatured: true,
            isVerified: true,
            isSample: true,
            visitCount: true,
            lat: true,
            lng: true,
            category: { select: { id: true, name: true, slug: true } },
            zone: { select: { id: true, code: true, name: true } },
            location: { select: { id: true, slug: true, name: true } },
            merchant: {
              select: {
                id: true,
                name: true,
                email: true,
                role: true,
                isVerified: true,
              },
            },
          },
          orderBy: { code: "asc" },
        }),
        prisma.product.findMany({
          select: {
            id: true,
            name: true,
            price: true,
            stockQty: true,
            stockStatus: true,
            stand: { select: { code: true, name: true } },
          },
          orderBy: { createdAt: "desc" },
        }),
        prisma.user.findMany({
          select: {
            id: true,
            name: true,
            email: true,
            role: true,
            phone: true,
            isVerified: true,
            createdAt: true,
            _count: { select: { stands: true } },
          },
          orderBy: { createdAt: "desc" },
        }),
        prisma.category.findMany({
          include: { _count: { select: { stands: true } } },
          orderBy: { name: "asc" },
        }),
        prisma.zone.findMany({
          include: {
            location: { select: { name: true, slug: true } },
            _count: { select: { stands: true } },
          },
          orderBy: { code: "asc" },
        }),
        prisma.location.findMany({
          include: { _count: { select: { stands: true, zones: true } } },
          orderBy: { createdAt: "asc" },
        }),
        prisma.mapBoundary.findFirst(),
      ]);

    const enrichedStands = stands.map((s) => ({
      ...s,
      computedStatus: computeStandStatus(s),
    }));

    const stats = {
      totalStands: stands.length,
      openStands: enrichedStands.filter((s) => s.computedStatus.isOpenNow).length,
      unverifiedStands: stands.filter((s) => !s.isVerified).length,
      totalProducts: products.length,
      soldOutProducts: products.filter((p) => p.stockStatus === "SOLD_OUT").length,
      totalMerchants: users.filter((u) => u.role === "MERCHANT").length,
      // Hanya hitung kunjungan pada booth UMKM nyata (tidak menghitung angka seed data contoh)
      totalVisits: stands
        .filter((s) => !s.isSample)
        .reduce((acc, s) => acc + s.visitCount, 0),
    };

    return NextResponse.json({
      stats,
      stands: enrichedStands,
      products,
      users,
      categories,
      zones,
      locations,
      boundary,
    });
  } catch (err) {
    console.error("GET /api/admin/overview error:", err);
    return NextResponse.json(
      { error: "Gagal memuat ringkasan Admin." },
      { status: 500 }
    );
  }
}
