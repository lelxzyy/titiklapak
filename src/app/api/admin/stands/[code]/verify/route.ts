import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { requireRole } from "@/lib/auth";
import { parseSafeJsonObject } from "@/lib/validators";

export async function PATCH(
  req: Request,
  context: { params: Promise<{ code: string }> }
) {
  try {
    const admin = await requireRole(["ADMIN"]);
    if (!admin) {
      return NextResponse.json(
        { error: "Akses ditolak. Khusus Admin." },
        { status: 401 }
      );
    }
    const { code } = await context.params;
    const parsed = await parseSafeJsonObject(req, 4_096);
    if (!parsed.ok) {
      return NextResponse.json({ error: parsed.error }, { status: parsed.status });
    }
    const stand = await prisma.stand.update({
      where: { code: code.toUpperCase() },
      data: { isVerified: Boolean(parsed.data.isVerified) },
    });
    return NextResponse.json({ stand });
  } catch (err) {
    console.error("PATCH /api/admin/stands/[code]/verify error:", err);
    return NextResponse.json(
      { error: "Gagal memperbarui status verifikasi booth." },
      { status: 500 }
    );
  }
}
