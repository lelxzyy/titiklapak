import { getSessionUser } from "@/lib/auth";
import { ensureSeeded, prisma } from "@/lib/db";
import { Shell } from "@/components/Shell";
import { QuestClient } from "@/components/QuestClient";

export const dynamic = "force-dynamic";

export default async function QuestPage() {
  await ensureSeeded();
  const user = await getSessionUser();

  const zones = await prisma.zone.findMany({
    include: { location: { select: { name: true, slug: true } } },
    orderBy: { code: "asc" },
  });

  const serverStamps = user
    ? await prisma.questStamp.findMany({
        where: { userId: user.id },
        include: {
          zone: {
            include: { location: { select: { name: true, slug: true } } },
          },
        },
        orderBy: { createdAt: "desc" },
      })
    : [];

  const serializedStamps = serverStamps.map((s) => ({
    ...s,
    createdAt: s.createdAt.toISOString(),
  }));

  return (
    <Shell>
      <section className="py-10 sm:py-12 space-y-8">
        <div>
          <span className="inline-flex items-center gap-2 text-xs font-extrabold tracking-[0.14em] uppercase text-brick">
            <span className="w-6 h-[3px] rounded-full bg-sun inline-block" />
            GAMIFIKASI JELAJAH PASAR
          </span>
          <h1 className="font-display font-black text-4xl sm:text-5xl tracking-tight text-ink mt-3">
            Pasar Quest &amp; Stamp Digital.
          </h1>
          <p className="text-ink-2 mt-3 max-w-2xl leading-relaxed">
            Jelajahi berbagai zona di kawasan pasar, check-in di lapak favorit,
            kumpulkan stempel digital, dan bagikan kartu{" "}
            <strong>Penakluk Sunmor</strong> ke Instagram Story!
          </p>
        </div>

        <QuestClient
          zones={zones}
          serverStamps={serializedStamps}
          userName={user?.name ?? null}
        />
      </section>
    </Shell>
  );
}
