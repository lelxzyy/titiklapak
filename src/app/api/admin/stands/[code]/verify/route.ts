import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { requireRole } from "@/lib/auth";
import { asStrictString, parseSafeJsonObject } from "@/lib/validators";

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
    if (typeof parsed.data.isVerified !== "boolean") {
      return NextResponse.json(
        { error: "Nilai isVerified harus berupa boolean." },
        { status: 400 }
      );
    }

    const isVerified = parsed.data.isVerified;
    const rawReason = asStrictString(parsed.data.rejectionReason)?.trim() ?? "";
    if (!isVerified && rawReason.length > 180) {
      return NextResponse.json(
        { error: "Alasan penolakan maksimal 180 karakter." },
        { status: 400 }
      );
    }

    const upperCode = code.toUpperCase();
    const existing = await prisma.stand.findUnique({
      where: { code: upperCode },
      select: { statusNote: true },
    });
    if (!existing) {
      return NextResponse.json(
        { error: "Booth tidak ditemukan." },
        { status: 404 }
      );
    }

    let nextStatusNote = existing.statusNote;
    if (!isVerified && rawReason) {
      nextStatusNote = `[Ditolak Admin] ${rawReason}`;
    } else if (
      isVerified &&
      existing.statusNote?.startsWith("[Ditolak Admin]")
    ) {
      nextStatusNote = null;
    }

    const stand = await prisma.stand.update({
      where: { code: upperCode },
      data: {
        isVerified,
        statusNote: nextStatusNote,
        statusUpdatedAt: new Date(),
      },
    });
    return NextResponse.json({ stand });
  } catch (err) {
    if ((err as { code?: string })?.code === "P2025") {
      return NextResponse.json(
        { error: "Booth tidak ditemukan." },
        { status: 404 }
      );
    }
    console.error("PATCH /api/admin/stands/[code]/verify error:", err);
    return NextResponse.json(
      { error: "Gagal memperbarui status verifikasi booth." },
      { status: 500 }
    );
  }
}
