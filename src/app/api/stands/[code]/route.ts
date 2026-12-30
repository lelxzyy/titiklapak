import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { getSessionUser, requireRole } from "@/lib/auth";
import { canViewStand } from "@/lib/stand-visibility";
import { computeStandStatus } from "@/lib/stand-status";
import {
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

    const parsed = await parseSafeJsonObject(req, 12_288);
    if (!parsed.ok) {
      return NextResponse.json({ error: parsed.error }, { status: parsed.status });
    }
    const body = parsed.data;

    if (
      body.categoryId !== undefined &&
      (typeof body.categoryId !== "string" || !isValidObjectId(body.categoryId))
    ) {
      return NextResponse.json(
        { error: "ID kategori tidak valid." },
        { status: 400 }
      );
    }
    if (
      body.zoneId !== undefined &&
      (typeof body.zoneId !== "string" || !isValidObjectId(body.zoneId))
    ) {
      return NextResponse.json(
        { error: "ID zona tidak valid." },
        { status: 400 }
      );
    }

    if (
      body.manualStatus !== undefined &&
      !ALLOWED_STATUSES.includes(String(body.manualStatus))
    ) {
      return NextResponse.json(
        { error: "Status operasional tidak valid." },
        { status: 400 }
      );
    }

    const nextName =
      body.name !== undefined ? String(body.name).trim() : undefined;
    if (nextName !== undefined && (nextName.length < 2 || nextName.length > 80)) {
      return NextResponse.json(
        { error: "Nama booth harus 2–80 karakter." },
        { status: 400 }
      );
    }

    const nextOwnerName =
      body.ownerName !== undefined ? String(body.ownerName).trim() : undefined;
    if (
      nextOwnerName !== undefined &&
      (nextOwnerName.length < 2 || nextOwnerName.length > 80)
    ) {
      return NextResponse.json(
        { error: "Nama pemilik harus 2–80 karakter." },
        { status: 400 }
      );
    }

    const nextDescription =
      body.description !== undefined
        ? String(body.description).trim()
        : undefined;
    if (nextDescription !== undefined && nextDescription.length > 600) {
      return NextResponse.json(
        { error: "Deskripsi usaha maksimal 600 karakter." },
        { status: 400 }
      );
    }

    const nextStatusNote =
      body.statusNote !== undefined
        ? body.statusNote
          ? String(body.statusNote).trim()
          : null
        : undefined;
    if (nextStatusNote && nextStatusNote.length > 200) {
      return NextResponse.json(
        { error: "Catatan singkat maksimal 200 karakter." },
        { status: 400 }
      );
    }

    const nextImage =
      body.image !== undefined ? String(body.image).trim() : undefined;
    if (nextImage !== undefined && !isSafeImageUrl(nextImage)) {
      return NextResponse.json(
        { error: "URL foto tidak valid. Gunakan path lokal atau tautan HTTPS." },
        { status: 400 }
      );
    }

    const nextOpenDays =
      body.openDays !== undefined ? String(body.openDays).trim() : undefined;
    if (
      nextOpenDays !== undefined &&
      (nextOpenDays.length < 3 || nextOpenDays.length > 60)
    ) {
      return NextResponse.json(
        { error: "Format hari buka tidak valid." },
        { status: 400 }
      );
    }

    const nextOpenTime =
      body.openTime !== undefined ? String(body.openTime).trim() : existing.openTime;
    const nextCloseTime =
      body.closeTime !== undefined
        ? String(body.closeTime).trim()
        : existing.closeTime;
    if (body.openTime !== undefined || body.closeTime !== undefined) {
      const hoursCheck = validateOperatingHours(nextOpenTime, nextCloseTime);
      if (!hoursCheck.valid) {
        return NextResponse.json({ error: hoursCheck.error }, { status: 400 });
      }
    }

    // Validasi zona & sinkronisasi kawasan agar booth tidak salah pindah kawasan
    let targetZone = existing.zone;
    let syncedLocationId: string | null | undefined =
      existing.zone?.locationId && existing.locationId !== existing.zone.locationId
        ? existing.zone.locationId
        : undefined;

    if (body.zoneId !== undefined && String(body.zoneId) !== existing.zoneId) {
      const foundZone = await prisma.zone.findUnique({
        where: { id: String(body.zoneId) },
        include: { location: { select: { slug: true } } },
      });
      if (!foundZone) {
        return NextResponse.json(
          { error: "Zona kawasan tidak ditemukan." },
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
      body.manualStatus !== undefined &&
      body.manualStatus !== existing.manualStatus;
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
        ...(body.categoryId !== undefined
          ? { categoryId: String(body.categoryId) }
          : {}),
        ...(body.zoneId !== undefined ? { zoneId: String(body.zoneId) } : {}),
        ...(syncedLocationId !== undefined
          ? { locationId: syncedLocationId }
          : {}),
        ...(nextLat !== undefined ? { lat: nextLat } : {}),
        ...(nextLng !== undefined ? { lng: nextLng } : {}),
        ...(nextOpenDays !== undefined ? { openDays: nextOpenDays } : {}),
        ...(body.openTime !== undefined ? { openTime: nextOpenTime } : {}),
        ...(body.closeTime !== undefined ? { closeTime: nextCloseTime } : {}),
        ...(body.manualStatus !== undefined
          ? { manualStatus: String(body.manualStatus) }
          : {}),
        ...(nextStatusNote !== undefined ? { statusNote: nextStatusNote } : {}),
        ...(statusChanged || noteChanged
          ? { statusUpdatedAt: new Date() }
          : {}),
        ...(user.role === "ADMIN" && body.isFeatured !== undefined
          ? { isFeatured: Boolean(body.isFeatured) }
          : {}),
        ...(user.role === "ADMIN" && body.isVerified !== undefined
          ? { isVerified: Boolean(body.isVerified) }
          : {}),
        ...(user.role === "ADMIN" && body.isSample !== undefined
          ? { isSample: Boolean(body.isSample) }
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
    await prisma.stand.delete({ where: { code: code.toUpperCase() } });
    return NextResponse.json({ ok: true });
  } catch (err) {
    console.error("DELETE /api/stands/[code] error:", err);
    return NextResponse.json(
      { error: "Gagal menghapus booth." },
      { status: 500 }
    );
  }
}
