import { NextResponse } from "next/server";
import { ensureSeeded, prisma } from "@/lib/db";
import {
  verifyPassword,
  signToken,
  TOKEN_COOKIE_NAME,
  SessionUser,
} from "@/lib/auth";
import {
  clearRateLimit,
  getClientIp,
  isRateLimited,
  recordRateLimitHit,
} from "@/lib/rate-limit";

export async function POST(req: Request) {
  try {
    await ensureSeeded();
    const body = await req.json();
    const email = String(body.email ?? "").trim().toLowerCase();
    const password = String(body.password ?? "");

    // Batasi percobaan login gagal: maks 10 per 15 menit per IP + email.
    const rateKey = `login:${getClientIp(req)}:${email}`;
    if (isRateLimited(rateKey, 10)) {
      return NextResponse.json(
        { error: "Too many login attempts. Try again in 15 minutes." },
        { status: 429 }
      );
    }

    if (!email || !password) {
      return NextResponse.json(
        { error: "Email and password are required." },
        { status: 400 }
      );
    }

    const user = await prisma.user.findUnique({ where: { email } });
    if (!user || !verifyPassword(password, user.passwordHash)) {
      recordRateLimitHit(rateKey, 15 * 60 * 1000);
      return NextResponse.json(
        { error: "Invalid email or password." },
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

    clearRateLimit(rateKey);
    const token = await signToken(sessionUser);
    const res = NextResponse.json({ user: sessionUser });
    res.cookies.set(TOKEN_COOKIE_NAME, token, {
      httpOnly: true,
      secure: process.env.NODE_ENV === "production",
      sameSite: "lax",
      path: "/",
      maxAge: 60 * 60 * 24 * 7,
    });
    return res;
  } catch (err) {
    console.error("POST /api/auth/login error:", err);
    return NextResponse.json(
      { error: "Failed to login." },
      { status: 500 }
    );
  }
}
