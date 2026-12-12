import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";

export async function POST(
  _req: Request,
  context: { params: Promise<{ code: string }> }
) {
  try {
    const { code } = await context.params;
    const updated = await prisma.stand.update({
      where: { code: code.toUpperCase() },
      data: { visitCount: { increment: 1 } },
      select: { code: true, visitCount: true },
    });
    return NextResponse.json(updated);
  } catch {
    return NextResponse.json({ error: "Stand not found." }, { status: 404 });
  }
}
