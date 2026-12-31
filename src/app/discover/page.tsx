import Link from "next/link";
import type { Metadata } from "next";
import { MapPin } from "lucide-react";

export const metadata: Metadata = {
  title: "Katalog Booth UMKM Sunmor Jogja",
  description:
    "Cari dan filter booth kuliner, minuman, fashion, aksesoris, dan kerajinan di 6 kawasan Sunmor Jogja lengkap dengan kode stand, harga, dan status buka.",
};
import { ensureSeeded, prisma } from "@/lib/db";
import { computeStandStatus } from "@/lib/stand-status";
import { isLocationActive, isZoneActive, isCategoryActive } from "@/lib/stand-visibility";
import { Shell } from "@/components/Shell";
import { T } from "@/lib/i18n";
import { DiscoverClient } from "@/components/DiscoverClient";
import { BudgetHunterWidget } from "@/components/BudgetHunterWidget";
import { SpinLapakWidget } from "@/components/SpinLapakWidget";
import { MiniMapPreview } from "@/components/MiniMapPreview";
import type { LatLng } from "@/lib/sunmor-graph";

export const dynamic = "force-dynamic";

export default async function DiscoverPage({
  searchParams,
}: {
  searchParams: Promise<{
    q?: string;
    category?: string;
    status?: string;
    location?: string;
  }>;
}) {
  const { q, category, status, location } = await searchParams;
  await ensureSeeded();

  const [stands, categories, zones, locations, boundary] = await Promise.all([
    prisma.stand.findMany({
      where: { isVerified: true },
      include: {
        category: true,
        zone: true,
        location: true,
        products: {
          select: {
            id: true,
            name: true,
            price: true,
            stockQty: true,
            stockStatus: true,
          },
          orderBy: { price: "asc" },
        },
      },
      orderBy: [{ isFeatured: "desc" }, { code: "asc" }],
    }),
    prisma.category.findMany({ orderBy: { name: "asc" } }),
    prisma.zone.findMany({ orderBy: { code: "asc" } }),
    prisma.location.findMany({ orderBy: { createdAt: "asc" } }),
    prisma.mapBoundary.findFirst(),
  ]);

  const activeCategories = categories.filter(isCategoryActive);
  const activeLocations = locations.filter(isLocationActive);
  const activeLocationIds = new Set(activeLocations.map((l) => l.id));
  const activeZones = zones.filter(
    (z) => isZoneActive(z) && (!z.locationId || activeLocationIds.has(z.locationId))
  );
  const activeStands = stands.filter(
    (s) =>
      isLocationActive(s.location) &&
      isZoneActive(s.zone) &&
      isCategoryActive(s.category)
  );

  const enriched = activeStands.map((s) => ({
    ...s,
    computedStatus: computeStandStatus(s),
    minPrice:
      s.products.length > 0
        ? Math.min(...s.products.map((p) => p.price))
        : null,
    availableCount: s.products.filter((p) => p.stockStatus !== "SOLD_OUT")
      .length,
  }));

  let boundaryPolygon: LatLng[] = [];
  if (boundary?.polygonJson) {
    try {
      boundaryPolygon = JSON.parse(boundary.polygonJson) as LatLng[];
    } catch {
      boundaryPolygon = [];
    }
  }

  return (
    <Shell>
      <section className="py-7 sm:py-10">
        {/* Header Katalog + Mini-Map interaktif di sisi kanan */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 lg:gap-8 items-center">
          <div className="lg:col-span-7 min-w-0">
            <span className="inline-flex items-center gap-2 text-xs font-extrabold tracking-[0.14em] uppercase text-brick">
              <span className="w-6 h-[3px] rounded-full bg-sun inline-block" />
              <T k="catalogEyebrow" />
            </span>
            <h1 className="font-display font-black text-3xl sm:text-5xl tracking-tight leading-[1.06] mt-3">
              <T k="catalogTitle" />
            </h1>
            <p className="text-ink-2 mt-3 max-w-2xl leading-relaxed text-sm sm:text-base">
              <T k="catalogDesc" />
            </p>
            <div className="mt-5 flex flex-wrap items-center gap-2.5 text-xs font-extrabold">
              <span className="rounded-full bg-paper-2 border-2 border-line px-3.5 py-1.5 text-ink">
                <T k="areaCountLabel" vars={{ n: activeLocations.length }} />
              </span>
              <span className="rounded-full bg-paper-2 border-2 border-line px-3.5 py-1.5 text-ink">
                <T k="boothCountLabel" vars={{ n: enriched.length }} />
              </span>
              <Link
                href={
                  location && location.toLowerCase() !== "all"
                    ? `/map?location=${encodeURIComponent(location.toLowerCase())}`
                    : "/map"
                }
                className="inline-flex items-center gap-1.5 rounded-full bg-sun text-ink border-2 border-ink px-4 py-1.5 shadow-[0_2px_0_#17352b] hover:-translate-y-px transition-transform"
              >
                <MapPin className="w-3.5 h-3.5" /> <T k="viewZoneMap" />
              </Link>
            </div>
            {enriched.some((s) => s.isSample) && (
              <p className="mt-3 text-xs text-ink-2">
                <T k="catalogSampleNotice" />
              </p>
            )}
          </div>

          <div className="lg:col-span-5 min-w-0 w-full overflow-hidden bg-card border-2 border-ink rounded-3xl p-3.5 shadow-[6px_6px_0_rgba(23,53,43,0.9)]">
            <MiniMapPreview
              boundaryPolygon={boundaryPolygon}
              locations={activeLocations}
              zones={activeZones}
              stands={enriched}
              initialSlug={location?.toLowerCase() ?? null}
              compact
            />
          </div>
        </div>

        <div className="mt-8">
          <DiscoverClient
            stands={enriched}
            categories={activeCategories}
            zones={activeZones}
            locations={activeLocations}
            initialQuery={q ?? ""}
            initialCategory={category?.toLowerCase() ?? "all"}
            initialStatus={status?.toUpperCase() ?? "ALL"}
            initialLocation={location?.toLowerCase() ?? "ALL"}
          />
        </div>

        <div className="mt-12 space-y-6">
          <div className="grid grid-cols-1 md:grid-cols-12 gap-6 items-stretch">
            <div className="min-w-0 md:col-span-6">
              <SpinLapakWidget stands={enriched} />
            </div>
            <div className="min-w-0 md:col-span-6 bg-leaf text-white border-2 border-ink rounded-3xl shadow-[0_4px_0_#17352b] p-5 sm:p-7 flex flex-col justify-between gap-5">
              <div className="space-y-3">
                <span className="inline-block rounded-full border-2 border-ink bg-sun text-ink px-3 py-0.5 text-[11px] font-black uppercase tracking-wider">
                  <T k="questBannerBadge" />
                </span>
                <h3 className="font-display text-2xl sm:text-3xl font-black leading-[1.08] tracking-tight">
                  <T k="questBannerTitle" />
                </h3>
                <p className="text-xs sm:text-sm text-[#e9f0e6] leading-relaxed">
                  <T k="questBannerDesc" />
                </p>
              </div>
              <div className="flex flex-wrap gap-3">
                <Link
                  href="/quest"
                  className="inline-flex items-center gap-2 rounded-full bg-sun text-ink border-2 border-ink px-6 py-3 text-xs font-extrabold uppercase tracking-[0.1em] hover:bg-card transition-colors whitespace-nowrap"
                >
                  <T k="questBannerCta" />
                </Link>
              </div>
            </div>
          </div>

          <BudgetHunterWidget locations={activeLocations} />
        </div>
      </section>
    </Shell>
  );
}
