import Link from "next/link";
import { ensureSeeded, prisma } from "@/lib/db";
import { computeStandStatus } from "@/lib/stand-status";
import { Shell } from "@/components/Shell";
import { StandCard } from "@/components/StandCard";
import {
  BurstStrokesLeft,
  BurstStrokesRight,
  EditorialUnderline,
  SparkleIcon,
} from "@/components/DoodleAccents";
import {
  OpenNowGrid,
  QuickSearchBar,
} from "@/components/HomeInteractiveSections";
import { MiniMapPreview } from "@/components/MiniMapPreview";
import type { LatLng } from "@/lib/sunmor-graph";
import { MapPin, ArrowRight } from "lucide-react";

export const dynamic = "force-dynamic";

export default async function HomePage() {
  await ensureSeeded();
  const [categories, stands, zones, locations, boundary] = await Promise.all([
    prisma.category.findMany({
      include: { _count: { select: { stands: true } } },
      orderBy: { name: "asc" },
    }),
    prisma.stand.findMany({
      include: {
        category: true,
        zone: true,
        location: true,
        products: { orderBy: { price: "asc" } },
      },
      orderBy: [{ isFeatured: "desc" }, { visitCount: "desc" }],
    }),
    prisma.zone.findMany({ orderBy: { code: "asc" } }),
    prisma.location.findMany({
      include: { _count: { select: { stands: true } } },
      orderBy: { createdAt: "asc" },
    }),
    prisma.mapBoundary.findFirst(),
  ]);

  const enrichedStands = stands.map((s) => ({
    ...s,
    computedStatus: computeStandStatus(s),
    minPrice:
      s.products.length > 0
        ? Math.min(...s.products.map((p) => p.price))
        : null,
    availableCount: s.products.filter((p) => p.stockStatus !== "SOLD_OUT")
      .length,
  }));

  const featuredStands = enrichedStands
    .filter((s) => s.isFeatured)
    .slice(0, 3);
  const openNowStands = enrichedStands.filter(
    (s) => s.computedStatus.isOpenNow
  );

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
      {/* 2. HERO SECTION */}
      <section className="relative bg-[#F5EBDD] pt-10 sm:pt-14 px-5 sm:px-10 overflow-hidden border-b-[1.5px] border-[#171717]">
        {/* Top Tagline Pill */}
        <div className="flex justify-center mb-5">
          <span className="inline-flex items-center gap-2 rounded-full border-[1.5px] border-[#171717] bg-[#FFF9F0] px-4 py-1 text-[10px] sm:text-xs font-extrabold uppercase tracking-[0.12em] text-center">
            <SparkleIcon className="w-3.5 h-3.5 shrink-0" />
            SUNMOR UGM · ALKID · PASAR KRANGGAN &amp; LAINNYA
          </span>
        </div>

        {/* Oversized Editorial Heading with Playful Burst Doodles */}
        <div className="relative max-w-4xl mx-auto text-center">
          <div className="flex items-center justify-center gap-3 sm:gap-5">
            <BurstStrokesLeft className="hidden sm:block w-8 h-10 shrink-0" />
            <h1 className="text-[32px] sm:text-[54px] lg:text-[64px] font-black uppercase leading-[0.98] tracking-[-0.03em] text-[#171717]">
              DISCOVER YOUR FAVORITE{" "}
              <span className="relative inline-block text-[#E72B2B]">
                LAPAK.
                <EditorialUnderline className="w-full h-3.5 absolute -bottom-1.5 left-0" />
              </span>
            </h1>
            <BurstStrokesRight className="hidden sm:block w-8 h-10 shrink-0" />
          </div>

          <p className="mt-5 text-sm sm:text-base text-[#171717]/80 max-w-2xl mx-auto font-normal leading-relaxed">
            Temukan UMKM favorit, jajanan viral, dan stand lokal di berbagai
            kawasan pasar rakyat Yogyakarta — lengkap dengan status buka
            real-time, info stok produk, dan navigasi GPS.
          </p>

          {/* CTA Buttons */}
          <div className="mt-7 flex flex-col sm:flex-row items-center justify-center gap-3.5">
            <Link
              href="/map"
              className="w-full sm:w-auto inline-flex items-center justify-center gap-2 rounded-full bg-[#171717] text-[#F5EBDD] border-[1.5px] border-[#171717] px-8 py-3.5 text-xs font-extrabold uppercase tracking-[0.12em] hover:bg-[#E72B2B] hover:text-[#FFF9F0] transition-colors editorial-shadow-sm"
            >
              <MapPin className="w-4 h-4" />
              EXPLORE PETA LAPAK
            </Link>
            <Link
              href="/discover?category=food"
              className="w-full sm:w-auto inline-flex items-center justify-center gap-2 rounded-full bg-[#FFF9F0] text-[#171717] border-[1.5px] border-[#171717] px-8 py-3.5 text-xs font-extrabold uppercase tracking-[0.12em] hover:bg-[#E99A45] transition-colors"
            >
              FIND YOUR FAVORITE FOOD
              <ArrowRight className="w-4 h-4" />
            </Link>
          </div>
        </div>

        {/* 3 Angled Editorial Product/UMKM Showcase (cleanly padded on mobile so never clipped) */}
        <div className="mt-10 sm:mt-12 grid grid-cols-3 gap-2.5 sm:gap-6 max-w-4xl mx-auto items-end pb-7 sm:pb-0 sm:-mb-6 px-1 sm:px-0">
          {/* Left Angled Card - Orange Accent */}
          <Link
            href="/stands/SM-A001"
            className="group relative bg-[#E99A45] border-[1.5px] border-[#171717] p-1.5 sm:p-3 sm:-rotate-3 hover:rotate-0 transition-transform duration-300 editorial-shadow-sm sm:editorial-shadow"
          >
            <div className="aspect-[3/4] overflow-hidden border-[1.5px] border-[#171717] bg-[#FFF9F0]">
              <img
                src="/images/bakso-bakar.jpg"
                alt="Bakso Bakar Mas Bro"
                className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
              />
            </div>
            <div className="mt-1.5 sm:mt-2 flex items-center justify-between text-[#171717]">
              <span className="text-[9px] sm:text-xs font-black uppercase truncate">
                SM-A001
              </span>
              <span className="hidden sm:inline text-[10px] font-bold uppercase">
                Food
              </span>
            </div>
          </Link>

          {/* Center Hero Card - Red Accent */}
          <Link
            href="/stands/SM-B012"
            className="group relative z-10 bg-[#E72B2B] border-[1.5px] border-[#171717] p-2 sm:p-3.5 sm:translate-y-1 hover:-translate-y-1 transition-transform duration-300 editorial-shadow-sm sm:editorial-shadow"
          >
            <span className="absolute -top-2.5 left-1/2 -translate-x-1/2 rounded-full border-[1.5px] border-[#171717] bg-[#FFF9F0] px-2 sm:px-3 py-0.5 text-[8px] sm:text-[10px] font-black uppercase tracking-wider text-[#171717] whitespace-nowrap">
              MOST POPULAR
            </span>
            <div className="aspect-[3/4] overflow-hidden border-[1.5px] border-[#171717] bg-[#FFF9F0]">
              <img
                src="/images/es-teh-jumbo.jpg"
                alt="Es Teh Jumbo Cak Gendut"
                className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
              />
            </div>
            <div className="mt-1.5 sm:mt-2 flex items-center justify-between text-[#FFF9F0]">
              <span className="text-[9px] sm:text-xs font-black uppercase truncate">
                SM-B012
              </span>
              <span className="hidden sm:inline text-[10px] font-bold uppercase">
                Zona B
              </span>
            </div>
          </Link>

          {/* Right Angled Card - Deep Black Accent */}
          <Link
            href="/stands/SM-C003"
            className="group relative bg-[#171717] border-[1.5px] border-[#171717] p-1.5 sm:p-3 sm:rotate-3 hover:rotate-0 transition-transform duration-300 editorial-shadow-sm sm:editorial-shadow"
          >
            <div className="aspect-[3/4] overflow-hidden border-[1.5px] border-[#171717] bg-[#FFF9F0]">
              <img
                src="/images/thrift-fashion.jpg"
                alt="Thrift & Vintage Bulaksumur"
                className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
              />
            </div>
            <div className="mt-1.5 sm:mt-2 flex items-center justify-between text-[#F5EBDD]">
              <span className="text-[9px] sm:text-xs font-black uppercase truncate">
                SM-C003
              </span>
              <span className="hidden sm:inline text-[10px] font-bold uppercase">
                Fashion
              </span>
            </div>
          </Link>
        </div>
      </section>

      {/* 3. QUICK SEARCH SECTION */}
      <section className="bg-[#FFF9F0] px-5 sm:px-10 py-10 border-b-[1.5px] border-[#171717]">
        <div className="text-center mb-5">
          <p className="text-[11px] font-extrabold uppercase tracking-[0.16em] text-[#E72B2B]">
            INSTANT STAND &amp; MENU FINDER
          </p>
          <h2 className="text-xl sm:text-2xl font-black uppercase tracking-tight text-[#171717] mt-1">
            WHAT ARE YOU CRAVING TODAY?
          </h2>
        </div>
        <QuickSearchBar categories={categories} />
      </section>

      {/* 4. CATEGORY SECTION */}
      <section
        id="categories"
        className="bg-[#F5EBDD] px-5 sm:px-10 py-12 border-b-[1.5px] border-[#171717]"
      >
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 mb-8">
          <div>
            <span className="text-[11px] font-extrabold uppercase tracking-[0.16em] text-[#E72B2B]">
              BROWSE BY INTEREST
            </span>
            <h2 className="text-2xl sm:text-4xl font-black uppercase tracking-tight text-[#171717] mt-1">
              WHAT ARE YOU LOOKING FOR?
            </h2>
          </div>
          <Link
            href="/discover"
            className="inline-flex items-center justify-center rounded-full border-[1.5px] border-[#171717] bg-[#FFF9F0] px-5 py-2 text-[11px] font-bold uppercase tracking-[0.08em] hover:bg-[#171717] hover:text-[#F5EBDD] transition-colors self-start sm:self-auto"
          >
            VIEW ALL CATEGORIES
          </Link>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-4">
          {categories.map((cat) => (
            <Link
              key={cat.id}
              href={`/discover?category=${cat.slug}`}
              className="group bg-[#FFF9F0] border-[1.5px] border-[#171717] flex flex-col overflow-hidden hover:-translate-y-0.5 hover:shadow-[4px_4px_0px_#171717] transition-all"
            >
              <div className="aspect-square w-full overflow-hidden border-b-[1.5px] border-[#171717] bg-[#F5EBDD]">
                <img
                  src={cat.image}
                  alt={cat.name}
                  className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                />
              </div>
              <div className="p-3 flex items-center justify-between gap-1">
                <div>
                  <h3 className="text-xs sm:text-sm font-extrabold uppercase tracking-tight text-[#171717]">
                    {cat.name}
                  </h3>
                  <p className="text-[10px] font-semibold text-[#171717]/65">
                    {cat._count.stands} Stands
                  </p>
                </div>
                <span className="text-xs font-black group-hover:translate-x-0.5 transition-transform">
                  →
                </span>
              </div>
            </Link>
          ))}
        </div>
      </section>

      {/* 5. FEATURED UMKM SECTION ("MEET THE LOCAL HEROES.") */}
      <section className="bg-[#F5EBDD] px-5 sm:px-10 py-12 border-b-[1.5px] border-[#171717]">
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 mb-8">
          <div>
            <span className="text-[11px] font-extrabold uppercase tracking-[0.16em] text-[#E72B2B]">
              CURATED SUNMOR FAVORITES
            </span>
            <h2 className="text-2xl sm:text-4xl font-black uppercase tracking-tight text-[#171717] mt-1">
              MEET THE LOCAL HEROES.
            </h2>
          </div>
          <Link
            href="/discover"
            className="inline-flex items-center justify-center rounded-full border-[1.5px] border-[#171717] bg-[#FFF9F0] px-5 py-2 text-[11px] font-bold uppercase tracking-[0.08em] hover:bg-[#171717] hover:text-[#F5EBDD] transition-colors self-start sm:self-auto"
          >
            VIEW ALL UMKM
          </Link>
        </div>

        {/* Responsive grid so mobile cards never get clipped horizontally */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5">
          {featuredStands.map((stand, idx) => (
            <StandCard
              key={stand.code}
              stand={stand}
              showExploreSticker={idx === 0}
            />
          ))}
        </div>
      </section>

      {/* 6. OPEN NOW SECTION */}
      <section className="bg-[#FFF9F0] px-5 sm:px-10 py-12 border-b-[1.5px] border-[#171717]">
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 mb-6">
          <div>
            <span className="inline-flex items-center gap-1.5 rounded-full border-[1.5px] border-[#171717] bg-[#72966B] text-[#FFF9F0] px-3 py-0.5 text-[10px] font-extrabold uppercase tracking-wider mb-2">
              <span className="w-1.5 h-1.5 rounded-full bg-[#FFF9F0]" />
              LIVE STATUS · {openNowStands.length} STANDS ACTIVE
            </span>
            <h2 className="text-2xl sm:text-4xl font-black uppercase tracking-tight text-[#171717]">
              OPEN AND READY TO SERVE.
            </h2>
          </div>
          <Link
            href="/discover?status=OPEN"
            className="inline-flex items-center justify-center rounded-full border-[1.5px] border-[#171717] bg-[#F5EBDD] px-5 py-2 text-[11px] font-bold uppercase tracking-[0.08em] hover:bg-[#171717] hover:text-[#F5EBDD] transition-colors self-start sm:self-auto"
          >
            SEE ALL OPEN STANDS
          </Link>
        </div>

        <OpenNowGrid stands={openNowStands} />
      </section>

      {/* 7. EXPLORE MULTI-LOCATION & MAP BANNER */}
      <section className="bg-[#F5EBDD] px-5 sm:px-10 py-12 space-y-8">
        {/* Multi-Location Picker Strip */}
        <div>
          <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3 mb-5">
            <div>
              <span className="text-[11px] font-extrabold uppercase tracking-[0.16em] text-[#E72B2B]">
                MULTI-LOKASI PASAR RAKYAT
              </span>
              <h2 className="text-2xl sm:text-3xl font-black uppercase tracking-tight text-[#171717] mt-0.5">
                JELAJAHI BERBAGAI KAWASAN.
              </h2>
            </div>
            <Link
              href="/discover"
              className="text-xs font-extrabold uppercase tracking-wider text-[#E72B2B] hover:underline"
            >
              Lihat Semua Lapak →
            </Link>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            {locations.map((loc) => (
              <Link
                key={loc.id}
                href={`/map?location=${loc.slug}`}
                className="group bg-[#FFF9F0] border-[1.5px] border-[#171717] p-4 flex flex-col justify-between gap-2 hover:-translate-y-0.5 hover:shadow-[4px_4px_0px_#171717] transition-all"
              >
                <div>
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[10px] font-extrabold uppercase tracking-wider text-[#E72B2B]">
                      {loc.city}
                    </span>
                    <span className="rounded-full border border-[#171717] bg-[#F5EBDD] px-2.5 py-0.5 text-[10px] font-black">
                      {loc._count.stands} Stand
                    </span>
                  </div>
                  <h3 className="text-base font-black uppercase tracking-tight mt-1 group-hover:text-[#E72B2B] transition-colors">
                    {loc.name}
                  </h3>
                  <p className="text-xs text-[#171717]/75 mt-1 line-clamp-2">
                    {loc.description}
                  </p>
                </div>
                <span className="text-[11px] font-extrabold uppercase tracking-wider pt-2 border-t border-[#171717]/15">
                  Buka Peta Kawasan →
                </span>
              </Link>
            ))}
          </div>
        </div>

        <div className="bg-[#FFF9F0] border-[1.5px] border-[#171717] editorial-shadow p-6 sm:p-8 grid grid-cols-1 lg:grid-cols-12 gap-8 items-center">
          <div className="lg:col-span-5 space-y-4">
            <span className="inline-block rounded-full border-[1.5px] border-[#171717] bg-[#E72B2B] text-[#FFF9F0] px-3 py-1 text-[10px] font-extrabold uppercase tracking-[0.14em]">
              GPS + WALKWAY NAVIGATION
            </span>
            <h2 className="text-3xl sm:text-4xl font-black uppercase leading-[1.02] tracking-tight text-[#171717]">
              LOST IN SUNMOR? NOT ANYMORE.
            </h2>
            <p className="text-sm text-[#171717]/80 leading-relaxed">
              Find exactly where you are and discover the fastest way to your
              favorite stand. Dilengkapi batas kawasan resmi Sunmor UGM,
              pembagian Zona A–D, kode stand unik, dan rute jalan kaki akurat.
            </p>
            <div className="pt-2 flex flex-wrap gap-3">
              <Link
                href="/map"
                className="inline-flex items-center gap-2 rounded-full bg-[#171717] text-[#F5EBDD] border-[1.5px] border-[#171717] px-7 py-3.5 text-xs font-extrabold uppercase tracking-[0.12em] hover:bg-[#E72B2B] hover:text-[#FFF9F0] transition-colors editorial-shadow-sm"
              >
                <MapPin className="w-4 h-4" />
                OPEN SUNMOR MAP
              </Link>
              <Link
                href="/register"
                className="inline-flex items-center gap-2 rounded-full bg-[#F5EBDD] text-[#171717] border-[1.5px] border-[#171717] px-6 py-3.5 text-xs font-extrabold uppercase tracking-[0.1em] hover:bg-[#E99A45] transition-colors"
              >
                DAFTAR UMKM
              </Link>
            </div>
          </div>

          <div className="lg:col-span-7">
            <MiniMapPreview
              boundaryPolygon={boundaryPolygon}
              zones={zones}
              stands={enrichedStands}
            />
            <p className="mt-2 text-[11px] font-semibold text-[#171717]/70 flex items-center justify-between">
              <span>Klik marker kode stand untuk detail atau buka peta penuh.</span>
              <Link
                href="/map"
                className="font-extrabold text-[#E72B2B] hover:underline uppercase"
              >
                Full Screen Map →
              </Link>
            </p>
          </div>
        </div>
      </section>
    </Shell>
  );
}
