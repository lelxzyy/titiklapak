import { NextResponse } from "next/server";
import { jwtVerify } from "jose";
import { prisma } from "@/lib/db";
import {
  hashPassword,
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
    const newPassword = asStrictString(body.newPassword) ?? "";
    const resetToken = asStrictString(body.resetToken);

    if (newPassword.length < 8 || newPassword.length > 128) {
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

    // Jalur utama: menggunakan resetToken dari /api/auth/forgot-password/verify
    if (resetToken) {
      let email = "";
      let otpId = "";
      let phf = "";
      try {
        const { payload } = await jwtVerify(
          resetToken,
          resolveJwtSecretBytes()
        );
        if (
          payload.purpose !== "password-reset" ||
          typeof payload.email !== "string" ||
          typeof payload.otpId !== "string" ||
          typeof payload.phf !== "string"
        ) {
          throw new Error("Invalid token payload");
        }
        email = payload.email;
        otpId = payload.otpId;
        phf = payload.phf;
      } catch {
        return NextResponse.json(
          {
            error:
              lang === "en"
                ? "Reset session expired. Please verify your OTP again."
                : "Sesi reset sudah kedaluwarsa. Ulangi verifikasi OTP ya.",
          },
          { status: 401 }
        );
      }

      const [user, record] = await Promise.all([
        prisma.user.findUnique({ where: { email } }),
        prisma.passwordResetOtp.findUnique({ where: { id: otpId } }),
      ]);

      if (
        !user ||
        !record ||
        record.used ||
        record.expiresAt <= new Date() ||
        passwordHashFingerprint(user.passwordHash) !== phf
      ) {
        return NextResponse.json(
          {
            error:
              lang === "en"
                ? "Reset session is no longer valid. Please request a new OTP."
                : "Sesi reset tidak lagi berlaku. Silakan minta kode OTP baru.",
          },
          { status: 400 }
        );
      }

      await prisma.$transaction([
        prisma.user.update({
          where: { id: user.id },
          data: { passwordHash: hashPassword(newPassword) },
        }),
        prisma.passwordResetOtp.update({
          where: { id: record.id },
          data: { used: true, usedAt: new Date() },
        }),
      ]);

      return NextResponse.json({
        ok: true,
        message:
          lang === "en"
            ? "Password has been reset. You can now sign in with your new password."
            : "Password berhasil direset! Silakan masuk dengan password barumu.",
      });
    }

    // Fallback kompatibilitas langsung { email, otp, newPassword }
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
              ? `Too many reset attempts. Try again in ${wait}.`
              : `Terlalu banyak percobaan reset password. Coba lagi dalam ${wait}.`,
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

    await prisma.$transaction([
      prisma.user.update({
        where: { id: user.id },
        data: { passwordHash: hashPassword(newPassword) },
      }),
      prisma.passwordResetOtp.update({
        where: { id: record.id },
        data: { used: true, usedAt: new Date() },
      }),
    ]);

    return NextResponse.json({
      ok: true,
      message:
        lang === "en"
          ? "Password has been reset. You can now sign in with your new password."
          : "Password berhasil direset! Silakan masuk dengan password barumu.",
    });
  } catch (err) {
    console.error("Forgot password reset error:", err);
    return NextResponse.json(
      { error: "Terjadi kesalahan saat mereset password." },
      { status: 500 }
    );
  }
}
