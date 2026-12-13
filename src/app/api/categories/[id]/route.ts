import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { requireRole } from "@/lib/auth";

export async function PATCH(
  req: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const user = await requireRole(["ADMIN"]);
    if (!user) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }
    const { id } = await context.params;
    const body = await req.json();
    const category = await prisma.category.update({
      where: { id },
      data: {
        ...(body.name !== undefined ? { name: String(body.name).trim() } : {}),
        ...(body.image !== undefined
          ? { image: String(body.image).trim() }
          : {}),
        ...(body.accentColor !== undefined
          ? { accentColor: String(body.accentColor).trim() }
          : {}),
      },
    });
    return NextResponse.json({ category });
  } catch (err) {
    console.error("PATCH /api/categories/[id] error:", err);
    return NextResponse.json(
      { error: "Failed to update category." },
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
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }
    const { id } = await context.params;
    const standCount = await prisma.stand.count({ where: { categoryId: id } });
    if (standCount > 0) {
      return NextResponse.json(
        { error: "Cannot delete category that still has stands." },
        { status: 400 }
      );
    }
    await prisma.category.delete({ where: { id } });
    return NextResponse.json({ ok: true });
  } catch (err) {
    console.error("DELETE /api/categories/[id] error:", err);
    return NextResponse.json(
      { error: "Cannot delete category that still has stands." },
      { status: 400 }
    );
  }
}
