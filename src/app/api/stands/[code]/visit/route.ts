import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import {
  getClientIp,
  isRateLimited,
  recordRateLimitHit,
} from "@/lib/rate-limit";

/**
 * Hitung kunjungan halaman stand, didedupe per IP + kode stand
 * (maks 1 hitungan per 10 menit) agar tidak bisa di-spam
 * untuk menggelembungkan visitCount.
 */
export async function POST(
  req: Request,
  context: { params: Promise<{ code: string }> }
) {
  try {
    const { code } = await context.params;
    const standCode = code.toUpperCase();
    const rateKey = `visit:${getClientIp(req)}:${standCode}`;

    if (isRateLimited(rateKey, 1)) {
      const current = await prisma.stand.findUnique({
        where: { code: standCode, isVerified: true },
        select: { code: true, visitCount: true },
      });
      if (!current) {
        return NextResponse.json(
          { error: "Stand not found." },
          { status: 404 }
        );
      }
      return NextResponse.json(current);
    }

    const updated = await prisma.stand.update({
      where: { code: standCode, isVerified: true },
      data: { visitCount: { increment: 1 } },
      select: { code: true, visitCount: true },
    });
    recordRateLimitHit(rateKey, 10 * 60 * 1000);
    return NextResponse.json(updated);
  } catch {
    return NextResponse.json({ error: "Stand not found." }, { status: 404 });
  }
}
