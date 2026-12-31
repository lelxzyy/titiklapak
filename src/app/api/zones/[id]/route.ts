import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { requireRole } from "@/lib/auth";
import { isZoneActive } from "@/lib/stand-visibility";
import {
  asStrictString,
  isValidCoord,
  isValidHexColor,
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
        { error: "ID zona tidak valid." },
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
        const allZones = await prisma.zone.findMany({
          select: { id: true, isActive: true },
        });
        const otherActiveCount = allZones.filter(
          (z) => z.id !== id && isZoneActive(z)
        ).length;
        if (otherActiveCount === 0) {
          return NextResponse.json(
            { error: "Minimal harus ada 1 zona Sunmor yang aktif." },
            { status: 400 }
          );
        }
      }
      nextIsActive = body.isActive;
    }

    let nextName: string | undefined;
    if (body.name !== undefined) {
      const s = asStrictString(body.name)?.trim() ?? "";
      if (s.length < 2 || s.length > 100) {
        return NextResponse.json(
          { error: "Nama zona wajib 2–100 karakter." },
          { status: 400 }
        );
      }
      nextName = s;
    }

    let nextDesc: string | undefined;
    if (body.description !== undefined) {
      const s = asStrictString(body.description)?.trim() ?? "";
      if (s.length > 400) {
        return NextResponse.json(
          { error: "Deskripsi zona maksimal 400 karakter." },
          { status: 400 }
        );
      }
      nextDesc = s;
    }

    let nextColor: string | undefined;
    if (body.color !== undefined) {
      const s = asStrictString(body.color)?.trim() ?? "";
      if (!isValidHexColor(s)) {
        return NextResponse.json(
          { error: "Warna zona harus format hex (mis. #C7432B)." },
          { status: 400 }
        );
      }
      nextColor = s;
    }

    let nextPoly: string | undefined;
    if (body.polygonJson !== undefined) {
      const s = asStrictString(body.polygonJson)?.trim() ?? "";
      if (!isValidPolygonJson(s)) {
        return NextResponse.json(
          { error: "Format poligon zona tidak valid." },
          { status: 400 }
        );
      }
      nextPoly = s;
    }

    let nextLat: number | undefined;
    let nextLng: number | undefined;
    if (body.centerLat !== undefined || body.centerLng !== undefined) {
      const lat = Number(body.centerLat);
      const lng = Number(body.centerLng);
      if (!isValidCoord(lat, lng)) {
        return NextResponse.json(
          { error: "Koordinat pusat zona tidak valid." },
          { status: 400 }
        );
      }
      nextLat = lat;
      nextLng = lng;
    }

    const zone = await prisma.zone.update({
      where: { id },
      data: {
        ...(nextIsActive !== undefined ? { isActive: nextIsActive } : {}),
        ...(nextName !== undefined ? { name: nextName } : {}),
        ...(nextDesc !== undefined ? { description: nextDesc } : {}),
        ...(nextColor !== undefined ? { color: nextColor } : {}),
        ...(nextPoly !== undefined ? { polygonJson: nextPoly } : {}),
        ...(nextLat !== undefined ? { centerLat: nextLat } : {}),
        ...(nextLng !== undefined ? { centerLng: nextLng } : {}),
      },
      include: {
        location: { select: { name: true, slug: true } },
        _count: { select: { stands: true } },
      },
    });
    return NextResponse.json({ zone });
  } catch (err) {
    if ((err as { code?: string })?.code === "P2025") {
      return NextResponse.json(
        { error: "Zona tidak ditemukan." },
        { status: 404 }
      );
    }
    console.error("PATCH /api/zones/[id] error:", err);
    return NextResponse.json(
      { error: "Gagal memperbarui zona." },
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
        { error: "ID zona tidak valid." },
        { status: 400 }
      );
    }

    const allZones = await prisma.zone.findMany({
      select: { id: true, code: true, isActive: true },
    });
    const target = allZones.find((z) => z.id === id);
    if (!target) {
      return NextResponse.json(
        { error: "Zona tidak ditemukan." },
        { status: 404 }
      );
    }
    if (allZones.length <= 1) {
      return NextResponse.json(
        { error: "Minimal harus tersisa 1 zona di sistem." },
        { status: 400 }
      );
    }
    const otherActiveCount = allZones.filter(
      (z) => z.id !== id && isZoneActive(z)
    ).length;
    if (otherActiveCount === 0) {
      return NextResponse.json(
        {
          error:
            "Aktifkan zona lain terlebih dahulu sebelum menghapus satu-satunya zona aktif.",
        },
        { status: 400 }
      );
    }

    const stands = await prisma.stand.findMany({
      where: { zoneId: id },
      select: { id: true, code: true },
    });
    const standIds = stands.map((s) => s.id);
    const standCodes = stands.map((s) => s.code);

    const force = new URL(req.url).searchParams.get("force") === "true";
    if (!force && stands.length > 0) {
      return NextResponse.json(
        {
          error:
            "Zona masih memiliki booth. Kirim ?force=true setelah konfirmasi admin.",
        },
        { status: 409 }
      );
    }

    await prisma.questStamp.deleteMany({
      where: {
        OR: [
          { zoneId: id },
          ...(standCodes.length > 0 ? [{ standCode: { in: standCodes } }] : []),
        ],
      },
    });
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

    await prisma.zone.delete({ where: { id } });
    return NextResponse.json({
      ok: true,
      deletedStands: standIds.length,
    });
  } catch (err) {
    if ((err as { code?: string })?.code === "P2025") {
      return NextResponse.json(
        { error: "Zona tidak ditemukan." },
        { status: 404 }
      );
    }
    console.error("DELETE /api/zones/[id] error:", err);
    return NextResponse.json(
      { error: "Gagal menghapus zona." },
      { status: 500 }
    );
  }
}
