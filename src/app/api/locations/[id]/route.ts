import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { requireRole } from "@/lib/auth";
import { isLocationActive } from "@/lib/stand-visibility";
import {
  asStrictString,
  isValidCoord,
  isValidObjectId,
  isValidPolygonJson,
  parseSafeJsonObject,
} from "@/lib/validators";

export async function PATCH(
  req: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const user = await requireRole(["ADMIN"]);
    if (!user) {
      return NextResponse.json(
        { error: "Akses ditolak. Khusus Admin." },
        { status: 401 }
      );
    }

    const { id } = await context.params;
    if (!isValidObjectId(id)) {
      return NextResponse.json(
        { error: "ID kawasan tidak valid." },
        { status: 400 }
      );
    }

    const parsed = await parseSafeJsonObject(req, 120_000);
    if (!parsed.ok) {
      return NextResponse.json({ error: parsed.error }, { status: parsed.status });
    }
    const body = parsed.data;

    let nextIsActive: boolean | undefined;
    if (body.isActive !== undefined) {
      if (typeof body.isActive !== "boolean") {
        return NextResponse.json(
          { error: "Nilai isActive harus berupa boolean." },
          { status: 400 }
        );
      }
      if (!body.isActive) {
        const allLocations = await prisma.location.findMany({
          select: { id: true, isActive: true },
        });
        const otherActiveCount = allLocations.filter(
          (l) => l.id !== id && isLocationActive(l)
        ).length;
        if (otherActiveCount === 0) {
          return NextResponse.json(
            { error: "Minimal harus ada 1 kawasan Sunmor yang aktif." },
            { status: 400 }
          );
        }
      }
      nextIsActive = body.isActive;
    }

    let nextName: string | undefined;
    if (body.name !== undefined) {
      const s = (asStrictString(body.name) ?? "").trim();
      if (s.length < 2 || s.length > 100) {
        return NextResponse.json(
          { error: "Nama kawasan wajib 2–100 karakter." },
          { status: 400 }
        );
      }
      nextName = s;
    }

    let nextCity: string | undefined;
    if (body.city !== undefined) {
      const s = (asStrictString(body.city) ?? "").trim();
      if (s.length < 2 || s.length > 80) {
        return NextResponse.json(
          { error: "Nama kota/area wajib 2–80 karakter." },
          { status: 400 }
        );
      }
      nextCity = s;
    }

    let nextDescription: string | undefined;
    if (body.description !== undefined) {
      const s = (asStrictString(body.description) ?? "").trim();
      if (s.length > 500) {
        return NextResponse.json(
          { error: "Deskripsi kawasan maksimal 500 karakter." },
          { status: 400 }
        );
      }
      nextDescription = s;
    }

    let nextLat: number | undefined;
    let nextLng: number | undefined;
    if (body.centerLat !== undefined || body.centerLng !== undefined) {
      const lat = Number(body.centerLat);
      const lng = Number(body.centerLng);
      if (!isValidCoord(lat, lng)) {
        return NextResponse.json(
          { error: "Koordinat pusat kawasan tidak valid." },
          { status: 400 }
        );
      }
      nextLat = lat;
      nextLng = lng;
    }

    let nextZoom: number | undefined;
    if (body.defaultZoom !== undefined) {
      const z = Number(body.defaultZoom);
      if (!Number.isFinite(z) || z < 10 || z > 20) {
        return NextResponse.json(
          { error: "Zoom default harus antara 10 sampai 20." },
          { status: 400 }
        );
      }
      nextZoom = Math.round(z);
    }

    let nextBoundaryJson: string | undefined;
    if (body.boundaryJson !== undefined) {
      const raw = asStrictString(body.boundaryJson)?.trim() ?? "";
      if (!isValidPolygonJson(raw)) {
        return NextResponse.json(
          { error: "Format boundaryJson harus array minimal 3 titik [lat, lng]." },
          { status: 400 }
        );
      }
      nextBoundaryJson = raw;
    }

    const location = await prisma.location.update({
      where: { id },
      data: {
        ...(nextIsActive !== undefined ? { isActive: nextIsActive } : {}),
        ...(nextName !== undefined ? { name: nextName } : {}),
        ...(nextCity !== undefined ? { city: nextCity } : {}),
        ...(nextDescription !== undefined ? { description: nextDescription } : {}),
        ...(nextLat !== undefined ? { centerLat: nextLat } : {}),
        ...(nextLng !== undefined ? { centerLng: nextLng } : {}),
        ...(nextZoom !== undefined ? { defaultZoom: nextZoom } : {}),
        ...(nextBoundaryJson !== undefined ? { boundaryJson: nextBoundaryJson } : {}),
      },
      include: { _count: { select: { stands: true, zones: true } } },
    });

    // Jaga sinkronisasi batas fallback legacy MapBoundary saat kawasan utama (sunmor-ugm) diperbarui
    if (nextBoundaryJson !== undefined && location.slug === "sunmor-ugm") {
      const existingBoundary = await prisma.mapBoundary.findFirst();
      if (existingBoundary) {
        await prisma.mapBoundary.update({
          where: { id: existingBoundary.id },
          data: {
            name: location.name,
            polygonJson: nextBoundaryJson,
          },
        });
      }
    }

    return NextResponse.json({ location });
  } catch (err) {
    if ((err as { code?: string })?.code === "P2025") {
      return NextResponse.json(
        { error: "Kawasan tidak ditemukan." },
        { status: 404 }
      );
    }
    console.error("PATCH /api/locations/[id] error:", err);
    return NextResponse.json(
      { error: "Gagal memperbarui kawasan." },
      { status: 500 }
    );
  }
}

