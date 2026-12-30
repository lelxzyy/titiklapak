import { createHash, randomBytes, scryptSync, timingSafeEqual } from "crypto";
import { SignJWT, jwtVerify } from "jose";
import { cookies } from "next/headers";
import { prisma } from "@/lib/db";

export const TOKEN_COOKIE_NAME = "smart_sunmor_token";

export interface SessionUser {
  id: string;
  name: string;
  email: string;
  role: "VISITOR" | "MERCHANT" | "ADMIN";
  isVerified: boolean;
}

const LEAKED_SECRETS = new Set([
  "smart-sunmor-ugm-editorial-secret-2026",
  "changeme",
  "secret",
]);

const globalForAuth = globalThis as unknown as {
  devEphemeralJwtSecret?: string;
};

/**
 * Mengambil kunci penandatangan JWT dengan kebijakan fail-closed di produksi:
 * - Di produksi (NODE_ENV=production), JWT_SECRET wajib diisi (>= 32 karakter)
 *   dan tidak boleh memakai nilai bocor lama; aplikasi menolak menandatangani
 *   atau memverifikasi sesi tanpa kunci valid.
 * - Di development/test lokal, jika JWT_SECRET belum diisi, gunakan kunci acak
 *   ephemeral per proses (tidak ada kunci hardcoded di source code).
 */
export function resolveJwtSecretBytes(): Uint8Array {
  const envSecret = process.env.JWT_SECRET?.trim();
  const isProd = process.env.NODE_ENV === "production";

  if (envSecret && !LEAKED_SECRETS.has(envSecret)) {
    if (isProd && envSecret.length < 32) {
      throw new Error(
        "JWT_SECRET di produksi wajib minimal 32 karakter acak yang kuat."
      );
    }
    return new TextEncoder().encode(envSecret);
  }

  if (isProd) {
    throw new Error(
      "JWT_SECRET belum dikonfigurasi (atau masih memakai nilai default yang tidak aman). Set JWT_SECRET minimal 32 karakter di environment variables."
    );
  }

  if (!globalForAuth.devEphemeralJwtSecret) {
    globalForAuth.devEphemeralJwtSecret = randomBytes(32).toString("hex");
  }
  return new TextEncoder().encode(globalForAuth.devEphemeralJwtSecret);
}

export function passwordHashFingerprint(passwordHash: string): string {
  return createHash("sha256").update(passwordHash).digest("hex").slice(0, 16);
}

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

export async function signToken(
  payload: SessionUser,
  passwordHash?: string,
  expiresIn: string = "7d"
): Promise<string> {
  const claims: Record<string, unknown> = {
    id: payload.id,
    name: payload.name,
    email: payload.email,
    role: payload.role,
    isVerified: payload.isVerified,
  };
  if (passwordHash) {
    claims.ph = passwordHashFingerprint(passwordHash);
  }
  return new SignJWT(claims)
    .setProtectedHeader({ alg: "HS256" })
    .setIssuedAt()
    .setExpirationTime(expiresIn)
    .sign(resolveJwtSecretBytes());
}

interface VerifiedJwtClaims extends SessionUser {
  ph?: string;
}

export async function verifyToken(token: string): Promise<VerifiedJwtClaims | null> {
  try {
    const { payload } = await jwtVerify(token, resolveJwtSecretBytes());
    if (!payload.id || !payload.email || !payload.role) return null;
    return {
      id: String(payload.id),
      name: String(payload.name ?? ""),
      email: String(payload.email),
      role: String(payload.role) as SessionUser["role"],
      isVerified: Boolean(payload.isVerified),
      ph: typeof payload.ph === "string" ? payload.ph : undefined,
    };
  } catch {
    return null;
  }
}

/**
 * Mengambil sesi pengguna dengan validasi langsung ke database:
 * - Perubahan peran (mis. admin/pedagang diturunkan) langsung berlaku seketika.
 * - Perubahan password atau penghapusan akun langsung mencabut token lama.
 */
export async function getSessionUser(): Promise<SessionUser | null> {
  const cookieStore = await cookies();
  const token = cookieStore.get(TOKEN_COOKIE_NAME)?.value;
  if (!token) return null;
  const claims = await verifyToken(token);
  if (!claims) return null;

  try {
    const dbUser = await prisma.user.findUnique({
      where: { id: claims.id },
      select: {
        id: true,
        name: true,
        email: true,
        role: true,
        isVerified: true,
        passwordHash: true,
      },
    });
    if (!dbUser) return null;

    // Fail-closed: token wajib memiliki sidik passwordHash yang cocok agar password rotation selalu mencabut sesi lama
    if (!claims.ph || claims.ph !== passwordHashFingerprint(dbUser.passwordHash)) {
      return null;
    }

    const role = dbUser.role as SessionUser["role"];
    if (role !== "VISITOR" && role !== "MERCHANT" && role !== "ADMIN") {
      return null;
    }

    return {
      id: dbUser.id,
      name: dbUser.name,
      email: dbUser.email,
      role,
      isVerified: dbUser.isVerified,
    };
  } catch {
    return null;
  }
}

export async function requireRole(
  roles: Array<SessionUser["role"]>
): Promise<SessionUser | null> {
  const user = await getSessionUser();
  if (!user) return null;
  if (!roles.includes(user.role)) return null;
  return user;
}
