import type { Metadata } from "next";
import Link from "next/link";
import { LogIn, Stamp } from "lucide-react";
import { getSessionUser, type SessionUser } from "@/lib/auth";
import { ensureSeeded, prisma } from "@/lib/db";
import { Shell } from "@/components/Shell";
import { QuestClient } from "@/components/QuestClient";
import { T } from "@/lib/i18n";
import { computeStandStatus } from "@/lib/stand-status";
import { isLocationActive, isZoneActive, isCategoryActive } from "@/lib/stand-visibility";

export const metadata: Metadata = {
  title: "Pasar Quest",
  description:
    "Dapatkan misi jajan acak di Sunmor Jogja terdekat, klaim stempel saat tiba di depan stand, lalu unduh poster atau video kenanganmu.",
};

export const dynamic = "force-dynamic";

async function QuestMission({ user }: { user: SessionUser }) {
  const [locations, stands, serverStamps] = await Promise.all([
    prisma.location.findMany({
      select: {
        id: true,
        slug: true,
        name: true,
        city: true,
        centerLat: true,
        centerLng: true,
        isActive: true,
      },
      orderBy: { createdAt: "asc" },
    }),
    prisma.stand.findMany({
      where: { isVerified: true },
      select: {
        code: true,
        name: true,
        image: true,
        lat: true,
        lng: true,
        zoneId: true,
        locationId: true,
        openDays: true,
        openTime: true,
        closeTime: true,
        manualStatus: true,
        statusUpdatedAt: true,
        isSample: true,
        category: { select: { name: true, slug: true, isActive: true } },
        zone: { select: { code: true, name: true, isActive: true } },
        location: { select: { slug: true, name: true, isActive: true } },
        products: { select: { price: true }, orderBy: { price: "asc" }, take: 1 },
      },
      orderBy: { code: "asc" },
    }),
    prisma.questStamp.findMany({
      where: { userId: user.id },
      select: {
        id: true,
        zoneId: true,
        standCode: true,
        standName: true,
        createdAt: true,
      },
      orderBy: { createdAt: "desc" },
    }),
  ]);

  const serializedStamps = serverStamps.map((s) => ({
    ...s,
    createdAt: s.createdAt.toISOString(),
  }));

  const activeLocations = locations.filter(isLocationActive);
  const activeStands = stands.filter(
    (s) =>
      isLocationActive(s.location) &&
      isZoneActive(s.zone) &&
      isCategoryActive(s.category)
  );

  const serializedStands = activeStands.map((s) => ({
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
    isOpenNow: computeStandStatus(s).isOpenNow,
    isSample: Boolean(s.isSample),
  }));

  return (
    <QuestClient
      locations={activeLocations}
      stands={serializedStands}
      serverStamps={serializedStamps}
      userId={user.id}
      userName={user.name}
    />
  );
}

function QuestLoginGate() {
  return (
    <div className="bg-card border-2 border-ink rounded-3xl shadow-[0_5px_0_#17352b] p-6 sm:p-10 max-w-3xl mx-auto text-center space-y-5">
      <div className="w-16 h-16 rounded-full bg-sun border-2 border-ink mx-auto grid place-items-center shadow-[0_3px_0_#17352b]">
        <Stamp className="w-8 h-8 text-ink" />
      </div>
      <div className="space-y-2.5 max-w-xl mx-auto">
        <h2 className="font-display text-2xl sm:text-3xl font-black tracking-tight text-ink">
          <T k="questLoginTitle" />
        </h2>
        <p className="text-sm text-ink-2 leading-relaxed">
          <T k="questLoginDesc" />
        </p>
      </div>
      <div className="flex flex-col sm:flex-row items-center justify-center gap-3">
        <Link
          href="/login?next=/quest"
          className="w-full sm:w-auto min-h-[48px] inline-flex items-center justify-center gap-2 rounded-full bg-leaf text-white border-2 border-ink px-7 py-3 text-xs sm:text-sm font-extrabold uppercase tracking-wider shadow-[0_3px_0_#17352b] hover:bg-ink transition-colors"
        >
          <LogIn className="w-4 h-4 shrink-0" /> <T k="loginNow" />
        </Link>
        <Link
          href="/register?next=/quest"
          className="w-full sm:w-auto min-h-[48px] inline-flex items-center justify-center gap-2 rounded-full bg-paper-2 text-ink border-2 border-ink px-6 py-3 text-xs sm:text-sm font-extrabold uppercase tracking-wider hover:bg-sun transition-colors"
        >
          <T k="registerFree" />
        </Link>
      </div>
    </div>
  );
}

export default async function QuestPage() {
  await ensureSeeded();
  const user = await getSessionUser();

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

        {user ? <QuestMission user={user} /> : <QuestLoginGate />}
      </section>
    </Shell>
  );
}
