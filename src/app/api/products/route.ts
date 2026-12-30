import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { requireRole } from "@/lib/auth";
import {
  asStrictString,
  isSafeImageUrl,
  isValidObjectId,
  parseSafeJsonObject,
} from "@/lib/validators";

export async function GET(req: Request) {
  try {
    const { searchParams } = new URL(req.url);
    const standId = searchParams.get("standId");
    if (standId && !isValidObjectId(standId)) {
      return NextResponse.json(
        { error: "ID booth tidak valid." },
        { status: 400 }
      );
    }
    const products = await prisma.product.findMany({
      where: { ...(standId ? { standId } : {}), stand: { isVerified: true } },
      include: {
        stand: { select: { id: true, code: true, name: true } },
      },
      orderBy: { createdAt: "desc" },
    });
    return NextResponse.json({ products });
  } catch (err) {
    console.error("GET /api/products error:", err);
    return NextResponse.json(
      { error: "Gagal memuat daftar produk." },
      { status: 500 }
    );
  }
}

export async function POST(req: Request) {
  try {
    const user = await requireRole(["MERCHANT", "ADMIN"]);
    if (!user) {
      return NextResponse.json(
        { error: "Silakan masuk terlebih dahulu." },
        { status: 401 }
      );
    }

    const parsed = await parseSafeJsonObject(req, 8_192);
    if (!parsed.ok) {
      return NextResponse.json({ error: parsed.error }, { status: parsed.status });
    }
    const body = parsed.data;
    const standId = (asStrictString(body.standId) ?? "").trim();
    if (!isValidObjectId(standId)) {
      return NextResponse.json(
        { error: "ID booth tidak valid." },
        { status: 400 }
      );
    }
    const stand = await prisma.stand.findUnique({ where: { id: standId } });
    if (!stand) {
      return NextResponse.json(
        { error: "Booth tidak ditemukan." },
        { status: 404 }
      );
    }
    if (user.role === "MERCHANT" && stand.merchantId !== user.id) {
      return NextResponse.json(
        { error: "Anda tidak memiliki izin menambah produk di booth ini." },
        { status: 403 }
      );
    }

    const name = String(body.name ?? "").trim();
    if (name.length < 2 || name.length > 80) {
      return NextResponse.json(
        { error: "Nama produk harus 2–80 karakter." },
        { status: 400 }
      );
    }

    const description = String(body.description ?? "").trim();
    if (description.length > 300) {
      return NextResponse.json(
        { error: "Deskripsi produk maksimal 300 karakter." },
        { status: 400 }
      );
    }

    const rawPrice = Number(body.price ?? 0);
    if (!Number.isFinite(rawPrice) || rawPrice < 0 || rawPrice > 50_000_000) {
      return NextResponse.json(
        { error: "Harga produk tidak valid (Rp 0 – Rp 50.000.000)." },
        { status: 400 }
      );
    }

    const rawStock = Number(body.stockQty ?? 0);
    if (!Number.isFinite(rawStock) || rawStock < 0 || rawStock > 10_000) {
      return NextResponse.json(
        { error: "Jumlah stok tidak valid (0 – 10.000)." },
        { status: 400 }
      );
    }

    const image = String(body.image ?? stand.image).trim();
    if (!isSafeImageUrl(image)) {
      return NextResponse.json(
        { error: "URL gambar produk tidak valid." },
        { status: 400 }
      );
    }

    const stockQty = Math.round(rawStock);
    let stockStatus = String(body.stockStatus ?? "");
    if (!["AVAILABLE", "LIMITED_STOCK", "SOLD_OUT"].includes(stockStatus)) {
      stockStatus =
        stockQty === 0
          ? "SOLD_OUT"
          : stockQty <= 10
          ? "LIMITED_STOCK"
          : "AVAILABLE";
    }

    const product = await prisma.product.create({
      data: {
        standId,
        name,
        price: Math.round(rawPrice),
        description,
        image,
        stockQty,
        stockStatus,
        stockUpdatedAt: new Date(),
      },
    });

    return NextResponse.json({ product }, { status: 201 });
  } catch (err) {
    console.error("POST /api/products error:", err);
    return NextResponse.json(
      { error: "Gagal menambahkan produk." },
      { status: 500 }
    );
  }
}
