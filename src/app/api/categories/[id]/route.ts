import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { requireRole } from "@/lib/auth";
import { isCategoryActive } from "@/lib/stand-visibility";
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

    let nextIsActive: boolean | undefined;
    if (body.isActive !== undefined) {
      if (typeof body.isActive !== "boolean") {
        return NextResponse.json(
          { error: "Nilai isActive harus berupa boolean." },
          { status: 400 }
        );
      }
      if (!body.isActive) {
        const allCategories = await prisma.category.findMany({
          select: { id: true, isActive: true },
        });
        const otherActiveCount = allCategories.filter(
          (c) => c.id !== id && isCategoryActive(c)
        ).length;
        if (otherActiveCount === 0) {
          return NextResponse.json(
            { error: "Minimal harus ada 1 kategori UMKM yang aktif." },
            { status: 400 }
          );
        }
      }
      nextIsActive = body.isActive;
    }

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
        ...(nextIsActive !== undefined ? { isActive: nextIsActive } : {}),
        ...(nextName !== undefined ? { name: nextName } : {}),
        ...(nextImage !== undefined ? { image: nextImage } : {}),
        ...(nextColor !== undefined ? { accentColor: nextColor } : {}),
      },
      include: { _count: { select: { stands: true } } },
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

    const allCategories = await prisma.category.findMany({
      select: { id: true, name: true, isActive: true },
    });
    const target = allCategories.find((c) => c.id === id);
    if (!target) {
      return NextResponse.json(
        { error: "Kategori tidak ditemukan." },
        { status: 404 }
      );
    }
    if (allCategories.length <= 1) {
      return NextResponse.json(
        { error: "Minimal harus tersisa 1 kategori di sistem." },
        { status: 400 }
      );
    }
    const otherActiveCount = allCategories.filter(
      (c) => c.id !== id && isCategoryActive(c)
    ).length;
    if (otherActiveCount === 0) {
      return NextResponse.json(
        {
          error:
            "Aktifkan kategori lain terlebih dahulu sebelum menghapus satu-satunya kategori aktif.",
        },
        { status: 400 }
      );
    }

    const stands = await prisma.stand.findMany({
      where: { categoryId: id },
      select: { id: true, code: true },
    });
    const standIds = stands.map((s) => s.id);
    const standCodes = stands.map((s) => s.code);

    const force = new URL(req.url).searchParams.get("force") === "true";
    if (!force && stands.length > 0) {
      return NextResponse.json(
        {
          error:
            "Kategori masih memiliki booth. Kirim ?force=true setelah konfirmasi admin.",
        },
        { status: 409 }
      );
    }

    if (standCodes.length > 0) {
      await prisma.questStamp.deleteMany({
        where: { standCode: { in: standCodes } },
      });
    }
    if (standIds.length > 0) {
      await prisma.bookmark.deleteMany({
        where: { standId: { in: standIds } },
      });
      await prisma.product.deleteMany({
        where: { standId: { in: standIds } },
      });
      await prisma.stand.deleteMany({
        where: { id: { in: standIds } },
      });
    }

    await prisma.category.delete({ where: { id } });
    return NextResponse.json({
      ok: true,
      deletedStands: standIds.length,
    });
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
      { status: 500 }
    );
  }
}
