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

export async function POST(req: Request) {
  try {
    const user = await requireRole(["ADMIN"]);
    if (!user) {
      return NextResponse.json(
        { error: "Akses ditolak. Khusus Admin." },
        { status: 401 }
      );
    }

    const parsed = await parseSafeJsonObject(req, 120_000);
    if (!parsed.ok) {
      return NextResponse.json({ error: parsed.error }, { status: parsed.status });
    }
    const body = parsed.data;

    const code = (asStrictString(body.code) ?? "").trim().toUpperCase();
    const name = (asStrictString(body.name) ?? "").trim();
    const description = (asStrictString(body.description) ?? "").trim().slice(0, 400);
    const color = (asStrictString(body.color) ?? "#C7432B").trim();
    const locationId = asStrictString(body.locationId)?.trim() || undefined;

    if (!/^[A-Z0-9-]{2,16}$/.test(code)) {
      return NextResponse.json(
        { error: "Kode zona wajib 2–16 karakter huruf/angka/tanda hubung." },
        { status: 400 }
      );
    }
    if (name.length < 2 || name.length > 100) {
      return NextResponse.json(
        { error: "Nama zona wajib 2–100 karakter." },
        { status: 400 }
      );
    }
    if (!isValidHexColor(color)) {
      return NextResponse.json(
        { error: "Warna zona harus format hex (mis. #C7432B)." },
        { status: 400 }
      );
    }
    if (locationId && !isValidObjectId(locationId)) {
      return NextResponse.json(
        { error: "ID kawasan tidak valid." },
        { status: 400 }
      );
    }

    const targetLocation = locationId
      ? await prisma.location.findUnique({
          where: { id: locationId },
          select: { id: true, centerLat: true, centerLng: true },
        })
      : null;
    if (locationId && !targetLocation) {
      return NextResponse.json(
        { error: "Kawasan tujuan zona tidak ditemukan." },
        { status: 404 }
      );
    }

    const rawLat = body.centerLat;
    const rawLng = body.centerLng;
    const hasCustomLat =
      rawLat !== undefined && rawLat !== null && String(rawLat).trim() !== "";
    const hasCustomLng =
      rawLng !== undefined && rawLng !== null && String(rawLng).trim() !== "";

    const centerLat = hasCustomLat
      ? Number(rawLat)
      : targetLocation?.centerLat ?? -7.7705;
    const centerLng = hasCustomLng
      ? Number(rawLng)
      : targetLocation?.centerLng ?? 110.3837;

    if (!isValidCoord(centerLat, centerLng)) {
      return NextResponse.json(
        { error: "Koordinat pusat zona tidak valid." },
        { status: 400 }
      );
    }

    const rawPolygon =
      typeof body.polygonJson === "string"
        ? body.polygonJson.trim()
        : Array.isArray(body.polygon) && body.polygon.length > 0
        ? JSON.stringify(body.polygon)
        : "";

    const d = 0.0008;
    const polygonJson =
      rawPolygon ||
      JSON.stringify([
        [centerLat - d, centerLng - d],
        [centerLat - d, centerLng + d],
        [centerLat + d, centerLng + d],
        [centerLat + d, centerLng - d],
      ]);

    if (!isValidPolygonJson(polygonJson)) {
      return NextResponse.json(
        { error: "Poligon zona harus berupa array minimal 3 titik [lat, lng] valid." },
        { status: 400 }
      );
    }

    const exists = await prisma.zone.findUnique({ where: { code } });
    if (exists) {
      return NextResponse.json(
        { error: `Kode zona ${code} sudah terdaftar.` },
        { status: 409 }
      );
    }

    const zone = await prisma.zone.create({
      data: {
        code,
        name,
        description,
        color,
        polygonJson,
        centerLat,
        centerLng,
        isActive: true,
        ...(locationId ? { locationId } : {}),
      },
    });
    return NextResponse.json({ zone }, { status: 201 });
  } catch (err) {
    console.error("POST /api/zones error:", err);
    return NextResponse.json(
      { error: "Gagal membuat zona baru." },
      { status: 500 }
    );
  }
}
