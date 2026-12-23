import { ensureSeeded, prisma } from "@/lib/db";
import { computeStandStatus } from "@/lib/stand-status";
import { Shell } from "@/components/Shell";
import { DiscoverClient } from "@/components/DiscoverClient";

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
      <section className="px-5 sm:px-10 py-10 sm:py-12">
        <div className="mb-8">
          <span className="text-[11px] font-extrabold uppercase tracking-[0.16em] text-[#E72B2B]">
            TITIK LAPAK DIRECTORY
          </span>
          <h1 className="text-3xl sm:text-5xl font-black uppercase tracking-tight text-[#171717] mt-1">
            DISCOVER UMKM SUNMOR.
          </h1>
          <p className="text-sm text-[#171717]/80 mt-2 max-w-2xl">
            Jelajahi seluruh pedagang UMKM di kawasan Sunday Morning UGM lengkap
            dengan kode stand, zona lokasi, status operasional real-time, dan
            katalog produk.
          </p>
        </div>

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
      </section>
    </Shell>
  );
}
