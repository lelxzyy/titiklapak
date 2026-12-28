import { NextResponse } from "next/server";
import { ensureSeeded, prisma } from "@/lib/db";

/**
 * Health check publik: hanya status ok/degraded.
 * Detail internal (jumlah data, pesan error DB) tidak ditampilkan
 * agar tidak membocorkan isi database ke publik.
 */
export async function GET() {
  try {
    await ensureSeeded();
    await prisma.stand.count();
    return NextResponse.json({ ok: true, status: "ok" });
  } catch (err) {
    console.error("GET /api/health error:", err);
    return NextResponse.json(
      { ok: false, status: "degraded" },
      { status: 503 }
    );
  }
}
