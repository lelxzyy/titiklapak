import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import {
  getSessionUser,
  hashPassword,
  signToken,
  TOKEN_COOKIE_NAME,
  verifyPassword,
} from "@/lib/auth";
import {
  checkPersistentRateLimit,
  formatRetryDuration,
  getClientIp,
  hitPersistentRateLimit,
} from "@/lib/rate-limit";
import { asStrictString, parseSafeJsonObject } from "@/lib/validators";

const CHANGE_PW_LIMIT = 5;
const CHANGE_PW_WINDOW_MS = 15 * 60 * 1000;

export async function POST(req: Request) {
  try {
    const session = await getSessionUser();
    if (!session) {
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
    const lang: "id" | "en" = body.lang === "en" ? "en" : "id";
    const currentPassword = asStrictString(body.currentPassword) ?? "";
    const newPassword = asStrictString(body.newPassword) ?? "";

    const ip = getClientIp(req);
    const rateKey = `change-pw:${session.id}:${ip}`;
    const userRateKey = `change-pw:user:${session.id}`;
    const [check, userCheck] = await Promise.all([
      checkPersistentRateLimit(rateKey, CHANGE_PW_LIMIT),
      checkPersistentRateLimit(userRateKey, CHANGE_PW_LIMIT),
    ]);
    if (check.limited || userCheck.limited) {
      const retryAfterSeconds = Math.max(
        check.retryAfterSeconds,
        userCheck.retryAfterSeconds
      );
      const wait = formatRetryDuration(retryAfterSeconds, lang);
      return NextResponse.json(
        {
          error:
            lang === "en"
              ? `Too many password change attempts. Try again in ${wait}.`
              : `Terlalu banyak percobaan ganti password. Coba lagi dalam ${wait}.`,
          retryAfterSeconds,
        },
        {
          status: 429,
          headers: { "Retry-After": String(retryAfterSeconds) },
        }
      );
    }

    if (!currentPassword || newPassword.length < 8 || newPassword.length > 128) {
      return NextResponse.json(
        {
          error:
            lang === "en"
              ? "New password must be 8–128 characters."
              : "Password baru wajib 8–128 karakter.",
        },
        { status: 400 }
      );
    }

    if (currentPassword === newPassword) {
      return NextResponse.json(
        {
          error:
            lang === "en"
              ? "New password must be different from your current password."
              : "Password baru harus berbeda dari password saat ini.",
        },
        { status: 400 }
      );
    }

    const dbUser = await prisma.user.findUnique({ where: { id: session.id } });
    if (!dbUser) {
      return NextResponse.json(
        { error: lang === "en" ? "Account not found." : "Akun tidak ditemukan." },
        { status: 404 }
      );
    }

    if (!verifyPassword(currentPassword, dbUser.passwordHash)) {
      await Promise.all([
        hitPersistentRateLimit(rateKey, CHANGE_PW_WINDOW_MS, CHANGE_PW_LIMIT),
        hitPersistentRateLimit(userRateKey, CHANGE_PW_WINDOW_MS, CHANGE_PW_LIMIT),
      ]);
      return NextResponse.json(
        {
          error:
            lang === "en"
              ? "Current password is incorrect."
              : "Password saat ini salah.",
        },
        { status: 401 }
      );
    }

    const nextHash = hashPassword(newPassword);
    await prisma.user.update({
      where: { id: dbUser.id },
      data: { passwordHash: nextHash },
    });

    // Terbitkan token baru dengan sidik passwordHash baru agar semua sesi lama di perangkat lain otomatis gugur
    const freshToken = await signToken(session, nextHash);
    const res = NextResponse.json({
      ok: true,
      message:
        lang === "en"
          ? "Password updated! Other active sessions have been signed out."
          : "Password berhasil diperbarui! Sesi lama di perangkat lain otomatis keluar.",
    });
    res.cookies.set(TOKEN_COOKIE_NAME, freshToken, {
      httpOnly: true,
      secure: process.env.NODE_ENV === "production",
      sameSite: "lax",
      path: "/",
      maxAge: 60 * 60 * 24 * 7,
    });
    return res;
  } catch (err) {
    console.error("POST /api/auth/change-password error:", err);
    return NextResponse.json(
      { error: "Gagal memperbarui password. Coba lagi sebentar." },
      { status: 500 }
    );
  }
}
