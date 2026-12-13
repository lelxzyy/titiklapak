import { NextResponse } from "next/server";
import { ensureSeeded, prisma } from "@/lib/db";

export async function GET() {
  const hasDbUrl = Boolean(process.env.DATABASE_URL || process.env.MONGODB_URI);
  try {
    await ensureSeeded();
    const [users, stands, categories] = await Promise.all([
      prisma.user.count(),
      prisma.stand.count(),
      prisma.category.count(),
    ]);
    return NextResponse.json({
      ok: true,
      hasDbUrl,
      counts: { users, stands, categories },
    });
  } catch (err) {
    const message = err instanceof Error ? err.message : "Unknown DB error";
    return NextResponse.json(
      { ok: false, hasDbUrl, error: message },
      { status: 500 }
    );
  }
}
