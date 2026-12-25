import { NextResponse } from "next/server";
import { ensureSeeded, prisma } from "@/lib/db";
import { getSessionUser } from "@/lib/auth";

export async function GET() {
  try {
    await ensureSeeded();
    const user = await getSessionUser();

    const zones = await prisma.zone.findMany({
      include: { location: { select: { name: true, slug: true } } },
      orderBy: { code: "asc" },
    });

    const stamps = user
      ? await prisma.questStamp.findMany({
          where: { userId: user.id },
          include: { zone: true },
          orderBy: { createdAt: "desc" },
        })
      : [];

    return NextResponse.json({
      authenticated: Boolean(user),
      userName: user?.name ?? null,
      zones,
      stamps,
    });
  } catch (err) {
    console.error("GET /api/quest error:", err);
    return NextResponse.json(
      { error: "Failed to load quest data." },
      { status: 500 }
    );
  }
}

export async function POST(req: Request) {
  try {
    const user = await getSessionUser();
    if (!user) {
      return NextResponse.json(
        { error: "Login untuk menyimpan stempel ke akun." },
        { status: 401 }
      );
    }

    await ensureSeeded();
    const body = await req.json();
    const standCode = String(body.standCode ?? "").trim().toUpperCase();

    const stand = await prisma.stand.findUnique({
      where: { code: standCode },
      include: { zone: true },
    });

    if (!stand) {
      return NextResponse.json(
        { error: "Stand tidak ditemukan." },
        { status: 404 }
      );
    }

    const existing = await prisma.questStamp.findUnique({
      where: {
        userId_zoneId: {
          userId: user.id,
          zoneId: stand.zoneId,
        },
      },
    });

    if (existing) {
      return NextResponse.json({
        alreadyCollected: true,
        stamp: existing,
        zone: stand.zone,
      });
    }

    const stamp = await prisma.questStamp.create({
      data: {
        userId: user.id,
        zoneId: stand.zoneId,
        standCode: stand.code,
        standName: stand.name,
      },
      include: { zone: true },
    });

    return NextResponse.json(
      {
        alreadyCollected: false,
        stamp,
        zone: stand.zone,
      },
      { status: 201 }
    );
  } catch (err) {
    console.error("POST /api/quest error:", err);
    return NextResponse.json(
      { error: "Gagal menyimpan stempel." },
      { status: 500 }
    );
  }
}
