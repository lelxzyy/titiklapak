import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { requireRole } from "@/lib/auth";

export async function POST(req: Request) {
  try {
    const user = await requireRole(["ADMIN"]);
    if (!user) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }
    const body = await req.json();
    const zone = await prisma.zone.create({
      data: {
        code: String(body.code ?? "").trim().toUpperCase(),
        name: String(body.name ?? "").trim(),
        description: String(body.description ?? "").trim(),
        color: String(body.color ?? "#C7432B").trim(),
        polygonJson:
          typeof body.polygonJson === "string"
            ? body.polygonJson
            : JSON.stringify(body.polygon ?? []),
        centerLat: Number(body.centerLat ?? -7.7705),
        centerLng: Number(body.centerLng ?? 110.3837),
      },
    });
    return NextResponse.json({ zone }, { status: 201 });
  } catch (err) {
    console.error("POST /api/zones error:", err);
    return NextResponse.json(
      { error: "Failed to create zone." },
      { status: 500 }
    );
  }
}
