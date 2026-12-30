import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { requireRole } from "@/lib/auth";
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

    const parsed = await parseSafeJsonObject(req, 64_000);
    if (!parsed.ok) {
      return NextResponse.json({ error: parsed.error }, { status: parsed.status });
    }
    const body = parsed.data;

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
        ...(nextName !== undefined ? { name: nextName } : {}),
        ...(nextDesc !== undefined ? { description: nextDesc } : {}),
        ...(nextColor !== undefined ? { color: nextColor } : {}),
        ...(nextPoly !== undefined ? { polygonJson: nextPoly } : {}),
        ...(nextLat !== undefined ? { centerLat: nextLat } : {}),
        ...(nextLng !== undefined ? { centerLng: nextLng } : {}),
      },
    });
    return NextResponse.json({ zone });
  } catch (err) {
    console.error("PATCH /api/zones/[id] error:", err);
    return NextResponse.json(
      { error: "Gagal memperbarui zona." },
      { status: 500 }
    );
  }
}

export async function DELETE(
  _req: Request,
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
    const standCount = await prisma.stand.count({ where: { zoneId: id } });
    if (standCount > 0) {
      return NextResponse.json(
        { error: "Zona yang masih memiliki booth tidak dapat dihapus." },
        { status: 400 }
      );
    }
    await prisma.zone.delete({ where: { id } });
    return NextResponse.json({ ok: true });
  } catch (err) {
    console.error("DELETE /api/zones/[id] error:", err);
    return NextResponse.json(
      { error: "Gagal menghapus zona." },
      { status: 400 }
    );
  }
}
