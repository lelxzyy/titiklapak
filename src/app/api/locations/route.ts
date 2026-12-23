import { NextResponse } from "next/server";
import { ensureSeeded, prisma } from "@/lib/db";
import { requireRole } from "@/lib/auth";

export async function GET() {
  try {
    await ensureSeeded();
    const locations = await prisma.location.findMany({
      include: {
        _count: { select: { stands: true, zones: true } },
      },
      orderBy: { createdAt: "asc" },
    });
    return NextResponse.json({ locations });
  } catch (err) {
    console.error("GET /api/locations error:", err);
    return NextResponse.json(
      { error: "Failed to load locations." },
      { status: 500 }
    );
  }
}

export async function POST(req: Request) {
  try {
    const user = await requireRole(["ADMIN"]);
    if (!user) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const body = await req.json();
    const name = String(body.name ?? "").trim();
    const city = String(body.city ?? "Yogyakarta").trim();
    const description = String(body.description ?? "").trim();
    const centerLat = Number(body.centerLat ?? -7.7705);
    const centerLng = Number(body.centerLng ?? 110.3837);
    const defaultZoom = Number(body.defaultZoom ?? 16);
    const slug = String(body.slug ?? name)
      .trim()
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-|-$/g, "");

    if (!name || !slug) {
      return NextResponse.json(
        { error: "Nama lokasi wajib diisi." },
        { status: 400 }
      );
    }

    const exists = await prisma.location.findUnique({ where: { slug } });
    if (exists) {
      return NextResponse.json(
        { error: `Slug lokasi "${slug}" sudah terdaftar.` },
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

    const location = await prisma.location.create({
      data: {
        slug,
        name,
        city,
        description:
          description || `Kawasan UMKM & pasar rakyat ${name} di ${city}.`,
        centerLat,
        centerLng,
        defaultZoom,
        boundaryJson:
          typeof body.boundaryJson === "string" && body.boundaryJson.trim()
            ? body.boundaryJson
            : JSON.stringify(defaultPoly),
      },
    });

    return NextResponse.json({ location }, { status: 201 });
  } catch (err) {
    console.error("POST /api/locations error:", err);
    return NextResponse.json(
      { error: "Failed to create location." },
      { status: 500 }
    );
  }
}
