import { NextResponse } from "next/server";
import { ensureSeeded, prisma } from "@/lib/db";
import {
  hashPassword,
  signToken,
  TOKEN_COOKIE_NAME,
  SessionUser,
} from "@/lib/auth";
import { verifyOtpHash } from "@/lib/mailer";
import {
  checkPersistentRateLimit,
  formatRetryDuration,
  getClientIp,
  hitPersistentRateLimit,
} from "@/lib/rate-limit";
import { validateRegisterFields } from "@/lib/register-validation";
import { asStrictString, parseSafeJsonObject } from "@/lib/validators";

const ATTEMPT_LIMIT = 8;
const ATTEMPT_WINDOW_MS = 15 * 60 * 1000;

const CREATED_HOURLY_LIMIT = 3;
const CREATED_HOURLY_WINDOW_MS = 60 * 60 * 1000;

const CREATED_DAILY_LIMIT = 5;
const CREATED_DAILY_WINDOW_MS = 24 * 60 * 60 * 1000;

const MAX_OTP_ATTEMPTS = 5;

export async function POST(req: Request) {
  try {
    await ensureSeeded();
    const parsed = await parseSafeJsonObject(req, 8_192);
    if (!parsed.ok) {
      return NextResponse.json({ error: parsed.error }, { status: parsed.status });
    }
    const body = parsed.data;
    const lang: "id" | "en" = body.lang === "en" ? "en" : "id";

    const validated = validateRegisterFields(body, lang);
    if (!validated.ok) {
      return NextResponse.json(
        { error: validated.error },
        { status: validated.status }
      );
    }
    const { name, email, password, role, phone } = validated.data;

    const otp = (asStrictString(body.otp) ?? "").trim();
    if (!/^\d{6}$/.test(otp)) {
      return NextResponse.json(
        {
          error:
            lang === "en"
              ? "Please enter the 6-digit verification code."
              : "Masukkan kode verifikasi 6 digit dari emailmu.",
        },
        { status: 400 }
      );
    }

    const ip = getClientIp(req);
    const attemptKey = `register:attempt:15m:${ip}`;
    const hourlyKey = `register:created:1h:${ip}`;
    const dailyKey = `register:created:24h:${ip}`;

    const [attemptCheck, hourlyCheck, dailyCheck] = await Promise.all([
      checkPersistentRateLimit(attemptKey, ATTEMPT_LIMIT),
      checkPersistentRateLimit(hourlyKey, CREATED_HOURLY_LIMIT),
      checkPersistentRateLimit(dailyKey, CREATED_DAILY_LIMIT),
    ]);

    if (attemptCheck.limited || hourlyCheck.limited || dailyCheck.limited) {
      const retryAfterSeconds = Math.max(
        attemptCheck.retryAfterSeconds,
        hourlyCheck.retryAfterSeconds,
        dailyCheck.retryAfterSeconds
      );
      const waitText = formatRetryDuration(retryAfterSeconds, lang);
      const reason =
        hourlyCheck.limited || dailyCheck.limited
          ? lang === "en"
            ? `Account creation limit reached (max 3 accounts/hour). Please try again in ${waitText}.`
            : `Batas pembuatan akun tercapai (maks. 3 akun/jam). Silakan coba lagi dalam ${waitText}.`
          : lang === "en"
          ? `Too many registration attempts. Please try again in ${waitText}.`
          : `Terlalu banyak percobaan pendaftaran. Coba lagi dalam ${waitText}.`;

      return NextResponse.json(
        { error: reason, code: "RATE_LIMITED", retryAfterSeconds },
        {
          status: 429,
          headers: { "Retry-After": String(retryAfterSeconds) },
        }
      );
    }

    await hitPersistentRateLimit(attemptKey, ATTEMPT_WINDOW_MS, ATTEMPT_LIMIT);

    const existing = await prisma.user.findUnique({ where: { email } });
    if (existing) {
      return NextResponse.json(
        {
          code: "EMAIL_EXISTS",
          error:
            lang === "en"
              ? "This email is already registered with TitikLapak. You can sign in directly!"
              : "Email ini sudah terdaftar di TitikLapak. Kamu bisa langsung masuk!",
        },
        { status: 409 }
      );
    }

    const otpKey = `reg:${email}`;
    const record = await prisma.passwordResetOtp.findFirst({
      where: {
        email: otpKey,
        used: false,
        expiresAt: { gt: new Date() },
      },
      orderBy: { createdAt: "desc" },
    });

    if (!record || record.attempts >= MAX_OTP_ATTEMPTS) {
      return NextResponse.json(
        {
          error:
            lang === "en"
              ? "Verification code is invalid or expired. Please request a new code."
              : "Kode verifikasi tidak valid atau sudah kedaluwarsa. Minta kode baru ya.",
        },
        { status: 400 }
      );
    }

    if (!verifyOtpHash(otpKey, otp, record.codeHash)) {
      const nextAttempts = record.attempts + 1;
      await prisma.passwordResetOtp.update({
        where: { id: record.id },
        data: {
          attempts: nextAttempts,
          ...(nextAttempts >= MAX_OTP_ATTEMPTS
            ? { used: true, usedAt: new Date() }
            : {}),
        },
      });
      return NextResponse.json(
        {
          error:
            lang === "en"
              ? "Incorrect verification code."
              : "Kode verifikasi salah. Periksa kembali email kamu.",
        },
        { status: 400 }
      );
    }

    const [user] = await prisma.$transaction([
      prisma.user.create({
        data: {
          name,
          email,
          passwordHash: hashPassword(password),
          role,
          phone,
          isVerified: role === "VISITOR",
        },
      }),
      prisma.passwordResetOtp.update({
        where: { id: record.id },
        data: { used: true, usedAt: new Date() },
      }),
    ]);

    await Promise.all([
      hitPersistentRateLimit(hourlyKey, CREATED_HOURLY_WINDOW_MS, CREATED_HOURLY_LIMIT),
      hitPersistentRateLimit(dailyKey, CREATED_DAILY_WINDOW_MS, CREATED_DAILY_LIMIT),
    ]);

    const sessionUser: SessionUser = {
      id: user.id,
      name: user.name,
      email: user.email,
      role: user.role as SessionUser["role"],
      isVerified: user.isVerified,
    };

    const token = await signToken(sessionUser, user.passwordHash);
    const res = NextResponse.json({ user: sessionUser }, { status: 201 });
    res.cookies.set(TOKEN_COOKIE_NAME, token, {
      httpOnly: true,
      secure: process.env.NODE_ENV === "production",
      sameSite: "lax",
      path: "/",
      maxAge: 60 * 60 * 24 * 7,
    });
    return res;
  } catch (err) {
    console.error("POST /api/auth/register error:", err);
    return NextResponse.json(
      { error: "Gagal mendaftarkan akun. Coba lagi sebentar." },
      { status: 500 }
    );
  }
}
