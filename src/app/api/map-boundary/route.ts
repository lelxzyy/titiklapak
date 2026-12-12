import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { requireRole } from "@/lib/auth";

export async function PUT(req: Request) {
  try {
    const user = await requireRole(["ADMIN"]);
    if (!user) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }
    const body = await req.json();
    const name = String(body.name ?? "Kawasan Resmi Sunmor UGM").trim();
    const polygonJson =
      typeof body.polygonJson === "string"
        ? body.polygonJson
        : JSON.stringify(body.polygon ?? []);

    const existing = await prisma.mapBoundary.findFirst();
    const boundary = existing
      ? await prisma.mapBoundary.update({
          where: { id: existing.id },
          data: { name, polygonJson },
        })
      : await prisma.mapBoundary.create({
          data: { name, polygonJson },
        });

    return NextResponse.json({ boundary });
  } catch (err) {
    console.error("PUT /api/map-boundary error:", err);
    return NextResponse.json(
      { error: "Failed to update map boundary." },
      { status: 500 }
    );
  }
}
