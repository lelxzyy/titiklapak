import { NextResponse } from "next/server";
import { ensureSeeded, prisma } from "@/lib/db";
import {
  hashPassword,
  signToken,
  TOKEN_COOKIE_NAME,
  SessionUser,
} from "@/lib/auth";

export async function POST(req: Request) {
  try {
    await ensureSeeded();
    const body = await req.json();
    const name = String(body.name ?? "").trim();
    const email = String(body.email ?? "").trim().toLowerCase();
    const password = String(body.password ?? "");
    const phone = body.phone ? String(body.phone).trim() : null;
    const requestedRole = String(body.role ?? "MERCHANT").toUpperCase();
    const role: SessionUser["role"] =
      requestedRole === "VISITOR" ? "VISITOR" : "MERCHANT";

    if (!name || !email || password.length < 6) {
      return NextResponse.json(
        { error: "Name, valid email, and password (min 6 chars) are required." },
        { status: 400 }
      );
    }

    const existing = await prisma.user.findUnique({ where: { email } });
    if (existing) {
      return NextResponse.json(
        { error: "Email is already registered." },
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

    const sessionUser: SessionUser = {
      id: user.id,
      name: user.name,
      email: user.email,
      role: user.role as SessionUser["role"],
      isVerified: user.isVerified,
    };

    const token = await signToken(sessionUser);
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
      { error: "Failed to register account." },
      { status: 500 }
    );
  }
}
