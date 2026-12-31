import { NextResponse } from "next/server";
import { ensureSeeded, prisma } from "@/lib/db";
import { getSessionUser } from "@/lib/auth";
import { computeStandStatus } from "@/lib/stand-status";
import { isLocationActive, isZoneActive, isCategoryActive } from "@/lib/stand-visibility";
import {
  checkPersistentRateLimit,
  hitPersistentRateLimit,
} from "@/lib/rate-limit";
import { isValidObjectId, parseSafeJsonObject } from "@/lib/validators";

export async function GET() {
  try {
    const user = await getSessionUser();
    if (!user) {
      return NextResponse.json({ bookmarks: [], standCodes: [] });
    }

    await ensureSeeded();

    const bookmarks = await prisma.bookmark.findMany({
      where: { userId: user.id, stand: { isVerified: true } },
      include: {
        stand: {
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
        },
      },
      orderBy: { createdAt: "desc" },
    });

    const enriched = bookmarks
      .filter(
        (b) =>
          isLocationActive(b.stand.location) &&
          isZoneActive(b.stand.zone) &&
          isCategoryActive(b.stand.category)
      )
      .map((b) => ({
      id: b.id,
      createdAt: b.createdAt,
      stand: {
        ...b.stand,
        computedStatus: computeStandStatus(b.stand),
        minPrice:
          b.stand.products.length > 0
            ? Math.min(...b.stand.products.map((p) => p.price))
            : null,
        availableCount: b.stand.products.filter(
          (p) => p.stockStatus !== "SOLD_OUT"
        ).length,
      },
    }));

    return NextResponse.json({
      bookmarks: enriched,
      standCodes: enriched.map((b) => b.stand.code),
    });
  } catch (err) {
    console.error("GET /api/bookmarks error:", err);
    return NextResponse.json(
      { error: "Failed to load bookmarks." },
      { status: 500 }
    );
  }
}

export async function POST(req: Request) {
  try {
    const user = await getSessionUser();
    if (!user) {
      return NextResponse.json(
        { error: "Silakan login terlebih dahulu untuk menyimpan stand." },
        { status: 401 }
      );
    }

    const rateKey = `bookmarks:mutate:${user.id}`;
    const rl = await checkPersistentRateLimit(rateKey, 60);
    if (rl.limited) {
      return NextResponse.json(
        { error: "Terlalu banyak permintaan simpan/hapus booth. Coba lagi sebentar." },
        { status: 429, headers: { "Retry-After": String(rl.retryAfterSeconds) } }
      );
    }
    await hitPersistentRateLimit(rateKey, 5 * 60_000, 60);

    await ensureSeeded();

    const parsed = await parseSafeJsonObject(req, 4_096);
    if (!parsed.ok) {
      return NextResponse.json({ error: parsed.error }, { status: parsed.status });
    }
    const body = parsed.data;
    const standCode =
      typeof body.standCode === "string"
        ? body.standCode.trim().toUpperCase()
        : null;
    const standId =
      typeof body.standId === "string" ? body.standId.trim() : null;
    const action =
      typeof body.action === "string"
        ? body.action.trim().toLowerCase()
        : "toggle";

    if (standId && !isValidObjectId(standId)) {
      return NextResponse.json(
        { error: "ID booth tidak valid." },
        { status: 400 }
      );
    }

    const stand = standId
      ? await prisma.stand.findUnique({ where: { id: standId, isVerified: true } })
      : standCode
      ? await prisma.stand.findUnique({ where: { code: standCode, isVerified: true } })
      : null;

    if (!stand) {
      return NextResponse.json(
        { error: "Stand tidak ditemukan." },
        { status: 404 }
      );
    }

    const existing = await prisma.bookmark.findUnique({
      where: {
        userId_standId: {
          userId: user.id,
          standId: stand.id,
        },
      },
    });

    if (existing && (action === "toggle" || action === "remove")) {
      await prisma.bookmark.delete({ where: { id: existing.id } });
      return NextResponse.json({
        bookmarked: false,
        standCode: stand.code,
      });
    }

    if (!existing && (action === "toggle" || action === "add")) {
      await prisma.bookmark.create({
        data: {
          userId: user.id,
          standId: stand.id,
        },
      });
      return NextResponse.json(
        {
          bookmarked: true,
          standCode: stand.code,
        },
        { status: 201 }
      );
    }

    return NextResponse.json({
      bookmarked: Boolean(existing),
      standCode: stand.code,
    });
  } catch (err) {
    console.error("POST /api/bookmarks error:", err);
    return NextResponse.json(
      { error: "Gagal menyimpan bookmark." },
      { status: 500 }
    );
  }
}
