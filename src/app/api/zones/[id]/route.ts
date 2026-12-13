import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { requireRole } from "@/lib/auth";

export async function PATCH(
  req: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const user = await requireRole(["ADMIN"]);
    if (!user) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }
    const { id } = await context.params;
    const body = await req.json();
    const zone = await prisma.zone.update({
      where: { id },
      data: {
        ...(body.name !== undefined ? { name: String(body.name).trim() } : {}),
        ...(body.description !== undefined
          ? { description: String(body.description).trim() }
          : {}),
        ...(body.color !== undefined
          ? { color: String(body.color).trim() }
          : {}),
        ...(body.polygonJson !== undefined
          ? { polygonJson: String(body.polygonJson) }
          : {}),
        ...(body.centerLat !== undefined
          ? { centerLat: Number(body.centerLat) }
          : {}),
        ...(body.centerLng !== undefined
          ? { centerLng: Number(body.centerLng) }
          : {}),
      },
    });
    return NextResponse.json({ zone });
  } catch (err) {
    console.error("PATCH /api/zones/[id] error:", err);
    return NextResponse.json(
      { error: "Failed to update zone." },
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
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }
    const { id } = await context.params;
    const standCount = await prisma.stand.count({ where: { zoneId: id } });
    if (standCount > 0) {
      return NextResponse.json(
        { error: "Cannot delete zone that still contains stands." },
        { status: 400 }
      );
    }
    await prisma.zone.delete({ where: { id } });
    return NextResponse.json({ ok: true });
  } catch (err) {
    console.error("DELETE /api/zones/[id] error:", err);
    return NextResponse.json(
      { error: "Cannot delete zone that still contains stands." },
      { status: 400 }
    );
  }
}
