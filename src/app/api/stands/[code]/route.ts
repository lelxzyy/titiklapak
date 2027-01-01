import { NextResponse } from "next/server";
import { ensureSeeded, prisma } from "@/lib/db";
import { getSessionUser, requireRole } from "@/lib/auth";
import { canViewStand, isCategoryActive, isLocationActive, isZoneActive } from "@/lib/stand-visibility";
import { computeStandStatus, parseOpenDays } from "@/lib/stand-status";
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
import { inferExpectedLocationSlug } from "@/lib/stand-reconcile";

const ALLOWED_STATUSES = [
  "OPEN",
  "CLOSED",
  "NOT_OPEN_YET",
  "TEMPORARILY_UNAVAILABLE",
  "RELOCATED",
];

const MAX_ZONE_DRIFT_METERS = 1500;

export async function GET(
  _req: Request,
  context: { params: Promise<{ code: string }> }
) {
  try {
    await ensureSeeded();
    const { code } = await context.params;
    const stand = await prisma.stand.findUnique({
      where: { code: code.toUpperCase() },
      include: {
        category: true,
        zone: true,
        location: true,
        merchant: {
          select: { id: true, name: true, isVerified: true },
        },
        products: { orderBy: { createdAt: "asc" } },
      },
    });

    if (!stand || !canViewStand(stand, await getSessionUser())) {
      return NextResponse.json(
        { error: "Booth tidak ditemukan." },
        { status: 404 }
      );
    }

    return NextResponse.json({
      stand: {
        ...stand,
        computedStatus: computeStandStatus(stand),
      },
    });
  } catch (err) {
    console.error("GET /api/stands/[code] error:", err);
    return NextResponse.json(
      { error: "Gagal memuat detail booth." },
      { status: 500 }
    );
  }
}

