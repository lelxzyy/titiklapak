import { NextResponse } from "next/server";
import { ensureSeeded, prisma } from "@/lib/db";
import { requireRole } from "@/lib/auth";
import { isLocationActive } from "@/lib/stand-visibility";
import {
  asStrictString,
  isValidCoord,
  isValidPolygonJson,
  parseSafeJsonObject,
} from "@/lib/validators";

export async function GET() {
  try {
    await ensureSeeded();
    const rawLocations = await prisma.location.findMany({
      include: {
        _count: {
          select: { stands: { where: { isVerified: true } }, zones: true },
        },
      },
      orderBy: { createdAt: "asc" },
    });
    const locations = rawLocations.filter(isLocationActive);
    return NextResponse.json({ locations });
  } catch (err) {
    console.error("GET /api/locations error:", err);
    return NextResponse.json(
      { error: "Gagal memuat daftar kawasan." },
      { status: 500 }
    );
  }
}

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
    const name = (asStrictString(body.name) ?? "").trim();
    const city = (asStrictString(body.city) ?? "Yogyakarta").trim();
    const description = (asStrictString(body.description) ?? "").trim().slice(0, 500);
    const centerLat = Number(body.centerLat ?? -7.7705);
    const centerLng = Number(body.centerLng ?? 110.3837);
    const defaultZoom = Number(body.defaultZoom ?? 16);
    const rawSlug = asStrictString(body.slug) ?? name;
    const slug = rawSlug
      .trim()
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-|-$/g, "");

    if (name.length < 2 || name.length > 100 || !slug) {
      return NextResponse.json(
        { error: "Nama kawasan wajib 2–100 karakter." },
        { status: 400 }
      );
    }
    if (city.length < 2 || city.length > 80) {
      return NextResponse.json(
        { error: "Nama kota/area wajib 2–80 karakter." },
        { status: 400 }
      );
    }
    if (!isValidCoord(centerLat, centerLng)) {
      return NextResponse.json(
        { error: "Koordinat pusat kawasan tidak valid." },
        { status: 400 }
      );
    }
    if (!Number.isFinite(defaultZoom) || defaultZoom < 10 || defaultZoom > 20) {
      return NextResponse.json(
        { error: "Zoom default harus antara 10 sampai 20." },
        { status: 400 }
      );
    }

    const exists = await prisma.location.findUnique({ where: { slug } });
    if (exists) {
      return NextResponse.json(
        { error: `Slug kawasan "${slug}" sudah terdaftar.` },
        { status: 409 }
      );
    }

    const d = 0.0014;
    const defaultPoly = [
      [centerLat - d, centerLng - d],
      [centerLat - d, centerLng + d],
      [centerLat + d, centerLng + d],
      [centerLat + d, centerLng - d],
    ];

    const customPoly =
      typeof body.boundaryJson === "string" && body.boundaryJson.trim()
        ? body.boundaryJson.trim()
        : null;
    if (customPoly && !isValidPolygonJson(customPoly)) {
      return NextResponse.json(
        { error: "Format boundaryJson harus array minimal 3 titik [lat, lng]." },
        { status: 400 }
      );
    }

    const location = await prisma.location.create({
      data: {
        slug,
        name,
        city,
        description:
          description || `Kawasan UMKM & pasar rakyat ${name} di ${city}.`,
        centerLat,
        centerLng,
        defaultZoom: Math.round(defaultZoom),
        boundaryJson: customPoly ?? JSON.stringify(defaultPoly),
        isActive: true,
      },
    });

    return NextResponse.json({ location }, { status: 201 });
  } catch (err) {
    console.error("POST /api/locations error:", err);
    return NextResponse.json(
      { error: "Gagal menambahkan kawasan baru." },
      { status: 500 }
    );
  }
}
