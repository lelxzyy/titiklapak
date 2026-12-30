import { prisma } from "@/lib/db";

function isUniqueConflict(err: unknown): boolean {
  return (err as { code?: string } | null)?.code === "P2002";
}

/** Simpan satu stempel per booth untuk tiap akun; aman bila dipanggil berulang. */
export async function saveQuestStamp(
  userId: string,
  stand: { code: string; name: string; zoneId: string }
) {
  const where = { userId_standCode: { userId, standCode: stand.code } };
  const include = { zone: true };

  const existing = await prisma.questStamp.findUnique({ where, include });
  if (existing) return { stamp: existing, alreadyCollected: true };

  try {
    const stamp = await prisma.questStamp.create({
      data: {
        userId,
        zoneId: stand.zoneId,
        standCode: stand.code,
        standName: stand.name,
      },
      include,
    });
    return { stamp, alreadyCollected: false };
  } catch (err) {
    if (!isUniqueConflict(err)) throw err;
    // Dua klaim bersamaan untuk booth yang sama: pakai yang sudah tersimpan.
    const raced = await prisma.questStamp.findUnique({ where, include });
    if (raced) return { stamp: raced, alreadyCollected: true };
    // Index unik lama (userId, zoneId) masih ada: jalankan `npx prisma db push`.
    throw err;
  }
}