export async function PATCH(
  req: Request,
  context: { params: Promise<{ code: string }> }
) {
  try {
    const user = await requireRole(["MERCHANT", "ADMIN"]);
    if (!user) {
      return NextResponse.json(
        { error: "Silakan masuk terlebih dahulu." },
        { status: 401 }
      );
    }

    const rateKey = `stands:patch:${user.id}`;
    const rl = await checkPersistentRateLimit(rateKey, 40);
    if (rl.limited) {
      return NextResponse.json(
        { error: "Terlalu banyak pembaruan booth. Tunggu sebentar ya." },
        { status: 429, headers: { "Retry-After": String(rl.retryAfterSeconds) } }
      );
    }
    await hitPersistentRateLimit(rateKey, 5 * 60_000, 40);

    const { code } = await context.params;
    const existing = await prisma.stand.findUnique({
      where: { code: code.toUpperCase() },
      include: { zone: true },
    });
    if (!existing) {
      return NextResponse.json(
        { error: "Booth tidak ditemukan." },
        { status: 404 }
      );
    }

    if (user.role === "MERCHANT" && existing.merchantId !== user.id) {
      return NextResponse.json(
        { error: "Anda tidak memiliki izin mengubah booth ini." },
        { status: 403 }
      );
    }

    const parsed = await parseSafeJsonObject(req, 260_000);
    if (!parsed.ok) {
      return NextResponse.json({ error: parsed.error }, { status: parsed.status });
    }
    const body = parsed.data;

    let nextCategoryId: string | undefined;
    if (body.categoryId !== undefined) {
      const catId = asStrictString(body.categoryId)?.trim() ?? "";
      if (!isValidObjectId(catId)) {
        return NextResponse.json(
          { error: "ID kategori tidak valid." },
          { status: 400 }
        );
      }
      const catExists = await prisma.category.findUnique({
        where: { id: catId },
        select: { id: true, name: true, isActive: true },
      });
      if (!catExists) {
        return NextResponse.json(
          { error: "Kategori tidak ditemukan." },
          { status: 400 }
        );
      }
      if (user.role === "MERCHANT" && !isCategoryActive(catExists)) {
        return NextResponse.json(
          { error: `Kategori "${catExists.name}" sedang dinonaktifkan admin.` },
          { status: 400 }
        );
      }
      nextCategoryId = catId;
    }

    let nextZoneId: string | undefined;
    if (body.zoneId !== undefined) {
      const zId = asStrictString(body.zoneId)?.trim() ?? "";
      if (!isValidObjectId(zId)) {
        return NextResponse.json(
          { error: "ID zona tidak valid." },
          { status: 400 }
        );
      }
      nextZoneId = zId;
    }

    let nextManualStatus: string | undefined;
    if (body.manualStatus !== undefined) {
      const ms = asStrictString(body.manualStatus)?.trim() ?? "";
      if (!ALLOWED_STATUSES.includes(ms)) {
        return NextResponse.json(
          { error: "Status operasional tidak valid." },
          { status: 400 }
        );
      }
      nextManualStatus = ms;
    }

    let nextName: string | undefined;
    if (body.name !== undefined) {
      const v = asStrictString(body.name);
      if (v === null) {
        return NextResponse.json(
          { error: "Nama booth harus berupa teks yang valid." },
          { status: 400 }
        );
      }
      nextName = v.trim();
      if (nextName.length < 2 || nextName.length > 80) {
        return NextResponse.json(
          { error: "Nama booth harus 2–80 karakter." },
          { status: 400 }
        );
      }
    }

    let nextOwnerName: string | undefined;
    if (body.ownerName !== undefined) {
      const v = asStrictString(body.ownerName);
      if (v === null) {
        return NextResponse.json(
          { error: "Nama pemilik harus berupa teks yang valid." },
          { status: 400 }
        );
      }
      nextOwnerName = v.trim();
      if (nextOwnerName.length < 2 || nextOwnerName.length > 80) {
        return NextResponse.json(
          { error: "Nama pemilik harus 2–80 karakter." },
          { status: 400 }
        );
      }
    }

    let nextDescription: string | undefined;
    if (body.description !== undefined) {
      const v = asStrictString(body.description);
      if (v === null) {
        return NextResponse.json(
          { error: "Deskripsi usaha harus berupa teks yang valid." },
          { status: 400 }
        );
      }
      nextDescription = v.trim();
      if (nextDescription.length > 600) {
        return NextResponse.json(
          { error: "Deskripsi usaha maksimal 600 karakter." },
          { status: 400 }
        );
      }
    }

    let nextStatusNote: string | null | undefined;
    if (body.statusNote !== undefined) {
      if (body.statusNote === null || body.statusNote === "") {
        nextStatusNote = null;
      } else {
        const v = asStrictString(body.statusNote);
        if (v === null) {
          return NextResponse.json(
            { error: "Catatan singkat harus berupa teks yang valid." },
            { status: 400 }
          );
        }
        const trimmed = v.trim();
        if (trimmed.length > 200) {
          return NextResponse.json(
            { error: "Catatan singkat maksimal 200 karakter." },
            { status: 400 }
          );
        }
        nextStatusNote = trimmed || null;
      }
    }

    let nextImage: string | undefined;
    if (body.image !== undefined) {
      const v = asStrictString(body.image);
      if (v === null || !isSafeImageUrl(v.trim())) {
        return NextResponse.json(
          { error: "Foto tidak valid. Unggah gambar JPG, PNG, atau WebP." },
          { status: 400 }
        );
      }
      nextImage = v.trim();
    }

    let nextOpenDays: string | undefined;
    if (body.openDays !== undefined) {
      const v = asStrictString(body.openDays);
      if (v === null) {
        return NextResponse.json(
          { error: "Pilih minimal satu hari buka yang valid." },
          { status: 400 }
        );
      }
      const parsedDays = parseOpenDays(v);
      if (!parsedDays.valid) {
        return NextResponse.json(
          { error: "Pilih minimal satu hari buka yang valid." },
          { status: 400 }
        );
      }
      nextOpenDays = parsedDays.normalized;
    }

    let nextOpenTime = existing.openTime;
    if (body.openTime !== undefined) {
      const v = asStrictString(body.openTime);
      if (v === null) {
        return NextResponse.json(
          { error: "Format jam buka tidak valid." },
          { status: 400 }
        );
      }
      nextOpenTime = v.trim();
    }

    let nextCloseTime = existing.closeTime;
    if (body.closeTime !== undefined) {
      const v = asStrictString(body.closeTime);
      if (v === null) {
        return NextResponse.json(
          { error: "Format jam tutup tidak valid." },
          { status: 400 }
        );
      }
      nextCloseTime = v.trim();
    }

    if (body.openTime !== undefined || body.closeTime !== undefined) {
      const hoursCheck = validateOperatingHours(nextOpenTime, nextCloseTime);
      if (!hoursCheck.valid) {
        return NextResponse.json({ error: hoursCheck.error }, { status: 400 });
      }
    }

    if (user.role === "ADMIN") {
      if (body.isFeatured !== undefined && typeof body.isFeatured !== "boolean") {
        return NextResponse.json(
          { error: "Nilai isFeatured harus boolean." },
          { status: 400 }
        );
      }
      if (body.isVerified !== undefined && typeof body.isVerified !== "boolean") {
        return NextResponse.json(
          { error: "Nilai isVerified harus boolean." },
          { status: 400 }
        );
      }
      if (body.isSample !== undefined && typeof body.isSample !== "boolean") {
        return NextResponse.json(
          { error: "Nilai isSample harus boolean." },
          { status: 400 }
        );
      }
    }

    // Validasi zona & sinkronisasi kawasan agar booth tidak salah pindah kawasan
    let targetZone = existing.zone;
    let syncedLocationId: string | null | undefined =
      existing.zone?.locationId && existing.locationId !== existing.zone.locationId
        ? existing.zone.locationId
        : undefined;

    if (nextZoneId !== undefined && nextZoneId !== existing.zoneId) {
      const foundZone = await prisma.zone.findUnique({
        where: { id: nextZoneId },
        include: { location: { select: { slug: true, name: true, isActive: true } } },
      });
      if (!foundZone) {
        return NextResponse.json(
          { error: "Zona kawasan tidak ditemukan." },
          { status: 400 }
        );
      }
      if (user.role === "MERCHANT" && !isZoneActive(foundZone)) {
        return NextResponse.json(
          { error: `Zona "${foundZone.code}" sedang dinonaktifkan admin.` },
          { status: 400 }
        );
      }
      if (
        user.role === "MERCHANT" &&
        foundZone.location &&
        !isLocationActive(foundZone.location)
      ) {
        return NextResponse.json(
          {
            error: `Kawasan "${foundZone.location.name}" sedang dinonaktifkan admin.`,
          },
          { status: 400 }
        );
      }

      // Cegah kode kawasan resmi (MLB-*, SDR-*, SM-*, dll.) dipindah ke zona kawasan Sunmor yang berbeda
      const expectedSlug = inferExpectedLocationSlug(existing.code);
      if (
        expectedSlug &&
        foundZone.location?.slug &&
        foundZone.location.slug !== expectedSlug
      ) {
        return NextResponse.json(
          {
            error: `Booth berkode ${existing.code} hanya bisa ditempatkan pada zona di kawasannya sendiri agar tidak nyasar ke kawasan Sunmor lain.`,
          },
          { status: 400 }
        );
      }

      // Pedagang hanya boleh berpindah antar-zona di kawasan Sunmor yang sama
      if (
        user.role === "MERCHANT" &&
        existing.locationId &&
        foundZone.locationId &&
        foundZone.locationId !== existing.locationId
      ) {
        return NextResponse.json(
          {
            error:
              "Pemindahan booth ke kawasan Sunmor lain tidak diperbolehkan agar kode stand tetap sesuai kawasan.",
          },
          { status: 400 }
        );
      }
      targetZone = foundZone;
      syncedLocationId = foundZone.locationId;
    }

    const nextLat = body.lat !== undefined ? Number(body.lat) : undefined;
    const nextLng = body.lng !== undefined ? Number(body.lng) : undefined;
    if (
      (nextLat !== undefined &&
        (!Number.isFinite(nextLat) || nextLat < -90 || nextLat > 90)) ||
      (nextLng !== undefined &&
        (!Number.isFinite(nextLng) || nextLng < -180 || nextLng > 180))
    ) {
      return NextResponse.json(
        { error: "Koordinat lokasi tidak valid." },
        { status: 400 }
      );
    }

    // Cegah pin koordinat nyasar ke kawasan lain (maks. 1,5 km dari pusat zona)
    const effectiveLat = nextLat ?? existing.lat;
    const effectiveLng = nextLng ?? existing.lng;
    if (
      (nextLat !== undefined || nextLng !== undefined || body.zoneId !== undefined) &&
      targetZone
    ) {
      const driftMeters = haversineMeters(
        effectiveLat,
        effectiveLng,
        targetZone.centerLat,
        targetZone.centerLng
      );
      if (driftMeters > MAX_ZONE_DRIFT_METERS) {
        return NextResponse.json(
          {
            error:
              "Titik pin berada terlalu jauh di luar koridor zona kawasan. Letakkan pin di sepanjang koridor zona yang dipilih.",
          },
          { status: 400 }
        );
      }
    }

    const statusChanged =
      nextManualStatus !== undefined &&
      nextManualStatus !== existing.manualStatus;
    const noteChanged =
      nextStatusNote !== undefined && nextStatusNote !== existing.statusNote;

    const updated = await prisma.stand.update({
      where: { id: existing.id },
      data: {
        ...(nextName !== undefined ? { name: nextName } : {}),
        ...(nextOwnerName !== undefined ? { ownerName: nextOwnerName } : {}),
        ...(nextDescription !== undefined
          ? { description: nextDescription }
          : {}),
        ...(nextImage !== undefined ? { image: nextImage } : {}),
        ...(nextCategoryId !== undefined ? { categoryId: nextCategoryId } : {}),
        ...(nextZoneId !== undefined ? { zoneId: nextZoneId } : {}),
        ...(syncedLocationId !== undefined
          ? { locationId: syncedLocationId }
          : {}),
        ...(nextLat !== undefined ? { lat: nextLat } : {}),
        ...(nextLng !== undefined ? { lng: nextLng } : {}),
        ...(nextOpenDays !== undefined ? { openDays: nextOpenDays } : {}),
        ...(body.openTime !== undefined ? { openTime: nextOpenTime } : {}),
        ...(body.closeTime !== undefined ? { closeTime: nextCloseTime } : {}),
        ...(nextManualStatus !== undefined
          ? { manualStatus: nextManualStatus }
          : {}),
        ...(nextStatusNote !== undefined ? { statusNote: nextStatusNote } : {}),
        ...(statusChanged || noteChanged
          ? { statusUpdatedAt: new Date() }
          : {}),
        ...(user.role === "ADMIN" && typeof body.isFeatured === "boolean"
          ? { isFeatured: body.isFeatured }
          : {}),
        ...(user.role === "ADMIN" && typeof body.isVerified === "boolean"
          ? { isVerified: body.isVerified }
          : {}),
        ...(user.role === "ADMIN" && typeof body.isSample === "boolean"
          ? { isSample: body.isSample }
          : {}),
      },
      include: {
        category: true,
        zone: true,
        location: true,
        products: { orderBy: { createdAt: "asc" } },
      },
    });

    return NextResponse.json({
      stand: {
        ...updated,
        computedStatus: computeStandStatus(updated),
      },
    });
  } catch (err) {
    if ((err as { code?: string })?.code === "P2025") {
      return NextResponse.json(
        { error: "Booth tidak ditemukan." },
        { status: 404 }
      );
    }
    console.error("PATCH /api/stands/[code] error:", err);
    return NextResponse.json(
      { error: "Gagal memperbarui data booth." },
      { status: 500 }
    );
  }
}

