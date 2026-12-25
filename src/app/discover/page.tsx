import { ensureSeeded, prisma } from "@/lib/db";
import { computeStandStatus } from "@/lib/stand-status";
import { Shell } from "@/components/Shell";
import { T } from "@/lib/i18n";
import { DiscoverClient } from "@/components/DiscoverClient";
import { BudgetHunterWidget } from "@/components/BudgetHunterWidget";
import { SpinLapakWidget } from "@/components/SpinLapakWidget";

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

  const [stands, categories, zones, locations] = await Promise.all([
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

  return (
    <Shell>
      <section className="py-10 sm:py-12">
        <span className="inline-flex items-center gap-2 text-xs font-extrabold tracking-[0.14em] uppercase text-brick">
          <span className="w-6 h-[3px] rounded-full bg-sun inline-block" />
          <T k="catalogEyebrow" />
        </span>
        <h1 className="font-display font-black text-4xl sm:text-5xl tracking-tight mt-3">
          <T k="catalogTitle" />
        </h1>
        <p className="text-ink-2 mt-3 max-w-2xl leading-relaxed">
<T k="catalogDesc" />
        </p>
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
