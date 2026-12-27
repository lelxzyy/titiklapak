import { NextResponse } from "next/server";
import { ensureSeeded, prisma } from "@/lib/db";
import { requireRole } from "@/lib/auth";
import { computeStandStatus } from "@/lib/stand-status";

export async function GET(req: Request) {
  try {
    await ensureSeeded();
    const { searchParams } = new URL(req.url);
    const q = (searchParams.get("q") ?? "").trim().toLowerCase();
    const category = (searchParams.get("category") ?? "").trim().toLowerCase();
    const zone = (searchParams.get("zone") ?? "").trim().toUpperCase();
    const locationSlug = (searchParams.get("location") ?? "").trim().toLowerCase();
    const status = (searchParams.get("status") ?? "").trim().toUpperCase();
    const featured = searchParams.get("featured");
    const openNow = searchParams.get("openNow");
    const mine = searchParams.get("mine");

    let merchantIdFilter: string | undefined;
    if (mine === "true") {
      const user = await requireRole(["MERCHANT", "ADMIN"]);
      if (!user) {
        return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
      }
      if (user.role === "MERCHANT") {
        merchantIdFilter = user.id;
      }
    }

    const stands = await prisma.stand.findMany({
      where: {
        ...(merchantIdFilter ? { merchantId: merchantIdFilter } : {}),
        ...(featured === "true" ? { isFeatured: true } : {}),
        ...(category && category !== "all"
          ? { category: { slug: category } }
          : {}),
        ...(zone && zone !== "ALL" ? { zone: { code: zone } } : {}),
        ...(locationSlug && locationSlug !== "all"
          ? { location: { slug: locationSlug } }
          : {}),
      },
      include: {
        category: true,
        zone: true,
        location: true,
        products: {
          orderBy: { price: "asc" },
        },
      },
      orderBy: [{ isFeatured: "desc" }, { code: "asc" }],
    });

    const enriched = stands
      .map((s) => {
        const computedStatus = computeStandStatus(s);
        const minPrice =
          s.products.length > 0
            ? Math.min(...s.products.map((p) => p.price))
            : null;
        const availableCount = s.products.filter(
          (p) => p.stockStatus !== "SOLD_OUT"
        ).length;
        return {
          ...s,
          computedStatus,
          minPrice,
          availableCount,
        };
      })
      .filter((s) => {
        if (openNow === "true" && !s.computedStatus.isOpenNow) return false;
        if (status && status !== "ALL" && s.computedStatus.status !== status) {
          return false;
        }
        if (q) {
          const hay = [
            s.code,
            s.name,
            s.ownerName,
            s.description,
            s.category.name,
            s.zone.name,
            ...s.products.map((p) => p.name),
          ]
            .join(" ")
            .toLowerCase();
          if (!hay.includes(q)) return false;
        }
        return true;
      });

    return NextResponse.json({ stands: enriched });
  } catch (err) {
    console.error("GET /api/stands error:", err);
    return NextResponse.json(
      { error: "Failed to load stands." },
      { status: 500 }
    );
  }
}

export async function POST(req: Request) {
  try {
    const user = await requireRole(["MERCHANT", "ADMIN"]);
    if (!user) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const body = await req.json();
    const code = String(body.code ?? "")
      .trim()
      .toUpperCase();
    const name = String(body.name ?? "").trim();
    const ownerName = String(body.ownerName ?? user.name).trim();
    const description = String(body.description ?? "").trim();
    const image = String(body.image ?? "/images/bakso-bakar.jpg").trim();
    const categoryId = String(body.categoryId ?? "").trim();
    const zoneId = String(body.zoneId ?? "").trim();
    const zoneObj = zoneId
      ? await prisma.zone.findUnique({ where: { id: zoneId } })
      : null;
    const locationId = body.locationId
      ? String(body.locationId).trim()
      : zoneObj?.locationId ?? null;
    const rawLat = body.lat !== undefined ? Number(body.lat) : zoneObj?.centerLat ?? -7.7705;
    const rawLng = body.lng !== undefined ? Number(body.lng) : zoneObj?.centerLng ?? 110.3837;
    const lat = Number.isFinite(rawLat) ? rawLat : -7.7705;
    const lng = Number.isFinite(rawLng) ? rawLng : 110.3837;
    const openDays = String(body.openDays ?? "Sunday").trim();
    const openTime = String(body.openTime ?? "06:00").trim();
    const closeTime = String(body.closeTime ?? "11:30").trim();

    if (!code || !name || !categoryId || !zoneId) {
      return NextResponse.json(
        { error: "Stand code, name, category, and zone are required." },
        { status: 400 }
      );
    }

    if (!/^[A-Z0-9-]{3,16}$/.test(code)) {
      return NextResponse.json(
        {
          error:
            "Kode stand hanya boleh berisi huruf, angka, dan tanda hubung (3–16 karakter, mis. SM-B099).",
        },
        { status: 400 }
      );
    }

    const exists = await prisma.stand.findUnique({ where: { code } });
    if (exists) {
      return NextResponse.json(
        { error: `Stand code ${code} already exists.` },
        { status: 409 }
      );
    }

    const created = await prisma.stand.create({
      data: {
        code,
        name,
        ownerName,
        description: description || "UMKM lokal pilihan di kawasan Sunmor Jogja.",
        image,
        categoryId,
        zoneId,
        ...(locationId ? { locationId } : {}),
        merchantId: user.role === "MERCHANT" ? user.id : body.merchantId || user.id,
        lat,
        lng,
        openDays,
        openTime,
        closeTime,
        manualStatus: "OPEN",
        statusNote: "Baru terdaftar di Titik Lapak.",
        statusUpdatedAt: new Date(),
        isFeatured: user.role === "ADMIN" ? Boolean(body.isFeatured) : false,
        isVerified: user.role === "ADMIN" ? true : user.isVerified,
      },
      include: { category: true, zone: true, products: true },
    });

    return NextResponse.json(
      { stand: { ...created, computedStatus: computeStandStatus(created) } },
      { status: 201 }
    );
  } catch (err) {
    console.error("POST /api/stands error:", err);
    return NextResponse.json(
      { error: "Failed to create stand." },
      { status: 500 }
    );
  }
}
