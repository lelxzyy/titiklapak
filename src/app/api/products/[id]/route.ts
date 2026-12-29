import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { requireRole } from "@/lib/auth";
import {
  isSafeImageUrl,
  isValidObjectId,
  parseSafeJsonObject,
} from "@/lib/validators";

export async function PATCH(
  req: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const user = await requireRole(["MERCHANT", "ADMIN"]);
    if (!user) {
      return NextResponse.json(
        { error: "Silakan masuk terlebih dahulu." },
        { status: 401 }
      );
    }

    const { id } = await context.params;
    if (!isValidObjectId(id)) {
      return NextResponse.json(
        { error: "ID produk tidak valid." },
        { status: 400 }
      );
    }
    const existing = await prisma.product.findUnique({
      where: { id },
      include: { stand: true },
    });
    if (!existing) {
      return NextResponse.json(
        { error: "Produk tidak ditemukan." },
        { status: 404 }
      );
    }
    if (user.role === "MERCHANT" && existing.stand.merchantId !== user.id) {
      return NextResponse.json(
        { error: "Anda tidak memiliki izin mengubah produk ini." },
        { status: 403 }
      );
    }

    const parsed = await parseSafeJsonObject(req, 8_192);
    if (!parsed.ok) {
      return NextResponse.json({ error: parsed.error }, { status: parsed.status });
    }
    const body = parsed.data;

    const nextName =
      body.name !== undefined ? String(body.name).trim() : undefined;
    if (nextName !== undefined && (nextName.length < 2 || nextName.length > 80)) {
      return NextResponse.json(
        { error: "Nama produk harus 2–80 karakter." },
        { status: 400 }
      );
    }

    const nextDesc =
      body.description !== undefined
        ? String(body.description).trim()
        : undefined;
    if (nextDesc !== undefined && nextDesc.length > 300) {
      return NextResponse.json(
        { error: "Deskripsi produk maksimal 300 karakter." },
        { status: 400 }
      );
    }

    const nextImage =
      body.image !== undefined ? String(body.image).trim() : undefined;
    if (nextImage !== undefined && !isSafeImageUrl(nextImage)) {
      return NextResponse.json(
        { error: "URL gambar produk tidak valid." },
        { status: 400 }
      );
    }

    let nextPrice: number | undefined;
    if (body.price !== undefined) {
      const p = Number(body.price);
      if (!Number.isFinite(p) || p < 0 || p > 50_000_000) {
        return NextResponse.json(
          { error: "Harga produk tidak valid (Rp 0 – Rp 50.000.000)." },
          { status: 400 }
        );
      }
      nextPrice = Math.round(p);
    }

    let nextQty = existing.stockQty;
    if (body.stockQty !== undefined) {
      const q = Number(body.stockQty);
      if (!Number.isFinite(q) || q < 0 || q > 10_000) {
        return NextResponse.json(
          { error: "Jumlah stok tidak valid (0 – 10.000)." },
          { status: 400 }
        );
      }
      nextQty = Math.round(q);
    }

    let nextStatus =
      body.stockStatus !== undefined
        ? String(body.stockStatus)
        : existing.stockStatus;

    if (
      body.stockStatus !== undefined &&
      !["AVAILABLE", "LIMITED_STOCK", "SOLD_OUT"].includes(nextStatus)
    ) {
      return NextResponse.json(
        { error: "Status stok tidak valid." },
        { status: 400 }
      );
    }

    if (body.stockQty !== undefined && body.stockStatus === undefined) {
      nextStatus =
        nextQty === 0
          ? "SOLD_OUT"
          : nextQty <= 10
          ? "LIMITED_STOCK"
          : "AVAILABLE";
    }

    const stockChanged =
      nextQty !== existing.stockQty || nextStatus !== existing.stockStatus;

    const product = await prisma.product.update({
      where: { id },
      data: {
        ...(nextName !== undefined ? { name: nextName } : {}),
        ...(nextPrice !== undefined ? { price: nextPrice } : {}),
        ...(nextDesc !== undefined ? { description: nextDesc } : {}),
        ...(nextImage !== undefined ? { image: nextImage } : {}),
        stockQty: nextQty,
        stockStatus: nextStatus,
        ...(stockChanged ? { stockUpdatedAt: new Date() } : {}),
      },
    });

    return NextResponse.json({ product });
  } catch (err) {
    console.error("PATCH /api/products/[id] error:", err);
    return NextResponse.json(
      { error: "Gagal memperbarui produk." },
      { status: 500 }
    );
  }
}

export async function DELETE(
  _req: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const user = await requireRole(["MERCHANT", "ADMIN"]);
    if (!user) {
      return NextResponse.json(
        { error: "Silakan masuk terlebih dahulu." },
        { status: 401 }
      );
    }
    const { id } = await context.params;
    if (!isValidObjectId(id)) {
      return NextResponse.json(
        { error: "ID produk tidak valid." },
        { status: 400 }
      );
    }
    const existing = await prisma.product.findUnique({
      where: { id },
      include: { stand: true },
    });
    if (!existing) {
      return NextResponse.json(
        { error: "Produk tidak ditemukan." },
        { status: 404 }
      );
    }
    if (user.role === "MERCHANT" && existing.stand.merchantId !== user.id) {
      return NextResponse.json(
        { error: "Anda tidak memiliki izin menghapus produk ini." },
        { status: 403 }
      );
    }
    await prisma.product.delete({ where: { id } });
    return NextResponse.json({ ok: true });
  } catch (err) {
    console.error("DELETE /api/products/[id] error:", err);
    return NextResponse.json(
      { error: "Gagal menghapus produk." },
      { status: 500 }
    );
  }
}