export async function DELETE(
  _req: Request,
  context: { params: Promise<{ code: string }> }
) {
  try {
    const user = await requireRole(["ADMIN"]);
    if (!user) {
      return NextResponse.json(
        { error: "Akses ditolak. Khusus Admin." },
        { status: 401 }
      );
    }
    const { code } = await context.params;
    const upperCode = code.toUpperCase();
    const existing = await prisma.stand.findUnique({
      where: { code: upperCode },
      select: { id: true, code: true },
    });
    if (!existing) {
      return NextResponse.json(
        { error: "Booth tidak ditemukan." },
        { status: 404 }
      );
    }

    // Bersihkan seluruh relasi (termasuk stempel quest yang merujuk standCode) agar tidak tersisa data yatim
    await prisma.questStamp.deleteMany({
      where: { standCode: existing.code },
    });
    await prisma.bookmark.deleteMany({
      where: { standId: existing.id },
    });
    await prisma.product.deleteMany({
      where: { standId: existing.id },
    });
    await prisma.stand.delete({ where: { id: existing.id } });
    return NextResponse.json({ ok: true });
  } catch (err) {
    if ((err as { code?: string })?.code === "P2025") {
      return NextResponse.json(
        { error: "Booth tidak ditemukan." },
        { status: 404 }
      );
    }
    console.error("DELETE /api/stands/[code] error:", err);
    return NextResponse.json(
      { error: "Gagal menghapus booth." },
      { status: 500 }
    );
  }
}
