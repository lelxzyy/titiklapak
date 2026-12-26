import Link from "next/link";
import { MapPin } from "lucide-react";
import { ensureSeeded, prisma } from "@/lib/db";
import { computeStandStatus } from "@/lib/stand-status";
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
      include: {
        category: true,
        zone: true,
        location: true,
        products: { orderBy: { price: "asc" } },
      },
      orderBy: [{ isFeatured: "desc" }, { code: "asc" }],
    }),
    prisma.category.findMany({ orderBy: { name: "asc" } }),
    prisma.zone.findMany({ orderBy: { code: "asc" } }),
    prisma.location.findMany({ orderBy: { createdAt: "asc" } }),
    prisma.mapBoundary.findFirst(),
  ]);

  const enriched = stands.map((s) => ({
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
                <T k="areaCountLabel" vars={{ n: locations.length }} />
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
          </div>

          <div className="lg:col-span-5 min-w-0 w-full overflow-hidden bg-card border-2 border-ink rounded-3xl p-3.5 shadow-[6px_6px_0_rgba(23,53,43,0.9)]">
            <MiniMapPreview
              boundaryPolygon={boundaryPolygon}
              locations={locations}
              zones={zones}
              stands={enriched}
              initialSlug={location?.toLowerCase() ?? null}
              compact
            />
          </div>
        </div>

        <div className="mt-8">
          <DiscoverClient
            stands={enriched}
            categories={categories}
            zones={zones}
            locations={locations}
            initialQuery={q ?? ""}
            initialCategory={category?.toLowerCase() ?? "all"}
            initialStatus={status?.toUpperCase() ?? "ALL"}
            initialLocation={location?.toLowerCase() ?? "ALL"}
          />
        </div>

        <div className="mt-12 space-y-6">
          <BudgetHunterWidget locations={locations} />
          <SpinLapakWidget stands={enriched} />
        </div>
      </section>
    </Shell>
  );
}
