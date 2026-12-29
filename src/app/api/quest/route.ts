import { NextResponse } from "next/server";
import { ensureSeeded, prisma } from "@/lib/db";
import { getSessionUser } from "@/lib/auth";
import {
  asStrictString,
  haversineMeters,
  parseSafeJsonObject,
} from "@/lib/validators";

/** Radius maksimal check-in Pasar Quest agar stempel hanya bisa diklaim di lokasi Sunmor. */
const MAX_CHECKIN_DISTANCE_METERS = 250;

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
      { error: "Gagal memuat data Pasar Quest." },
      { status: 500 }
    );
  }
}

export async function POST(req: Request) {
  try {
    const user = await getSessionUser();
    if (!user) {
      return NextResponse.json(
        { error: "Masuk dulu untuk menyimpan stempel ke akun." },
        { status: 401 }
      );
    }

    await ensureSeeded();
    const parsed = await parseSafeJsonObject(req, 4_096);
    if (!parsed.ok) {
      return NextResponse.json({ error: parsed.error }, { status: parsed.status });
    }
    const body = parsed.data;
    const standCode = (asStrictString(body.standCode) ?? "").trim().toUpperCase();
    const lat = Number(body.lat);
    const lng = Number(body.lng);

    if (
      !Number.isFinite(lat) ||
      !Number.isFinite(lng) ||
      lat < -90 ||
      lat > 90 ||
      lng < -180 ||
      lng > 180
    ) {
      return NextResponse.json(
        {
          error:
            "Izin lokasi GPS wajib aktif untuk verifikasi check-in di lokasi booth.",
          code: "GPS_REQUIRED",
        },
        { status: 400 }
      );
    }

    const stand = await prisma.stand.findUnique({
      where: { code: standCode },
      include: { zone: true },
    });

    if (!stand) {
      return NextResponse.json(
        { error: "Booth tidak ditemukan." },
        { status: 404 }
      );
    }

    const distanceMeters = Math.round(
      haversineMeters(lat, lng, stand.lat, stand.lng)
    );
    if (distanceMeters > MAX_CHECKIN_DISTANCE_METERS) {
      const distLabel =
        distanceMeters >= 1000
          ? `${(distanceMeters / 1000).toFixed(1)} km`
          : `${distanceMeters} m`;
      return NextResponse.json(
        {
          error: `Kamu berada ±${distLabel} dari booth ini. Dekati area booth (maks. ${MAX_CHECKIN_DISTANCE_METERS} m) untuk klaim stempel!`,
          code: "TOO_FAR",
          distanceMeters,
          maxDistanceMeters: MAX_CHECKIN_DISTANCE_METERS,
        },
        { status: 403 }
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
        distanceMeters,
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
        distanceMeters,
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
