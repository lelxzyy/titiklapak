import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { requireRole } from "@/lib/auth";
import {
  asStrictString,
  isSafeImageUrl,
  isValidHexColor,
  isValidObjectId,
  parseSafeJsonObject,
} from "@/lib/validators";

export async function PATCH(
  req: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const user = await requireRole(["ADMIN"]);
    if (!user) {
      return NextResponse.json(
        { error: "Akses ditolak. Khusus Admin." },
        { status: 401 }
      );
    }
    const { id } = await context.params;
    if (!isValidObjectId(id)) {
      return NextResponse.json(
        { error: "ID kategori tidak valid." },
        { status: 400 }
      );
    }

    const parsed = await parseSafeJsonObject(req, 260_000);
    if (!parsed.ok) {
      return NextResponse.json({ error: parsed.error }, { status: parsed.status });
    }
    const body = parsed.data;

    let nextName: string | undefined;
    if (body.name !== undefined) {
      const s = asStrictString(body.name)?.trim() ?? "";
      if (s.length < 2 || s.length > 50) {
        return NextResponse.json(
          { error: "Nama kategori wajib 2–50 karakter." },
          { status: 400 }
        );
      }
      nextName = s;
    }

    let nextImage: string | undefined;
    if (body.image !== undefined) {
      const s = asStrictString(body.image)?.trim() ?? "";
      if (!isSafeImageUrl(s)) {
        return NextResponse.json(
          { error: "URL gambar kategori tidak valid." },
          { status: 400 }
        );
      }
      nextImage = s;
    }

    let nextColor: string | undefined;
    if (body.accentColor !== undefined) {
      const s = asStrictString(body.accentColor)?.trim() ?? "";
      if (!isValidHexColor(s)) {
        return NextResponse.json(
          { error: "Warna kategori harus format hex (mis. #F2A81D)." },
          { status: 400 }
        );
      }
      nextColor = s;
    }

    const category = await prisma.category.update({
      where: { id },
      data: {
        ...(nextName !== undefined ? { name: nextName } : {}),
        ...(nextImage !== undefined ? { image: nextImage } : {}),
        ...(nextColor !== undefined ? { accentColor: nextColor } : {}),
      },
    });
    return NextResponse.json({ category });
  } catch (err) {
    if ((err as { code?: string })?.code === "P2025") {
      return NextResponse.json(
        { error: "Kategori tidak ditemukan." },
        { status: 404 }
      );
    }
    console.error("PATCH /api/categories/[id] error:", err);
    return NextResponse.json(
      { error: "Gagal memperbarui kategori." },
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
      return NextResponse.json(
        { error: "Akses ditolak. Khusus Admin." },
        { status: 401 }
      );
    }
    const { id } = await context.params;
    if (!isValidObjectId(id)) {
      return NextResponse.json(
        { error: "ID kategori tidak valid." },
        { status: 400 }
      );
    }
    const standCount = await prisma.stand.count({ where: { categoryId: id } });
    if (standCount > 0) {
      return NextResponse.json(
        { error: "Kategori yang masih memiliki booth tidak dapat dihapus." },
        { status: 400 }
      );
    }
    await prisma.category.delete({ where: { id } });
    return NextResponse.json({ ok: true });
  } catch (err) {
    if ((err as { code?: string })?.code === "P2025") {
      return NextResponse.json(
        { error: "Kategori tidak ditemukan." },
        { status: 404 }
      );
    }
    console.error("DELETE /api/categories/[id] error:", err);
    return NextResponse.json(
      { error: "Gagal menghapus kategori." },
      { status: 400 }
    );
  }
}
