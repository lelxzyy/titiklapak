import { NextResponse } from "next/server";
import { ensureSeeded, prisma } from "@/lib/db";
import {
  hashPassword,
  signToken,
  TOKEN_COOKIE_NAME,
  SessionUser,
} from "@/lib/auth";
import {
  checkPersistentRateLimit,
  formatRetryDuration,
  getClientIp,
  hitPersistentRateLimit,
} from "@/lib/rate-limit";
import {
  asStrictString,
  isSafePersonName,
  isSafePhoneInput,
  isValidEmailStrict,
  isValidMerchantWhatsApp,
  parseSafeJsonObject,
} from "@/lib/validators";

// Kebijakan pembatasan pembuatan akun (anti spam & bot):
// 1) Maks. 6 percobaan submit pendaftaran per 15 menit per IP
// 2) Maks. 3 akun berhasil dibuat per 1 jam per IP
// 3) Maks. 5 akun berhasil dibuat per 24 jam per IP
const ATTEMPT_LIMIT = 6;
const ATTEMPT_WINDOW_MS = 15 * 60 * 1000;

const CREATED_HOURLY_LIMIT = 3;
const CREATED_HOURLY_WINDOW_MS = 60 * 60 * 1000;

const CREATED_DAILY_LIMIT = 5;
const CREATED_DAILY_WINDOW_MS = 24 * 60 * 60 * 1000;

export async function POST(req: Request) {
  try {
    await ensureSeeded();
    const parsed = await parseSafeJsonObject(req, 8_192);
    if (!parsed.ok) {
      return NextResponse.json({ error: parsed.error }, { status: parsed.status });
    }
    const body = parsed.data;
    const lang: "id" | "en" = body.lang === "en" ? "en" : "id";

    // Honeypot tersembunyi untuk menolak bot otomatis
    if (typeof body.website === "string" && body.website.trim().length > 0) {
      return NextResponse.json(
        {
          error:
            lang === "en"
              ? "Unable to process registration."
              : "Pendaftaran tidak dapat diproses.",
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

    // Catat setiap percobaan submit agar endpoint tidak bisa disalahgunakan untuk spam/enumerasi
    await hitPersistentRateLimit(attemptKey, ATTEMPT_WINDOW_MS, ATTEMPT_LIMIT);

    // Validasi ketat tipe string (anti NoSQL object injection, XSS HTML tags, dan null byte)
    if (!isSafePersonName(body.name)) {
      return NextResponse.json(
        {
          error:
            lang === "en"
              ? "Please enter a valid name (2–80 characters, no special HTML symbols)."
              : "Nama lengkap wajib 2–80 karakter dan tanpa simbol HTML/khusus.",
        },
        { status: 400 }
      );
    }
    const name = body.name.trim();

    if (!isValidEmailStrict(body.email)) {
      return NextResponse.json(
        {
          error:
            lang === "en"
              ? "Please enter a valid email address."
              : "Format email tidak valid.",
        },
        { status: 400 }
      );
    }
    const email = body.email.trim().toLowerCase();

    const password = asStrictString(body.password);
    if (password === null) {
      return NextResponse.json(
        {
          error:
            lang === "en"
              ? "Invalid password format."
              : "Format password tidak valid.",
        },
        { status: 400 }
      );
    }

    // Hanya izinkan VISITOR atau MERCHANT — tidak pernah menerima ADMIN dari request publik
    const rawRole = asStrictString(body.role);
    const requestedRole = (rawRole ?? "MERCHANT").trim().toUpperCase();
    if (requestedRole !== "VISITOR" && requestedRole !== "MERCHANT") {
      return NextResponse.json(
        {
          error:
            lang === "en"
              ? "Invalid account type."
              : "Tipe akun tidak valid.",
        },
        { status: 400 }
      );
    }
    const role: SessionUser["role"] = requestedRole;

    // WhatsApp WAJIB untuk akun Pedagang UMKM (untuk verifikasi booth & koordinasi)
    const rawPhone = typeof body.phone === "string" ? body.phone.trim() : "";
    if (role === "MERCHANT") {
      if (!rawPhone) {
        return NextResponse.json(
          {
            error:
              lang === "en"
                ? "WhatsApp number is required for merchant accounts."
                : "Nomor WhatsApp wajib diisi untuk akun pedagang.",
          },
          { status: 400 }
        );
      }
      if (!isValidMerchantWhatsApp(rawPhone)) {
        return NextResponse.json(
          {
            error:
              lang === "en"
                ? "Please enter a valid WhatsApp number (9–15 digits)."
                : "Masukkan nomor WhatsApp aktif yang valid (9–15 digit).",
          },
          { status: 400 }
        );
      }
    } else if (!isSafePhoneInput(body.phone)) {
      return NextResponse.json(
        {
          error:
            lang === "en"
              ? "Invalid WhatsApp number format."
              : "Format nomor WhatsApp tidak valid.",
        },
        { status: 400 }
      );
    }

    const phone = rawPhone
      ? rawPhone.replace(/[^0-9+\-\s()]/g, "").slice(0, 20)
      : null;

    if (password.length < 6 || password.length > 128) {
      return NextResponse.json(
        {
          error:
            lang === "en"
              ? "Password must be between 6 and 128 characters."
              : "Password minimal 6 karakter (maks. 128 karakter).",
        },
        { status: 400 }
      );
    }

    const existing = await prisma.user.findUnique({ where: { email } });
    if (existing) {
      return NextResponse.json(
        {
          error:
            lang === "en"
              ? "This email is already registered. Please log in instead."
              : "Email ini sudah terdaftar. Silakan langsung masuk saja.",
        },
        { status: 409 }
      );
    }

    const user = await prisma.user.create({
      data: {
        name,
        email,
        passwordHash: hashPassword(password),
        role,
        phone,
        isVerified: role === "VISITOR",
      },
    });

    // Catat akun yang berhasil dibuat untuk limit per 1 jam & 24 jam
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
