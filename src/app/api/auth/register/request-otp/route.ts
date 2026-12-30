import crypto from "crypto";
import { NextResponse } from "next/server";
import { ensureSeeded, prisma } from "@/lib/db";
import { hashOtpCode, sendOtpEmail } from "@/lib/mailer";
import {
  checkPersistentRateLimit,
  formatRetryDuration,
  getClientIp,
  hitPersistentRateLimit,
} from "@/lib/rate-limit";
import { validateRegisterFields } from "@/lib/register-validation";
import { parseSafeJsonObject } from "@/lib/validators";

const OTP_REQ_LIMIT = 6;
const OTP_REQ_WINDOW_MS = 15 * 60 * 1000;
const OTP_RESEND_COOLDOWN_MS = 60 * 1000;
const OTP_TTL_MS = 10 * 60 * 1000;

export async function POST(req: Request) {
  try {
    await ensureSeeded();
    const parsed = await parseSafeJsonObject(req, 8_192);
    if (!parsed.ok) {
      return NextResponse.json(
        { error: parsed.error },
        { status: parsed.status }
      );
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
    const { name, email } = validated.data;

    const ip = getClientIp(req);
    const ipKey = `reg-otp:ip:${ip}`;
    const emailKey = `reg-otp:email:${email}`;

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
              ? `Too many verification requests. Try again in ${wait}.`
              : `Terlalu banyak permintaan verifikasi. Coba lagi dalam ${wait}.`,
          code: "RATE_LIMITED",
          retryAfterSeconds,
        },
        {
          status: 429,
          headers: { "Retry-After": String(retryAfterSeconds) },
        }
      );
    }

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
    const latestOtp = await prisma.passwordResetOtp.findFirst({
      where: { email: otpKey, used: false },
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
              ? `Please wait ${waitSec}s before requesting another code.`
              : `Tunggu ${waitSec} detik sebelum meminta kode verifikasi lagi.`,
          retryAfterSeconds: waitSec,
        },
        {
          status: 429,
          headers: { "Retry-After": String(waitSec) },
        }
      );
    }

    await Promise.all([
      hitPersistentRateLimit(ipKey, OTP_REQ_WINDOW_MS, OTP_REQ_LIMIT),
      hitPersistentRateLimit(emailKey, OTP_REQ_WINDOW_MS, OTP_REQ_LIMIT),
      prisma.passwordResetOtp.updateMany({
        where: { email: otpKey, used: false },
        data: { used: true, usedAt: new Date() },
      }),
    ]);

    const otp = String(crypto.randomInt(100000, 1000000));
    const codeHash = hashOtpCode(otpKey, otp);

    const created = await prisma.passwordResetOtp.create({
      data: {
        email: otpKey,
        codeHash,
        used: false,
        usedAt: null,
        expiresAt: new Date(Date.now() + OTP_TTL_MS),
      },
    });

    const mailResult = await sendOtpEmail({
      to: email,
      name,
      otp,
      lang,
      purpose: "register",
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
              ? "Email verification service is not configured yet."
              : "Layanan email verifikasi belum dikonfigurasi di server.",
        },
        { status: 503 }
      );
    }

    return NextResponse.json({
      ok: true,
      message:
        lang === "en"
          ? `We sent a 6-digit verification code to ${email}.`
          : `Kode verifikasi 6 digit sudah dikirim ke ${email}.`,
      ...(mailResult.mode === "dev" ? { devOtp: otp } : {}),
    });
  } catch (err) {
    console.error("POST /api/auth/register/request-otp error:", err);
    return NextResponse.json(
      { error: "Gagal mengirim kode verifikasi. Coba lagi sebentar." },
      { status: 500 }
    );
  }
}
