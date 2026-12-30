import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { requireRole } from "@/lib/auth";
import {
  checkPersistentRateLimit,
  hitPersistentRateLimit,
} from "@/lib/rate-limit";
import {
  asStrictString,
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

    const rateKey = `products:mutate:${user.id}`;
    const rl = await checkPersistentRateLimit(rateKey, 60);
    if (rl.limited) {
      return NextResponse.json(
        { error: "Terlalu banyak perubahan produk. Tunggu sebentar ya." },
        { status: 429, headers: { "Retry-After": String(rl.retryAfterSeconds) } }
      );
    }
    await hitPersistentRateLimit(rateKey, 5 * 60_000, 60);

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

    const parsed = await parseSafeJsonObject(req, 260_000);
    if (!parsed.ok) {
      return NextResponse.json({ error: parsed.error }, { status: parsed.status });
    }
    const body = parsed.data;

    let nextName: string | undefined;
    if (body.name !== undefined) {
      const v = asStrictString(body.name);
      if (v === null) {
        return NextResponse.json(
          { error: "Nama produk tidak valid." },
          { status: 400 }
        );
      }
      nextName = v.trim();
      if (nextName.length < 2 || nextName.length > 80) {
        return NextResponse.json(
          { error: "Nama produk harus 2–80 karakter." },
          { status: 400 }
        );
      }
    }

    let nextDesc: string | undefined;
    if (body.description !== undefined) {
      const v = asStrictString(body.description);
      if (v === null) {
        return NextResponse.json(
          { error: "Deskripsi produk tidak valid." },
          { status: 400 }
        );
      }
      nextDesc = v.trim();
      if (nextDesc.length > 300) {
        return NextResponse.json(
          { error: "Deskripsi produk maksimal 300 karakter." },
          { status: 400 }
        );
      }
    }

    let nextImage: string | undefined;
    if (body.image !== undefined) {
      const v = asStrictString(body.image);
      if (v === null || !isSafeImageUrl(v.trim())) {
        return NextResponse.json(
          { error: "URL gambar produk tidak valid." },
          { status: 400 }
        );
      }
      nextImage = v.trim();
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

    let nextStatus = existing.stockStatus;
    if (body.stockStatus !== undefined) {
      const v = asStrictString(body.stockStatus)?.trim() ?? "";
      if (!["AVAILABLE", "LIMITED_STOCK", "SOLD_OUT"].includes(v)) {
        return NextResponse.json(
          { error: "Status stok tidak valid." },
          { status: 400 }
        );
      }
      nextStatus = v;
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
    if ((err as { code?: string })?.code === "P2025") {
      return NextResponse.json(
        { error: "Produk tidak ditemukan." },
        { status: 404 }
      );
    }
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

    const rateKey = `products:mutate:${user.id}`;
    const rl = await checkPersistentRateLimit(rateKey, 60);
    if (rl.limited) {
      return NextResponse.json(
        { error: "Terlalu banyak perubahan produk. Tunggu sebentar ya." },
        { status: 429, headers: { "Retry-After": String(rl.retryAfterSeconds) } }
      );
    }
    await hitPersistentRateLimit(rateKey, 5 * 60_000, 60);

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
    if ((err as { code?: string })?.code === "P2025") {
      return NextResponse.json(
        { error: "Produk tidak ditemukan." },
        { status: 404 }
      );
    }
    console.error("DELETE /api/products/[id] error:", err);
    return NextResponse.json(
      { error: "Gagal menghapus produk." },
      { status: 500 }
    );
  }
}
