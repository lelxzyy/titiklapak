import { NextResponse } from "next/server";
import { ensureSeeded, prisma } from "@/lib/db";
import { requireRole } from "@/lib/auth";
import { isCategoryActive } from "@/lib/stand-visibility";
import {
  asStrictString,
  isSafeImageUrl,
  isValidHexColor,
  parseSafeJsonObject,
} from "@/lib/validators";

export async function GET() {
  try {
    await ensureSeeded();
    const rawCategories = await prisma.category.findMany({
      include: {
        _count: { select: { stands: { where: { isVerified: true } } } },
      },
      orderBy: { name: "asc" },
    });
    const categories = rawCategories.filter(isCategoryActive);
    return NextResponse.json({ categories });
  } catch (err) {
    console.error("GET /api/categories error:", err);
    return NextResponse.json(
      { error: "Gagal memuat daftar kategori." },
      { status: 500 }
    );
  }
}

export async function POST(req: Request) {
  try {
    const user = await requireRole(["ADMIN"]);
    if (!user) {
      return NextResponse.json(
        { error: "Akses ditolak. Khusus Admin." },
        { status: 401 }
      );
    }

    const parsed = await parseSafeJsonObject(req, 260_000);
    if (!parsed.ok) {
      return NextResponse.json({ error: parsed.error }, { status: parsed.status });
    }
    const body = parsed.data;
    const name = (asStrictString(body.name) ?? "").trim();
    const rawSlug = asStrictString(body.slug) ?? name;
    const slug = rawSlug
      .trim()
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-|-$/g, "");
    const image = (asStrictString(body.image) ?? "/images/bakso-bakar.jpg").trim();
    const accentColor = (asStrictString(body.accentColor) ?? "#F2A81D").trim();

    if (name.length < 2 || name.length > 50 || !slug) {
      return NextResponse.json(
        { error: "Nama kategori wajib 2–50 karakter." },
        { status: 400 }
      );
    }
    if (!isSafeImageUrl(image)) {
      return NextResponse.json(
        { error: "URL gambar kategori tidak valid." },
        { status: 400 }
      );
    }
    if (!isValidHexColor(accentColor)) {
      return NextResponse.json(
        { error: "Warna kategori harus format hex (mis. #F2A81D)." },
        { status: 400 }
      );
    }

    const exists = await prisma.category.findUnique({ where: { slug } });
    if (exists) {
      return NextResponse.json(
        { error: `Kategori "${name}" sudah ada.` },
        { status: 409 }
      );
    }

    const category = await prisma.category.create({
      data: { name, slug, image, accentColor, isActive: true },
    });
    return NextResponse.json({ category }, { status: 201 });
  } catch (err) {
    console.error("POST /api/categories error:", err);
    return NextResponse.json(
      { error: "Gagal menambahkan kategori." },
      { status: 500 }
    );
  }
}