export async function DELETE(
  req: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const user = await requireRole(["ADMIN"]);
    if (!user) {
      return NextResponse.json(
        { error: "Akses ditolak. Khusus Admin." },
        { status: 401 }
      );
    }

    const { id } = await context.params;
    if (!isValidObjectId(id)) {
      return NextResponse.json(
        { error: "ID kawasan tidak valid." },
        { status: 400 }
      );
    }

    const allLocations = await prisma.location.findMany({
      select: { id: true, name: true, isActive: true },
    });
    const target = allLocations.find((l) => l.id === id);
    if (!target) {
      return NextResponse.json(
        { error: "Kawasan tidak ditemukan." },
        { status: 404 }
      );
    }
    if (allLocations.length <= 1) {
      return NextResponse.json(
        { error: "Minimal harus tersisa 1 kawasan di sistem." },
        { status: 400 }
      );
    }
    const otherActiveCount = allLocations.filter(
      (l) => l.id !== id && isLocationActive(l)
    ).length;
    if (otherActiveCount === 0) {
      return NextResponse.json(
        {
          error:
            "Aktifkan kawasan lain terlebih dahulu sebelum menghapus satu-satunya kawasan aktif.",
        },
        { status: 400 }
      );
    }

    const zones = await prisma.zone.findMany({
      where: { locationId: id },
      select: { id: true },
    });
    const zoneIds = zones.map((z) => z.id);

    const stands = await prisma.stand.findMany({
      where: {
        OR: [
          { locationId: id },
          ...(zoneIds.length > 0 ? [{ zoneId: { in: zoneIds } }] : []),
        ],
      },
      select: { id: true, code: true },
    });
    const standIds = stands.map((s) => s.id);
    const standCodes = stands.map((s) => s.code);

    const force = new URL(req.url).searchParams.get("force") === "true";
    if (!force && (zones.length > 0 || stands.length > 0)) {
      return NextResponse.json(
        {
          error:
            "Kawasan masih memiliki zona atau booth. Kirim ?force=true setelah konfirmasi admin.",
        },
        { status: 409 }
      );
    }

    if (zoneIds.length > 0 || standCodes.length > 0) {
      await prisma.questStamp.deleteMany({
        where: {
          OR: [
            ...(zoneIds.length > 0 ? [{ zoneId: { in: zoneIds } }] : []),
            ...(standCodes.length > 0 ? [{ standCode: { in: standCodes } }] : []),
          ],
        },
      });
    }
    if (standIds.length > 0) {
      await prisma.bookmark.deleteMany({
        where: { standId: { in: standIds } },
      });
      await prisma.product.deleteMany({
        where: { standId: { in: standIds } },
      });
      await prisma.stand.deleteMany({
        where: { id: { in: standIds } },
      });
    }
    if (zoneIds.length > 0) {
      await prisma.zone.deleteMany({
        where: { id: { in: zoneIds } },
      });
    }

    await prisma.location.delete({ where: { id } });

    return NextResponse.json({
      ok: true,
      deletedStands: standIds.length,
      deletedZones: zoneIds.length,
    });
  } catch (err) {
    if ((err as { code?: string })?.code === "P2025") {
      return NextResponse.json(
        { error: "Kawasan tidak ditemukan." },
        { status: 404 }
      );
    }
    console.error("DELETE /api/locations/[id] error:", err);
    return NextResponse.json(
      { error: "Gagal menghapus kawasan." },
      { status: 500 }
    );
  }
}
