import { NextResponse } from "next/server";
import { ensureSeeded, prisma } from "@/lib/db";
import { getSessionUser } from "@/lib/auth";
import {
  asStrictString,
  parseSafeJsonObject,
} from "@/lib/validators";
import {
  formatMetersLabel,
  MAX_STAMP_RADIUS_METERS,
  validateStampProximity,
} from "@/lib/quest-proximity";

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
    const accuracy =
      body.accuracy !== undefined && body.accuracy !== null
        ? Number(body.accuracy)
        : undefined;

    if (
      !Number.isFinite(lat) ||
      !Number.isFinite(lng) ||
      lat < -90 ||
      lat > 90 ||
      lng < -180 ||
      lng > 180 ||
      (lat === 0 && lng === 0)
    ) {
      return NextResponse.json(
        {
          error:
            "Aktifkan izin lokasi terlebih dahulu untuk mengklaim stempel.",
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

    const proximity = validateStampProximity({
      userLat: lat,
      userLng: lng,
      standLat: stand.lat,
      standLng: stand.lng,
      accuracyMeters: accuracy,
    });

    if (!proximity.ok) {
      if (proximity.code === "LOW_ACCURACY") {
        return NextResponse.json(
          {
            error:
              "Sinyal lokasi belum stabil. Coba lagi saat kamu berada di ruang terbuka depan stand.",
            code: "LOW_ACCURACY",
            distanceMeters: proximity.distanceMeters,
            accuracyMeters: proximity.accuracyMeters,
            maxDistanceMeters: MAX_STAMP_RADIUS_METERS,
          },
          { status: 400 }
        );
      }

      const distLabel = formatMetersLabel(proximity.distanceMeters ?? 0);
      return NextResponse.json(
        {
          error: `Kamu masih berjarak ${distLabel} dari stand ini. Mendekatlah tepat ke depan stand untuk mengklaim stempel.`,
          code: "TOO_FAR",
          distanceMeters: proximity.distanceMeters,
          maxDistanceMeters: MAX_STAMP_RADIUS_METERS,
        },
        { status: 403 }
      );
    }

    const distanceMeters = proximity.distanceMeters ?? 0;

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
