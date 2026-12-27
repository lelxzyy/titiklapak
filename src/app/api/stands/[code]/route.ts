import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { requireRole } from "@/lib/auth";
import { computeStandStatus } from "@/lib/stand-status";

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
        merchant: {
          select: { id: true, name: true, isVerified: true },
        },
        products: { orderBy: { createdAt: "asc" } },
      },
    });

    if (!stand) {
      return NextResponse.json({ error: "Stand not found." }, { status: 404 });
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
      { error: "Failed to fetch stand." },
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
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const { code } = await context.params;
    const existing = await prisma.stand.findUnique({
      where: { code: code.toUpperCase() },
    });
    if (!existing) {
      return NextResponse.json({ error: "Stand not found." }, { status: 404 });
    }

    if (user.role === "MERCHANT" && existing.merchantId !== user.id) {
      return NextResponse.json({ error: "Forbidden" }, { status: 403 });
    }

    const body = await req.json();
    const ALLOWED_STATUSES = [
      "OPEN",
      "CLOSED",
      "NOT_OPEN_YET",
      "TEMPORARILY_UNAVAILABLE",
      "RELOCATED",
    ];
    if (
      body.manualStatus !== undefined &&
      !ALLOWED_STATUSES.includes(String(body.manualStatus))
    ) {
      return NextResponse.json(
        { error: "Status operasional tidak valid." },
        { status: 400 }
      );
    }

    const nextLat = body.lat !== undefined ? Number(body.lat) : undefined;
    const nextLng = body.lng !== undefined ? Number(body.lng) : undefined;
    if (
      (nextLat !== undefined && (!Number.isFinite(nextLat) || nextLat < -90 || nextLat > 90)) ||
      (nextLng !== undefined && (!Number.isFinite(nextLng) || nextLng < -180 || nextLng > 180))
    ) {
      return NextResponse.json(
        { error: "Koordinat lokasi tidak valid." },
        { status: 400 }
      );
    }

    let syncedLocationId: string | null | undefined;
    if (body.zoneId !== undefined && String(body.zoneId) !== existing.zoneId) {
      const targetZone = await prisma.zone.findUnique({
        where: { id: String(body.zoneId) },
        select: { locationId: true },
      });
      if (targetZone) {
        syncedLocationId = targetZone.locationId;
      }
    }

    const statusChanged =
      body.manualStatus !== undefined &&
      body.manualStatus !== existing.manualStatus;
    const noteChanged =
      body.statusNote !== undefined && body.statusNote !== existing.statusNote;

    const updated = await prisma.stand.update({
      where: { id: existing.id },
      data: {
        ...(body.name !== undefined ? { name: String(body.name).trim() } : {}),
        ...(body.ownerName !== undefined
          ? { ownerName: String(body.ownerName).trim() }
          : {}),
        ...(body.description !== undefined
          ? { description: String(body.description).trim() }
          : {}),
        ...(body.image !== undefined
          ? { image: String(body.image).trim() }
          : {}),
        ...(body.categoryId !== undefined
          ? { categoryId: String(body.categoryId) }
          : {}),
        ...(body.zoneId !== undefined ? { zoneId: String(body.zoneId) } : {}),
        ...(syncedLocationId !== undefined ? { locationId: syncedLocationId } : {}),
        ...(nextLat !== undefined ? { lat: nextLat } : {}),
        ...(nextLng !== undefined ? { lng: nextLng } : {}),
        ...(body.openDays !== undefined
          ? { openDays: String(body.openDays).trim() }
          : {}),
        ...(body.openTime !== undefined
          ? { openTime: String(body.openTime).trim() }
          : {}),
        ...(body.closeTime !== undefined
          ? { closeTime: String(body.closeTime).trim() }
          : {}),
        ...(body.manualStatus !== undefined
          ? { manualStatus: String(body.manualStatus) }
          : {}),
        ...(body.statusNote !== undefined
          ? { statusNote: body.statusNote ? String(body.statusNote) : null }
          : {}),
        ...(statusChanged || noteChanged
          ? { statusUpdatedAt: new Date() }
          : {}),
        ...(user.role === "ADMIN" && body.isFeatured !== undefined
          ? { isFeatured: Boolean(body.isFeatured) }
          : {}),
        ...(user.role === "ADMIN" && body.isVerified !== undefined
          ? { isVerified: Boolean(body.isVerified) }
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
      { error: "Failed to update stand." },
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
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }
    const { code } = await context.params;
    await prisma.stand.delete({ where: { code: code.toUpperCase() } });
    return NextResponse.json({ ok: true });
  } catch (err) {
    console.error("DELETE /api/stands/[code] error:", err);
    return NextResponse.json(
      { error: "Failed to delete stand." },
      { status: 500 }
    );
  }
}
