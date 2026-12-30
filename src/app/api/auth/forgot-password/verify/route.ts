import { NextResponse } from "next/server";
import { SignJWT } from "jose";
import { prisma } from "@/lib/db";
import {
  passwordHashFingerprint,
  resolveJwtSecretBytes,
} from "@/lib/auth";
import { verifyOtpHash } from "@/lib/mailer";
import {
  checkPersistentRateLimit,
  formatRetryDuration,
  getClientIp,
  hitPersistentRateLimit,
} from "@/lib/rate-limit";
import {
  asStrictString,
  isValidEmailStrict,
  parseSafeJsonObject,
} from "@/lib/validators";

const OTP_VERIFY_LIMIT = 8;
const OTP_VERIFY_WINDOW_MS = 15 * 60 * 1000;
const MAX_OTP_ATTEMPTS = 5;

export async function POST(req: Request) {
  try {
    const parsed = await parseSafeJsonObject(req, 8_192);
    if (!parsed.ok) {
      return NextResponse.json(
        { error: parsed.error },
        { status: parsed.status }
      );
    }

    const body = parsed.data;
    const lang: "id" | "en" = body.lang === "en" ? "en" : "id";
    const rawEmail = asStrictString(body.email);
    const otp = (asStrictString(body.otp) ?? "").trim();

    if (!rawEmail || !isValidEmailStrict(rawEmail)) {
      return NextResponse.json(
        {
          error:
            lang === "en"
              ? "Invalid email address."
              : "Alamat email tidak valid.",
        },
        { status: 400 }
      );
    }
    const email = rawEmail.trim().toLowerCase();

    if (!/^\d{6}$/.test(otp)) {
      return NextResponse.json(
        {
          error:
            lang === "en"
              ? "OTP must be a 6-digit number."
              : "Kode OTP wajib berupa 6 digit angka.",
        },
        { status: 400 }
      );
    }

    const ip = getClientIp(req);
    const ipKey = `otp-reset:ip:${ip}`;
    const emailKey = `otp-reset:email:${email}`;

    const [ipCheck, emailCheck] = await Promise.all([
      checkPersistentRateLimit(ipKey, OTP_VERIFY_LIMIT),
      checkPersistentRateLimit(emailKey, OTP_VERIFY_LIMIT),
    ]);

    if (ipCheck.limited || emailCheck.limited) {
      const retryAfterSeconds = Math.max(
        ipCheck.retryAfterSeconds,
        emailCheck.retryAfterSeconds
      );
      const wait = formatRetryDuration(retryAfterSeconds, lang);
      return NextResponse.json(
        {
          error:
            lang === "en"
              ? `Too many verification attempts. Try again in ${wait}.`
              : `Terlalu banyak percobaan verifikasi. Coba lagi dalam ${wait}.`,
          retryAfterSeconds,
        },
        {
          status: 429,
          headers: { "Retry-After": String(retryAfterSeconds) },
        }
      );
    }

    const record = await prisma.passwordResetOtp.findFirst({
      where: {
        email,
        used: false,
        expiresAt: { gt: new Date() },
      },
      orderBy: { createdAt: "desc" },
    });

    if (!record || record.attempts >= MAX_OTP_ATTEMPTS) {
      await Promise.all([
        hitPersistentRateLimit(ipKey, OTP_VERIFY_WINDOW_MS, OTP_VERIFY_LIMIT),
        hitPersistentRateLimit(emailKey, OTP_VERIFY_WINDOW_MS, OTP_VERIFY_LIMIT),
      ]);
      return NextResponse.json(
        {
          error:
            lang === "en"
              ? "OTP is invalid or has expired. Please request a new code."
              : "Kode OTP tidak valid atau sudah kedaluwarsa. Minta kode baru ya.",
        },
        { status: 400 }
      );
    }

    if (!verifyOtpHash(email, otp, record.codeHash)) {
      const nextAttempts = record.attempts + 1;
      await Promise.all([
        prisma.passwordResetOtp.update({
          where: { id: record.id },
          data: {
            attempts: nextAttempts,
            ...(nextAttempts >= MAX_OTP_ATTEMPTS
              ? { used: true, usedAt: new Date() }
              : {}),
          },
        }),
        hitPersistentRateLimit(ipKey, OTP_VERIFY_WINDOW_MS, OTP_VERIFY_LIMIT),
        hitPersistentRateLimit(emailKey, OTP_VERIFY_WINDOW_MS, OTP_VERIFY_LIMIT),
      ]);

      return NextResponse.json(
        {
          error:
            lang === "en"
              ? "Incorrect OTP code."
              : "Kode OTP salah. Periksa kembali email kamu.",
        },
        { status: 400 }
      );
    }

    const user = await prisma.user.findUnique({ where: { email } });
    if (!user) {
      return NextResponse.json(
        {
          error:
            lang === "en" ? "Account not found." : "Akun tidak ditemukan.",
        },
        { status: 404 }
      );
    }

    const resetToken = await new SignJWT({
      purpose: "password-reset",
      email,
      otpId: record.id,
      phf: passwordHashFingerprint(user.passwordHash),
    })
      .setProtectedHeader({ alg: "HS256" })
      .setIssuedAt()
      .setExpirationTime("10m")
      .sign(resolveJwtSecretBytes());

    return NextResponse.json({
      ok: true,
      resetToken,
      message:
        lang === "en"
          ? "OTP verified! Please enter your new password."
          : "Kode OTP terverifikasi! Sekarang masukkan password barumu.",
    });
  } catch (err) {
    console.error("Forgot password verify error:", err);
    return NextResponse.json(
      { error: "Terjadi kesalahan saat memverifikasi OTP." },
      { status: 500 }
    );
  }
}
