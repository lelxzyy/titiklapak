import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { requireRole } from "@/lib/auth";
import { isValidObjectId, parseSafeJsonObject } from "@/lib/validators";

const ALLOWED_ROLES = new Set(["VISITOR", "MERCHANT", "ADMIN"]);

export async function PATCH(
  req: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const admin = await requireRole(["ADMIN"]);
    if (!admin) {
      return NextResponse.json(
        { error: "Akses ditolak. Khusus Admin." },
        { status: 401 }
      );
    }

    const { id } = await context.params;
    if (!isValidObjectId(id)) {
      return NextResponse.json(
        { error: "ID pengguna tidak valid." },
        { status: 400 }
      );
    }

    const parsed = await parseSafeJsonObject(req, 4_096);
    if (!parsed.ok) {
      return NextResponse.json({ error: parsed.error }, { status: parsed.status });
    }
    const body = parsed.data;

    let nextRole: string | undefined;
    if (body.role !== undefined) {
      if (typeof body.role !== "string") {
        return NextResponse.json(
          { error: "Peran pengguna tidak valid." },
          { status: 400 }
        );
      }
      const candidate = body.role.trim().toUpperCase();
      if (!ALLOWED_ROLES.has(candidate)) {
        return NextResponse.json(
          { error: "Peran hanya boleh VISITOR, MERCHANT, atau ADMIN." },
          { status: 400 }
        );
      }
      // Cegah admin menurunkan peran akunnya sendiri secara tidak sengaja
      if (id === admin.id && candidate !== "ADMIN") {
        return NextResponse.json(
          { error: "Admin tidak dapat menurunkan perannya sendiri." },
          { status: 400 }
        );
      }
      nextRole = candidate;
    }

    if (body.isVerified !== undefined && typeof body.isVerified !== "boolean") {
      return NextResponse.json(
        { error: "Nilai isVerified harus berupa boolean." },
        { status: 400 }
      );
    }

    const updated = await prisma.user.update({
      where: { id },
      data: {
        ...(nextRole !== undefined ? { role: nextRole } : {}),
        ...(typeof body.isVerified === "boolean"
          ? { isVerified: body.isVerified }
          : {}),
      },
      select: {
        id: true,
        name: true,
        email: true,
        role: true,
        phone: true,
        isVerified: true,
      },
    });
    return NextResponse.json({ user: updated });
  } catch (err) {
    if ((err as { code?: string })?.code === "P2025") {
      return NextResponse.json(
        { error: "Pengguna tidak ditemukan." },
        { status: 404 }
      );
    }
    console.error("PATCH /api/admin/users/[id] error:", err);
    return NextResponse.json(
      { error: "Gagal memperbarui data pengguna." },
      { status: 500 }
    );
  }
}
