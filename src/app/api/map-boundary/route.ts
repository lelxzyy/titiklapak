import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { requireRole } from "@/lib/auth";
import {
  asStrictString,
  isValidPolygonJson,
  parseSafeJsonObject,
} from "@/lib/validators";

export async function PUT(req: Request) {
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
    const name = (
      asStrictString(body.name) ?? "Kawasan Resmi Sunmor UGM"
    ).trim();
    const polygonJson =
      typeof body.polygonJson === "string"
        ? body.polygonJson.trim()
        : JSON.stringify(body.polygon ?? []);

    if (name.length < 2 || name.length > 140) {
      return NextResponse.json(
        { error: "Nama batas kawasan wajib 2–140 karakter." },
        { status: 400 }
      );
    }
    if (!isValidPolygonJson(polygonJson)) {
      return NextResponse.json(
        { error: "Poligon batas kawasan harus berupa array minimal 3 titik [lat, lng] valid." },
        { status: 400 }
      );
    }

    const existing = await prisma.mapBoundary.findFirst();
    const boundary = existing
      ? await prisma.mapBoundary.update({
          where: { id: existing.id },
          data: { name, polygonJson },
        })
      : await prisma.mapBoundary.create({
          data: { name, polygonJson },
        });

    // Sinkronkan pula Location sunmor-ugm agar batas peta publik selalu konsisten
    const ugmLoc = await prisma.location.findUnique({
      where: { slug: "sunmor-ugm" },
      select: { id: true },
    });
    if (ugmLoc) {
      await prisma.location.update({
        where: { id: ugmLoc.id },
        data: { boundaryJson: polygonJson },
      });
    }

    return NextResponse.json({ boundary });
  } catch (err) {
    console.error("PUT /api/map-boundary error:", err);
    return NextResponse.json(
      { error: "Gagal memperbarui batas peta." },
      { status: 500 }
    );
  }
}
