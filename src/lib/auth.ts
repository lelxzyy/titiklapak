import { randomBytes, scryptSync, timingSafeEqual } from "crypto";
import { SignJWT, jwtVerify } from "jose";
import { cookies } from "next/headers";

export const TOKEN_COOKIE_NAME = "smart_sunmor_token";

export interface SessionUser {
  id: string;
  name: string;
  email: string;
  role: "VISITOR" | "MERCHANT" | "ADMIN";
  isVerified: boolean;
}

const getJwtSecret = () => {
  const secret =
    process.env.JWT_SECRET || "smart-sunmor-ugm-editorial-secret-2026";
  return new TextEncoder().encode(secret);
};

export function hashPassword(password: string): string {
  const salt = randomBytes(16).toString("hex");
  const derived = scryptSync(password, salt, 64).toString("hex");
  return `${salt}:${derived}`;
}

export function verifyPassword(password: string, storedHash: string): boolean {
  const [salt, keyHex] = storedHash.split(":");
  if (!salt || !keyHex) return false;
  const keyBuf = Buffer.from(keyHex, "hex");
  const derivedBuf = scryptSync(password, salt, 64);
  if (keyBuf.length !== derivedBuf.length) return false;
  return timingSafeEqual(keyBuf, derivedBuf);
}

export async function signToken(payload: SessionUser): Promise<string> {
  return new SignJWT({
    id: payload.id,
    name: payload.name,
    email: payload.email,
    role: payload.role,
    isVerified: payload.isVerified,
  })
    .setProtectedHeader({ alg: "HS256" })
    .setIssuedAt()
    .setExpirationTime("7d")
    .sign(getJwtSecret());
}

export async function verifyToken(token: string): Promise<SessionUser | null> {
  try {
    const { payload } = await jwtVerify(token, getJwtSecret());
    if (!payload.id || !payload.email || !payload.role) return null;
    return {
      id: String(payload.id),
      name: String(payload.name ?? ""),
      email: String(payload.email),
      role: String(payload.role) as SessionUser["role"],
      isVerified: Boolean(payload.isVerified),
    };
  } catch {
    return null;
  }
}

export async function getSessionUser(): Promise<SessionUser | null> {
  const cookieStore = await cookies();
  const token = cookieStore.get(TOKEN_COOKIE_NAME)?.value;
  if (!token) return null;
  return verifyToken(token);
}

export async function requireRole(
  roles: Array<SessionUser["role"]>
): Promise<SessionUser | null> {
  const user = await getSessionUser();
  if (!user) return null;
  if (!roles.includes(user.role)) return null;
  return user;
}
