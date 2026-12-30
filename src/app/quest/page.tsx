import type { Metadata } from "next";
import { getSessionUser } from "@/lib/auth";
import { ensureSeeded, prisma } from "@/lib/db";
import { Shell } from "@/components/Shell";
import { QuestClient } from "@/components/QuestClient";
import { T } from "@/lib/i18n";

export const metadata: Metadata = {
  title: "Pasar Quest — TitikLapak",
  description:
    "Dapatkan misi jajan acak di Sunmor Jogja terdekat, klaim stempel saat tiba di depan stand, lalu unduh poster atau video kenanganmu.",
};

export const dynamic = "force-dynamic";

export default async function QuestPage() {
  await ensureSeeded();
  const user = await getSessionUser();

  const [locations, stands, serverStamps] = await Promise.all([
    prisma.location.findMany({
      select: {
        id: true,
        slug: true,
        name: true,
        city: true,
        centerLat: true,
        centerLng: true,
      },
      orderBy: { createdAt: "asc" },
    }),
    prisma.stand.findMany({
      select: {
        code: true,
        name: true,
        image: true,
        lat: true,
        lng: true,
        zoneId: true,
        locationId: true,
        category: { select: { name: true, slug: true } },
        zone: { select: { code: true, name: true } },
        location: { select: { slug: true, name: true } },
        products: { select: { price: true }, orderBy: { price: "asc" }, take: 1 },
      },
      orderBy: { code: "asc" },
    }),
    user
      ? prisma.questStamp.findMany({
          where: { userId: user.id },
          select: {
            id: true,
            zoneId: true,
            standCode: true,
            standName: true,
            createdAt: true,
          },
          orderBy: { createdAt: "desc" },
        })
      : Promise.resolve([]),
  ]);

  const serializedStamps = serverStamps.map((s) => ({
    ...s,
    createdAt: s.createdAt.toISOString(),
  }));

  const serializedStands = stands.map((s) => ({
    code: s.code,
    name: s.name,
    image: s.image,
    categoryName: s.category.name,
    categorySlug: s.category.slug,
    minPrice: s.products[0]?.price ?? null,
    lat: s.lat,
    lng: s.lng,
    zoneId: s.zoneId,
    zoneCode: s.zone.code,
    zoneName: s.zone.name,
    locationId: s.locationId,
    locationSlug: s.location?.slug ?? null,
    locationName: s.location?.name ?? null,
  }));

  return (
    <Shell>
      <section className="py-8 sm:py-12 space-y-8">
        <div>
          <span className="inline-flex items-center gap-2 text-xs font-extrabold tracking-[0.14em] uppercase text-brick">
            <span className="w-6 h-[3px] rounded-full bg-sun inline-block" />
            <T k="questPageEyebrow" />
          </span>
          <h1 className="font-display font-black text-3xl sm:text-5xl tracking-tight text-ink mt-3">
            <T k="questPageTitle" />
          </h1>
          <p className="text-sm sm:text-base text-ink-2 mt-3 max-w-2xl leading-relaxed">
            <T k="questPageDesc1" />
            <strong>
              <T k="questPageDescStrong" />
            </strong>
            <T k="questPageDesc2" />
          </p>
        </div>

        <QuestClient
          locations={locations}
          stands={serializedStands}
          serverStamps={serializedStamps}
          userName={user?.name ?? null}
        />
      </section>
    </Shell>
  );
}
