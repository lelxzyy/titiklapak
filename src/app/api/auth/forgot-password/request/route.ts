import crypto from "crypto";
import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { hashOtpCode, sendPasswordResetOtpEmail } from "@/lib/mailer";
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

const OTP_REQ_LIMIT = 5;
const OTP_REQ_WINDOW_MS = 15 * 60 * 1000;
const OTP_RESEND_COOLDOWN_MS = 60 * 1000;
const OTP_TTL_MS = 10 * 60 * 1000;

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
    if (!rawEmail || !isValidEmailStrict(rawEmail)) {
      return NextResponse.json(
        {
          error:
            lang === "en"
              ? "Please enter a valid email address."
              : "Masukkan alamat email yang valid.",
        },
        { status: 400 }
      );
    }
    const email = rawEmail.trim().toLowerCase();

    const ip = getClientIp(req);
    const ipKey = `otp-req:ip:${ip}`;
    const emailKey = `otp-req:email:${email}`;

    const [ipCheck, emailCheck] = await Promise.all([
      checkPersistentRateLimit(ipKey, OTP_REQ_LIMIT),
      checkPersistentRateLimit(emailKey, OTP_REQ_LIMIT),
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
              ? `Too many OTP requests. Try again in ${wait}.`
              : `Terlalu banyak permintaan OTP. Coba lagi dalam ${wait}.`,
          retryAfterSeconds,
        },
        {
          status: 429,
          headers: { "Retry-After": String(retryAfterSeconds) },
        }
      );
    }

    await Promise.all([
      hitPersistentRateLimit(ipKey, OTP_REQ_WINDOW_MS, OTP_REQ_LIMIT),
      hitPersistentRateLimit(emailKey, OTP_REQ_WINDOW_MS, OTP_REQ_LIMIT),
    ]);

    const user = await prisma.user.findUnique({ where: { email } });

    const genericSuccessMessage =
      lang === "en"
        ? "If that email is registered, a 6-digit OTP code has been sent."
        : "Jika email terdaftar, kode OTP 6 digit telah dikirim ke email tersebut.";

    if (!user) {
      return NextResponse.json({
        ok: true,
        message: genericSuccessMessage,
      });
    }

    const latestOtp = await prisma.passwordResetOtp.findFirst({
      where: { email, used: false },
      orderBy: { createdAt: "desc" },
    });

    if (
      latestOtp &&
      Date.now() - latestOtp.createdAt.getTime() < OTP_RESEND_COOLDOWN_MS
    ) {
      const waitSec = Math.ceil(
        (OTP_RESEND_COOLDOWN_MS -
          (Date.now() - latestOtp.createdAt.getTime())) /
          1000
      );
      return NextResponse.json(
        {
          error:
            lang === "en"
              ? `Please wait ${waitSec}s before requesting another OTP.`
              : `Tunggu ${waitSec} detik sebelum meminta kode OTP lagi.`,
          retryAfterSeconds: waitSec,
        },
        {
          status: 429,
          headers: { "Retry-After": String(waitSec) },
        }
      );
    }

    await prisma.passwordResetOtp.updateMany({
      where: { email, used: false },
      data: { used: true, usedAt: new Date() },
    });

    const otp = String(crypto.randomInt(100000, 1000000));
    const codeHash = hashOtpCode(email, otp);

    const created = await prisma.passwordResetOtp.create({
      data: {
        email,
        codeHash,
        used: false,
        usedAt: null,
        expiresAt: new Date(Date.now() + OTP_TTL_MS),
      },
    });

    const mailResult = await sendPasswordResetOtpEmail({
      to: user.email,
      name: user.name,
      otp,
      lang,
    });

    if (!mailResult.ok) {
      await prisma.passwordResetOtp.update({
        where: { id: created.id },
        data: { used: true, usedAt: new Date() },
      });
      return NextResponse.json(
        {
          error:
            lang === "en"
              ? "Email OTP service is not configured yet. Please contact the admin."
              : "Layanan email OTP belum dikonfigurasi di server. Hubungi admin untuk mengaktifkan RESEND_API_KEY atau BREVO_API_KEY.",
        },
        { status: 503 }
      );
    }

    return NextResponse.json({
      ok: true,
      message: genericSuccessMessage,
      ...(mailResult.mode === "dev" ? { devOtp: otp } : {}),
    });
  } catch (err) {
    console.error("Forgot password request error:", err);
    return NextResponse.json(
      { error: "Terjadi kesalahan saat memproses permintaan OTP." },
      { status: 500 }
    );
  }
}
