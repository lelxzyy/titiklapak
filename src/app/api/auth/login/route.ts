import { NextResponse } from "next/server";
import { ensureSeeded, prisma } from "@/lib/db";
import {
  verifyPassword,
  signToken,
  TOKEN_COOKIE_NAME,
  SessionUser,
} from "@/lib/auth";
import {
  checkPersistentRateLimit,
  clearPersistentRateLimit,
  formatRetryDuration,
  getClientIp,
  hitPersistentRateLimit,
} from "@/lib/rate-limit";
import {
  asStrictString,
  isValidEmailStrict,
  parseSafeJsonObject,
} from "@/lib/validators";

// Kebijakan anti brute-force berlapis (standar OWASP):
// 1) Maks. 5 gagal / 15 menit per kombinasi IP + email
// 2) Setelah 10 gagal / 30 menit per email, jatah tiap IP untuk email itu turun ke 3
//    (cegah brute-force terdistribusi). Email TIDAK dikunci total, supaya orang lain
//    tidak bisa mengunci pemilik akun hanya dengan sengaja salah password.
// 3) Maks. 15 gagal / 15 menit per IP (cegah password spraying banyak email)
const PAIR_LIMIT = 5;
const PAIR_WINDOW_MS = 15 * 60 * 1000;

const PAIR_LIMIT_UNDER_ATTACK = 3;
const EMAIL_LIMIT = 10;
const EMAIL_WINDOW_MS = 30 * 60 * 1000;

const IP_LIMIT = 15;
const IP_WINDOW_MS = 15 * 60 * 1000;

// Hash dummy valid untuk mencegah timing attack enumerasi email
const DUMMY_HASH =
  "0123456789abcdef0123456789abcdef:" + "a".repeat(128);

export async function POST(req: Request) {
  try {
    await ensureSeeded();
    const parsed = await parseSafeJsonObject(req, 8_192);
    if (!parsed.ok) {
      return NextResponse.json({ error: parsed.error }, { status: parsed.status });
    }
    const body = parsed.data;
    const lang: "id" | "en" = body.lang === "en" ? "en" : "id";

    const rawEmail = asStrictString(body.email);
    const password = asStrictString(body.password);
    const rememberMe = body.rememberMe !== false;

    if (
      !rawEmail ||
      !password ||
      !isValidEmailStrict(rawEmail) ||
      password.length < 1 ||
      password.length > 128
    ) {
      return NextResponse.json(
        {
          error:
            lang === "en"
              ? "Please enter a valid email and password."
              : "Masukkan email dan password yang valid.",
        },
        { status: 400 }
      );
    }

    const email = rawEmail.trim().toLowerCase();

    const ip = getClientIp(req);
    const pairKey = `login:pair:${ip}:${email}`;
    const emailKey = `login:email:${email}`;
    const ipKey = `login:ip:${ip}`;

    const emailCheck = await checkPersistentRateLimit(emailKey, EMAIL_LIMIT);
    const pairLimit = emailCheck.limited ? PAIR_LIMIT_UNDER_ATTACK : PAIR_LIMIT;
    const [pairCheck, ipCheck] = await Promise.all([
      checkPersistentRateLimit(pairKey, pairLimit),
      checkPersistentRateLimit(ipKey, IP_LIMIT),
    ]);

    if (pairCheck.limited || ipCheck.limited) {
      const retryAfterSeconds = Math.max(
        pairCheck.retryAfterSeconds,
        ipCheck.retryAfterSeconds
      );
      const waitText = formatRetryDuration(retryAfterSeconds, lang);
      return NextResponse.json(
        {
          error:
            lang === "en"
              ? `Too many failed login attempts. For your security, please try again in ${waitText}.`
              : `Terlalu banyak percobaan login gagal. Demi keamanan akun, coba lagi dalam ${waitText}.`,
          code: "RATE_LIMITED",
          retryAfterSeconds,
        },
        {
          status: 429,
          headers: { "Retry-After": String(retryAfterSeconds) },
        }
      );
    }

    const user = await prisma.user.findUnique({ where: { email } });
    // Tetap jalankan scrypt verify meski email tidak ditemukan (constant-time defense)
    const passwordOk = user
      ? verifyPassword(password, user.passwordHash)
      : verifyPassword(password, DUMMY_HASH) && false;

    if (!user || !passwordOk) {
      const [pairHit, ipHit] = await Promise.all([
        hitPersistentRateLimit(pairKey, PAIR_WINDOW_MS, pairLimit),
        hitPersistentRateLimit(ipKey, IP_WINDOW_MS, IP_LIMIT),
        hitPersistentRateLimit(emailKey, EMAIL_WINDOW_MS, EMAIL_LIMIT),
      ]);

      if (pairHit.limited || ipHit.limited) {
        const retryAfterSeconds = Math.max(
          pairHit.retryAfterSeconds,
          ipHit.retryAfterSeconds
        );
        const waitText = formatRetryDuration(retryAfterSeconds, lang);
        return NextResponse.json(
          {
            error:
              lang === "en"
                ? `Too many failed login attempts. Account login is paused for ${waitText}.`
                : `Terlalu banyak percobaan login gagal. Akses login dikunci sementara selama ${waitText}.`,
            code: "RATE_LIMITED",
            retryAfterSeconds,
          },
          {
            status: 429,
            headers: { "Retry-After": String(retryAfterSeconds) },
          }
        );
      }

      const remaining = pairHit.remaining;
      const warnSuffix =
        remaining <= 2
          ? lang === "en"
            ? ` (${remaining} attempt${remaining === 1 ? "" : "s"} left before temporary lock)`
            : ` (sisa ${remaining} percobaan sebelum dikunci sementara)`
          : "";

      return NextResponse.json(
        {
          error:
            (lang === "en"
              ? "Invalid email or password."
              : "Email atau password salah.") + warnSuffix,
          remainingAttempts: remaining,
        },
        { status: 401 }
      );
    }

    const sessionUser: SessionUser = {
      id: user.id,
      name: user.name,
      email: user.email,
      role: user.role as SessionUser["role"],
      isVerified: user.isVerified,
    };

    await Promise.all([
      clearPersistentRateLimit(pairKey),
      clearPersistentRateLimit(emailKey),
    ]);

    const token = await signToken(
      sessionUser,
      user.passwordHash,
      rememberMe ? "7d" : "12h"
    );
    const res = NextResponse.json({ user: sessionUser });
    res.cookies.set(TOKEN_COOKIE_NAME, token, {
      httpOnly: true,
      secure: process.env.NODE_ENV === "production",
      sameSite: "lax",
      path: "/",
      maxAge: rememberMe ? 60 * 60 * 24 * 7 : 60 * 60 * 12,
    });
    return res;
  } catch (err) {
    console.error("POST /api/auth/login error:", err);
    return NextResponse.json(
      { error: "Terjadi kendala saat login. Coba lagi sebentar." },
      { status: 500 }
    );
  }
}
