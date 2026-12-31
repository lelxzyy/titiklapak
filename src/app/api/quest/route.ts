import { NextResponse } from "next/server";
import { ensureSeeded, prisma } from "@/lib/db";
import { getSessionUser } from "@/lib/auth";
import { saveQuestStamp } from "@/lib/quest-stamp-store";
import {
  checkPersistentRateLimit,
  hitPersistentRateLimit,
} from "@/lib/rate-limit";
import { computeStandStatus } from "@/lib/stand-status";
import { isLocationActive, isZoneActive, isCategoryActive } from "@/lib/stand-visibility";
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

    const rawZones = await prisma.zone.findMany({
      include: { location: { select: { name: true, slug: true, isActive: true } } },
      orderBy: { code: "asc" },
    });
    const zones = rawZones.filter(
      (z) => isZoneActive(z) && (!z.location || isLocationActive(z.location))
    );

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
    const parsed = await parseSafeJsonObject(req, 4_096);
    if (!parsed.ok) {
      return NextResponse.json({ error: parsed.error }, { status: parsed.status });
    }
    const body = parsed.data;
    const isEn = body.lang === "en";
    if (!user) {
      return NextResponse.json(
        {
          error: isEn
            ? "Log in first to play Pasar Quest and claim stamps."
            : "Masuk dulu untuk main Pasar Quest dan klaim stempel.",
          code: "LOGIN_REQUIRED",
        },
        { status: 401 }
      );
    }

    const rateKey = `quest-claim:${user.id}`;
    const rl = await checkPersistentRateLimit(rateKey, 30);
    if (rl.limited) {
      return NextResponse.json(
        {
          error: isEn
            ? "Too many stamp claim attempts. Please wait a moment."
            : "Terlalu banyak percobaan klaim. Tunggu sebentar ya.",
        },
        { status: 429, headers: { "Retry-After": String(rl.retryAfterSeconds) } }
      );
    }
    await hitPersistentRateLimit(rateKey, 60_000, 30);

    await ensureSeeded();
    const standCode = (asStrictString(body.standCode) ?? "").trim().toUpperCase();
    const lat = Number(body.lat);
    const lng = Number(body.lng);
    const hasAccuracy =
      body.accuracy !== undefined &&
      body.accuracy !== null &&
      String(body.accuracy).trim() !== "";
    const accuracy = hasAccuracy ? Number(body.accuracy) : NaN;

    if (
      !Number.isFinite(lat) ||
      !Number.isFinite(lng) ||
      !Number.isFinite(accuracy) ||
      accuracy < 0 ||
      lat < -90 ||
      lat > 90 ||
      lng < -180 ||
      lng > 180 ||
      (lat === 0 && lng === 0)
    ) {
      return NextResponse.json(
        {
          error: isEn
            ? "Enable location access first to claim a stamp."
            : "Aktifkan izin lokasi terlebih dahulu untuk mengklaim stempel.",
          code: "GPS_REQUIRED",
        },
        { status: 400 }
      );
    }

    const stand = await prisma.stand.findUnique({
      where: { code: standCode, isVerified: true },
      include: {
        zone: true,
        location: { select: { isActive: true } },
        category: { select: { isActive: true } },
      },
    });

    if (
      !stand ||
      !isLocationActive(stand.location) ||
      !isZoneActive(stand.zone) ||
      !isCategoryActive(stand.category)
    ) {
      return NextResponse.json(
        { error: isEn ? "Booth not found." : "Booth tidak ditemukan." },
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
            error: isEn
              ? "Location signal is not steady yet. Try again outside in front of the booth."
              : "Sinyal lokasi belum stabil. Coba lagi saat kamu berada di ruang terbuka depan stand.",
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
          error: isEn
            ? `You are still ${distLabel} away. Move right in front of the booth to claim the stamp.`
            : `Kamu masih berjarak ${distLabel} dari stand ini. Mendekatlah tepat ke depan stand untuk mengklaim stempel.`,
          code: "TOO_FAR",
          distanceMeters: proximity.distanceMeters,
          maxDistanceMeters: MAX_STAMP_RADIUS_METERS,
        },
        { status: 403 }
      );
    }

    const distanceMeters = proximity.distanceMeters ?? 0;

    const status = computeStandStatus(stand);
    if (!status.isOpenNow) {
      return NextResponse.json(
        {
          error: isEn
            ? `${stand.name} is not open right now. Stamps can only be claimed while the booth is open.`
            : `${stand.name} sedang tidak buka. Stempel hanya bisa diklaim saat booth buka.`,
          code: "STAND_CLOSED",
          status: status.status,
        },
        { status: 409 }
      );
    }

    const { stamp, alreadyCollected } = await saveQuestStamp(user.id, stand);

    return NextResponse.json(
      {
        alreadyCollected,
        stamp,
        zone: stand.zone,
        distanceMeters,
      },
      { status: alreadyCollected ? 200 : 201 }
    );
  } catch (err) {
    console.error("POST /api/quest error:", err);
    return NextResponse.json(
      { error: "Gagal menyimpan stempel." },
      { status: 500 }
    );
  }
}
