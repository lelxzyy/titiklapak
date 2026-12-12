import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { requireRole } from "@/lib/auth";

export async function PATCH(
  req: Request,
  context: { params: Promise<{ code: string }> }
) {
  try {
    const admin = await requireRole(["ADMIN"]);
    if (!admin) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }
    const { code } = await context.params;
    const body = await req.json();
    const stand = await prisma.stand.update({
      where: { code: code.toUpperCase() },
      data: { isVerified: Boolean(body.isVerified) },
    });
    return NextResponse.json({ stand });
  } catch (err) {
    console.error("PATCH /api/admin/stands/[code]/verify error:", err);
    return NextResponse.json(
      { error: "Failed to verify stand." },
      { status: 500 }
    );
  }
}
