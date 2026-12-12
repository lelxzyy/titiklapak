import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { requireRole } from "@/lib/auth";

export async function PATCH(
  req: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const user = await requireRole(["MERCHANT", "ADMIN"]);
    if (!user) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const { id } = await context.params;
    const existing = await prisma.product.findUnique({
      where: { id },
      include: { stand: true },
    });
    if (!existing) {
      return NextResponse.json({ error: "Product not found." }, { status: 404 });
    }
    if (user.role === "MERCHANT" && existing.stand.merchantId !== user.id) {
      return NextResponse.json({ error: "Forbidden" }, { status: 403 });
    }

    const body = await req.json();
    const nextQty =
      body.stockQty !== undefined
        ? Math.max(0, Math.round(Number(body.stockQty)))
        : existing.stockQty;

    let nextStatus =
      body.stockStatus !== undefined
        ? String(body.stockStatus)
        : existing.stockStatus;

    // Auto-sync stock status if quantity changed without explicit status override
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
        ...(body.name !== undefined ? { name: String(body.name).trim() } : {}),
        ...(body.price !== undefined
          ? { price: Math.max(0, Math.round(Number(body.price))) }
          : {}),
        ...(body.description !== undefined
          ? { description: String(body.description).trim() }
          : {}),
        ...(body.image !== undefined
          ? { image: String(body.image).trim() }
          : {}),
        stockQty: nextQty,
        stockStatus: nextStatus,
        ...(stockChanged ? { stockUpdatedAt: new Date() } : {}),
      },
    });

    return NextResponse.json({ product });
  } catch (err) {
    console.error("PATCH /api/products/[id] error:", err);
    return NextResponse.json(
      { error: "Failed to update product." },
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
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }
    const { id } = await context.params;
    const existing = await prisma.product.findUnique({
      where: { id },
      include: { stand: true },
    });
    if (!existing) {
      return NextResponse.json({ error: "Product not found." }, { status: 404 });
    }
    if (user.role === "MERCHANT" && existing.stand.merchantId !== user.id) {
      return NextResponse.json({ error: "Forbidden" }, { status: 403 });
    }
    await prisma.product.delete({ where: { id } });
    return NextResponse.json({ ok: true });
  } catch (err) {
    console.error("DELETE /api/products/[id] error:", err);
    return NextResponse.json(
      { error: "Failed to delete product." },
      { status: 500 }
    );
  }
}
