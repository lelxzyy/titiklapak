import { NextResponse } from "next/server";
import { ensureSeeded, prisma } from "@/lib/db";
import { requireRole } from "@/lib/auth";
import { computeStandStatus, parseOpenDays } from "@/lib/stand-status";
import { computeNextStandCode, getZoneCodePrefix } from "@/lib/stand-code";
import { isLocationActive, isZoneActive, isCategoryActive } from "@/lib/stand-visibility";
import { smartSearchStands } from "@/lib/smart-search";
import {
  checkPersistentRateLimit,
  hitPersistentRateLimit,
} from "@/lib/rate-limit";
import {
  asStrictString,
  haversineMeters,
  isSafeImageUrl,
  isValidObjectId,
  parseSafeJsonObject,
  validateOperatingHours,
} from "@/lib/validators";

/** Batas booth per akun pedagang agar katalog tidak bisa dibanjiri. */
const MAX_STANDS_PER_MERCHANT = 3;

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
        ...(mine === "true" ? {} : { isVerified: true }),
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
        products:
          mine === "true"
            ? { orderBy: { price: "asc" } }
            : {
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
      orderBy: [{ isFeatured: "desc" }, { code: "asc" }],
    });

    const visibleStands =
      mine === "true"
        ? stands
        : stands.filter(
            (s) =>
              isLocationActive(s.location) &&
              isZoneActive(s.zone) &&
              isCategoryActive(s.category)
          );

    const baseFiltered = visibleStands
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
        return true;
      });

    const searchRes = q
      ? smartSearchStands(baseFiltered, q)
      : { items: baseFiltered, usedFuzzy: false, suggestedQuery: null };

    return NextResponse.json({
      stands: searchRes.items,
      suggestedQuery: searchRes.suggestedQuery,
      usedFuzzy: searchRes.usedFuzzy,
    });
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
      return NextResponse.json(
        { error: "Silakan masuk terlebih dahulu." },
        { status: 401 }
      );
    }

    const rateKey = `stands:create:${user.id}`;
    const rl = await checkPersistentRateLimit(rateKey, 10);
    if (rl.limited) {
      return NextResponse.json(
        { error: "Terlalu banyak permintaan pembuatan booth. Coba lagi sebentar." },
        { status: 429, headers: { "Retry-After": String(rl.retryAfterSeconds) } }
      );
    }
    await hitPersistentRateLimit(rateKey, 15 * 60_000, 10);

    const parsed = await parseSafeJsonObject(req, 260_000);
    if (!parsed.ok) {
      return NextResponse.json({ error: parsed.error }, { status: parsed.status });
    }
    const body = parsed.data;
    const name = (asStrictString(body.name) ?? "").trim();
    const ownerName = (asStrictString(body.ownerName) ?? user.name).trim();
    const description = (asStrictString(body.description) ?? "").trim();
    const image = (asStrictString(body.image) ?? "/images/bakso-bakar.jpg").trim();
    const categoryId = (asStrictString(body.categoryId) ?? "").trim();
    const zoneId = (asStrictString(body.zoneId) ?? "").trim();

    if (!name || !categoryId || !zoneId) {
      return NextResponse.json(
        { error: "Nama booth, kategori, dan zona wajib diisi." },
        { status: 400 }
      );
    }
    if (!isValidObjectId(categoryId) || !isValidObjectId(zoneId)) {
      return NextResponse.json(
        { error: "ID kategori atau zona tidak valid." },
        { status: 400 }
      );
    }
    if (name.length < 2 || name.length > 80) {
      return NextResponse.json(
        { error: "Nama booth harus 2–80 karakter." },
        { status: 400 }
      );
    }
    if (ownerName.length < 2 || ownerName.length > 80) {
      return NextResponse.json(
        { error: "Nama pemilik harus 2–80 karakter." },
        { status: 400 }
      );
    }
    if (description.length > 600) {
      return NextResponse.json(
        { error: "Deskripsi usaha maksimal 600 karakter." },
        { status: 400 }
      );
    }
    if (!isSafeImageUrl(image)) {
      return NextResponse.json(
        { error: "URL foto booth tidak valid." },
        { status: 400 }
      );
    }

    if (user.role === "MERCHANT") {
      const owned = await prisma.stand.findMany({
        where: { merchantId: user.id },
        select: { isSample: true },
      });
      if (owned.filter((s) => !s.isSample).length >= MAX_STANDS_PER_MERCHANT) {
        const isEn = body.lang === "en";
        return NextResponse.json(
          {
            error: isEn
              ? `Each account can register up to ${MAX_STANDS_PER_MERCHANT} booths.`
              : `Satu akun hanya bisa mendaftarkan maksimal ${MAX_STANDS_PER_MERCHANT} booth.`,
          },
          { status: 403 }
        );
      }
    }

    const [categoryObj, zoneObj] = await Promise.all([
      prisma.category.findUnique({ where: { id: categoryId } }),
      prisma.zone.findUnique({
        where: { id: zoneId },
        include: { location: { select: { isActive: true, name: true } } },
      }),
    ]);
    if (!categoryObj) {
      return NextResponse.json(
        { error: "Kategori tidak ditemukan." },
        { status: 400 }
      );
    }
    if (!isCategoryActive(categoryObj)) {
      return NextResponse.json(
        { error: `Kategori "${categoryObj.name}" sedang dinonaktifkan admin.` },
        { status: 400 }
      );
    }
    if (!zoneObj) {
      return NextResponse.json(
        { error: "Zona kawasan tidak ditemukan." },
        { status: 400 }
      );
    }
    if (zoneObj.location && !isLocationActive(zoneObj.location)) {
      return NextResponse.json(
        {
          error: `Kawasan "${zoneObj.location.name}" sedang dinonaktifkan admin.`,
        },
        { status: 400 }
      );
    }
    if (!isZoneActive(zoneObj)) {
      return NextResponse.json(
        {
          error: `Zona "${zoneObj.code}" sedang dinonaktifkan admin.`,
        },
        { status: 400 }
      );
    }

    let resolvedMerchantId = user.id;
    if (user.role === "ADMIN" && body.merchantId !== undefined) {
      const candidateId = (asStrictString(body.merchantId) ?? "").trim();
      if (!isValidObjectId(candidateId)) {
        return NextResponse.json(
          { error: "ID akun pedagang tidak valid." },
          { status: 400 }
        );
      }
      const merchantObj = await prisma.user.findUnique({
        where: { id: candidateId },
        select: { id: true },
      });
      if (!merchantObj) {
        return NextResponse.json(
          { error: "Akun pedagang tidak ditemukan." },
          { status: 400 }
        );
      }
      resolvedMerchantId = merchantObj.id;
    }

    // Selalu ikuti locationId milik zona yang dipilih agar booth tidak pernah nyasar ke kawasan lain
    const locationId = zoneObj.locationId ?? null;
    const requestedLocationId = asStrictString(body.locationId)?.trim();
    if (
      requestedLocationId &&
      locationId &&
      requestedLocationId !== locationId
    ) {
      return NextResponse.json(
        {
          error:
            "Zona yang dipilih tidak sesuai dengan kawasan Sunmor tersebut.",
        },
        { status: 400 }
      );
    }

    const rawLat =
      body.lat !== undefined ? Number(body.lat) : zoneObj.centerLat ?? -7.7705;
    const rawLng =
      body.lng !== undefined ? Number(body.lng) : zoneObj.centerLng ?? 110.3837;
    let lat = Number.isFinite(rawLat) ? rawLat : zoneObj.centerLat;
    let lng = Number.isFinite(rawLng) ? rawLng : zoneObj.centerLng;
    if (
      haversineMeters(lat, lng, zoneObj.centerLat, zoneObj.centerLng) > 1500
    ) {
      // Jika pin awal masih mengarah ke kawasan lain, otomatis pusatkan ke koridor zona terpilih
      lat = zoneObj.centerLat;
      lng = zoneObj.centerLng;
    }
    const rawOpenDays = (
      body.openDays === undefined
        ? "Sunday"
        : (asStrictString(body.openDays) ?? "")
    ).trim();
    const parsedOpenDays = parseOpenDays(rawOpenDays);
    if (!parsedOpenDays.valid) {
      return NextResponse.json(
        { error: "Pilih minimal satu hari buka yang valid." },
        { status: 400 }
      );
    }
    const openDays = parsedOpenDays.normalized;
    const openTime = (
      body.openTime === undefined ? "06:00" : (asStrictString(body.openTime) ?? "")
    ).trim();
    const closeTime = (
      body.closeTime === undefined
        ? "11:30"
        : (asStrictString(body.closeTime) ?? "")
    ).trim();
    const hoursCheck = validateOperatingHours(openTime, closeTime);
    if (!hoursCheck.valid) {
      return NextResponse.json({ error: hoursCheck.error }, { status: 400 });
    }

    // Auto-generate kode stand unik sesuai zona (tanpa input manual dari pedagang)
    const { prefix } = getZoneCodePrefix(zoneObj.code);
    const samePrefixStands = await prisma.stand.findMany({
      where: { code: { startsWith: prefix } },
      select: { code: true },
    });
    const existingCodes = samePrefixStands.map((s) => s.code);

    let created = null;
    for (let attempt = 0; attempt < 8; attempt++) {
      const generatedCode = computeNextStandCode(
        zoneObj.code,
        existingCodes,
        attempt
      );
      try {
        created = await prisma.stand.create({
          data: {
            code: generatedCode,
            name,
            ownerName,
            description:
              description || "UMKM lokal pilihan di kawasan Sunmor Jogja.",
            image,
            categoryId,
            zoneId,
            ...(locationId ? { locationId } : {}),
            merchantId: resolvedMerchantId,
            lat,
            lng,
            openDays,
            openTime,
            closeTime,
            manualStatus: "OPEN",
            statusNote: "Baru terdaftar di Titik Lapak.",
            statusUpdatedAt: new Date(),
            isFeatured: user.role === "ADMIN" ? body.isFeatured === true : false,
            // Booth pedagang selalu menunggu persetujuan admin sebelum tampil publik
            isVerified: user.role === "ADMIN",
            isSample: false,
          },
          include: { category: true, zone: true, products: true },
        });
        break;
      } catch (createErr: unknown) {
        const prismaErr = createErr as { code?: string };
        if (prismaErr?.code === "P2002") {
          existingCodes.push(generatedCode);
          continue;
        }
        throw createErr;
      }
    }

    if (!created) {
      return NextResponse.json(
        { error: "Gagal menghasilkan kode stand unik. Silakan coba lagi." },
        { status: 503 }
      );
    }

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
