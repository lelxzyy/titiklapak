import type { Metadata } from "next";
import { getSessionUser } from "@/lib/auth";

export const metadata: Metadata = {
  title: "Pasar Quest — Stempel Digital Sunmor Jogja",
  description:
    "Check-in di booth UMKM lintas zona Sunmor Jogja dengan verifikasi GPS, kumpulkan stempel digital, dan unduh kartu Penakluk Sunmor untuk IG Story.",
};
import { ensureSeeded, prisma } from "@/lib/db";
import { Shell } from "@/components/Shell";
import { QuestClient } from "@/components/QuestClient";
import { T } from "@/lib/i18n";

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
            <T k="questPageEyebrow" />
          </span>
          <h1 className="font-display font-black text-4xl sm:text-5xl tracking-tight text-ink mt-3">
            <T k="questPageTitle" />
          </h1>
          <p className="text-ink-2 mt-3 max-w-2xl leading-relaxed">
            <T k="questPageDesc1" />
            <strong><T k="questPageDescStrong" /></strong>
            <T k="questPageDesc2" />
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
