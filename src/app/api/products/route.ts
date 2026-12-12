import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { requireRole } from "@/lib/auth";

export async function GET(req: Request) {
  const { searchParams } = new URL(req.url);
  const standId = searchParams.get("standId");
  const products = await prisma.product.findMany({
    where: standId ? { standId } : undefined,
    include: {
      stand: { select: { id: true, code: true, name: true } },
    },
    orderBy: { createdAt: "desc" },
  });
  return NextResponse.json({ products });
}

export async function POST(req: Request) {
  try {
    const user = await requireRole(["MERCHANT", "ADMIN"]);
    if (!user) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const body = await req.json();
    const standId = String(body.standId ?? "");
    const stand = await prisma.stand.findUnique({ where: { id: standId } });
    if (!stand) {
      return NextResponse.json({ error: "Stand not found." }, { status: 404 });
    }
    if (user.role === "MERCHANT" && stand.merchantId !== user.id) {
      return NextResponse.json({ error: "Forbidden" }, { status: 403 });
    }

    const stockQty = Math.max(0, Number(body.stockQty ?? 0));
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
        name: String(body.name ?? "Produk Baru").trim(),
        price: Math.max(0, Math.round(Number(body.price ?? 0))),
        description: String(body.description ?? "").trim(),
        image: String(body.image ?? stand.image).trim(),
        stockQty,
        stockStatus,
        stockUpdatedAt: new Date(),
      },
    });

    return NextResponse.json({ product }, { status: 201 });
  } catch (err) {
    console.error("POST /api/products error:", err);
    return NextResponse.json(
      { error: "Failed to create product." },
      { status: 500 }
    );
  }
}
