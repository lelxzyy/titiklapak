import Link from "next/link";
import Image from "next/image";
import { T, CategoryName, LocationSchedule, LocationSummary } from "@/lib/i18n";
import { ensureSeeded, prisma } from "@/lib/db";
import { computeStandStatus } from "@/lib/stand-status";
import { isLocationActive, isZoneActive, isCategoryActive } from "@/lib/stand-visibility";
import { getLocationMeta } from "@/lib/locations-meta";
import { safeImageSrc } from "@/lib/validators";
import { Shell } from "@/components/Shell";
import { StandCard } from "@/components/StandCard";
import { OpenNowGrid, QuickSearchBar } from "@/components/HomeInteractiveSections";
import { SpinLapakWidget } from "@/components/SpinLapakWidget";
import { BudgetHunterWidget } from "@/components/BudgetHunterWidget";
import { MiniMapPreview } from "@/components/MiniMapPreview";
import { HorizontalCarousel } from "@/components/HorizontalCarousel";
import { SunmorOverviewSection } from "@/components/SunmorOverviewSection";
import type { LatLng } from "@/lib/sunmor-graph";
import {
  MapPin,
  ArrowRight,
  Store,
  ClipboardCheck,
  MessagesSquare,
  Clock,
  ExternalLink,
} from "lucide-react";

export const dynamic = "force-dynamic";

function Eyebrow({ children }: { children: React.ReactNode }) {
  return (
    <span className="inline-flex items-center gap-2 text-xs font-extrabold tracking-[0.14em] uppercase text-brick">
      <span className="w-6 h-[3px] rounded-full bg-sun inline-block" />
      {children}
    </span>
  );
}

async function loadHomeData() {
  await ensureSeeded();
  const weekCutoffMs = Date.now() - 7 * 24 * 60 * 60 * 1000;
  const [categories, stands, zones, locations, boundary] = await Promise.all([
    prisma.category.findMany({
      include: { _count: { select: { stands: { where: { isVerified: true } } } } },
      orderBy: { name: "asc" },
    }),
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
      orderBy: [{ isFeatured: "desc" }, { visitCount: "desc" }],
    }),
    prisma.zone.findMany({ orderBy: { code: "asc" } }),
    prisma.location.findMany({
      include: {
        _count: {
          select: { stands: { where: { isVerified: true } }, zones: true },
        },
      },
      orderBy: { createdAt: "asc" },
    }),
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
  return {
    categories: activeCategories,
    stands: activeStands,
    zones: activeZones,
    locations: activeLocations,
    boundary,
    weekCutoffMs,
  };
}

export default async function HomePage() {
  const { categories, stands, zones, locations, boundary, weekCutoffMs } =
    await loadHomeData();

  const enrichedStands = stands.map((s) => ({
    ...s,
    computedStatus: computeStandStatus(s),
    minPrice: s.products.length > 0 ? Math.min(...s.products.map((p) => p.price)) : null,
    availableCount: s.products.filter((p) => p.stockStatus !== "SOLD_OUT").length,
  }));

  // Ambil 1–6 booth pilihan yang mewakili seluruh kawasan Sunmor & CFD Jogja
  const featuredCandidates = enrichedStands.filter((s) => s.isFeatured);
  const featuredByLocation = new Map<string, (typeof enrichedStands)[number]>();
  for (const s of featuredCandidates) {
    const slug = s.location?.slug ?? "other";
    if (!featuredByLocation.has(slug)) {
      featuredByLocation.set(slug, s);
    }
  }
  const featuredStands = [
    ...featuredByLocation.values(),
    ...featuredCandidates.filter(
      (s) => !Array.from(featuredByLocation.values()).some((x) => x.code === s.code)
    ),
  ].slice(0, 6);

  const openNowStands = enrichedStands.filter((s) => s.computedStatus.isOpenNow);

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
      {/* HERO MULTI-SUNMOR & CFD JOGJA */}
      <section className="grid grid-cols-1 lg:grid-cols-2 gap-8 lg:gap-10 items-center pt-6 sm:pt-10 lg:pt-12 pb-8 sm:pb-10">
        <div className="min-w-0">
          <Eyebrow><T k="heroEyebrow" /></Eyebrow>
          <h1 className="font-display font-black text-[32px] sm:text-[46px] lg:text-[50px] leading-[1.06] tracking-tight mt-3">
            <T k="heroTitle1" />
            <br />
            <T k="heroTitle2" />{" "}
            <span className="text-brick"><T k="heroTitleAccent" /></span>
          </h1>
          <p className="mt-4 text-sm sm:text-base lg:text-[17px] text-ink-2 leading-relaxed max-w-xl">
            <T k="heroDesc" />
          </p>
          <div className="mt-6 flex flex-col sm:flex-row gap-3">
            <Link
              href="/discover"
              className="inline-flex items-center justify-center gap-2 rounded-full bg-sun text-ink border-2 border-ink px-7 py-3.5 font-extrabold shadow-[0_3px_0_#17352b] hover:-translate-y-px transition-transform"
            >
              <T k="findBooth" /> <ArrowRight className="w-4 h-4" />
            </Link>
            <Link
              href="/map"
              className="inline-flex items-center justify-center gap-2 rounded-full bg-transparent text-ink border-2 border-ink px-7 py-3.5 font-extrabold hover:bg-paper-2 transition-colors"
            >
              <MapPin className="w-4 h-4" /> <T k="viewZoneMap" />
            </Link>
          </div>
        </div>

        <div className="min-w-0 w-full overflow-hidden bg-card border-2 border-ink rounded-3xl p-3.5 sm:p-4 shadow-[6px_6px_0_rgba(23,53,43,0.9)] lg:shadow-[8px_8px_0_rgba(23,53,43,0.9)] lg:rotate-[0.4deg]">
          <MiniMapPreview
            boundaryPolygon={boundaryPolygon}
            locations={locations}
            zones={zones}
            stands={enrichedStands}
          />
        </div>
      </section>

      {/* IKHTISAR SUNMOR JOGJA — Editorial-Civic Overview */}
      <SunmorOverviewSection
        locations={locations.map((l) => ({
          id: l.id,
          slug: l.slug,
          name: l.name,
          city: l.city,
          description: l.description,
          centerLat: l.centerLat,
          centerLng: l.centerLng,
        }))}
        zones={zones.map((z) => ({
          id: z.id,
          code: z.code,
          name: z.name,
          locationId: z.locationId,
        }))}
        categories={categories.map((c) => ({
          id: c.id,
          slug: c.slug,
          name: c.name,
        }))}
        stands={enrichedStands.map((s) => ({
          code: s.code,
          locationSlug: s.location?.slug ?? null,
          zoneCode: s.zone.code,
          categorySlug: s.category.slug,
          manualStatus: s.manualStatus,
          isOpenNow: s.computedStatus.isOpenNow,
          isNewThisWeek: s.createdAt.getTime() >= weekCutoffMs,
          isSample: Boolean(s.isSample),
        }))}
      />

      {/* PENCARIAN */}
      <section className="bg-ink text-white rounded-3xl p-6 sm:p-8 shadow-[0_10px_30px_rgba(23,53,43,0.18)]">
        <h2 className="font-display font-black text-2xl sm:text-3xl"><T k="cravingTitle" /></h2>
        <p className="text-white/80 mt-1 mb-5">
          <T k="cravingDesc" />
        </p>
        <QuickSearchBar
          categories={categories}
          stands={enrichedStands.map((s) => ({
            code: s.code,
            name: s.name,
            category: { name: s.category.name, slug: s.category.slug },
            zone: { code: s.zone.code, name: s.zone.name },
            location: s.location
              ? { slug: s.location.slug, name: s.location.name }
              : null,
            products: s.products.map((p) => ({ name: p.name })),
          }))}
        />
      </section>

      {/* 6 KAWASAN SUNMOR AKTIF DI JOGJA — Carousel geser horizontal ala Shopee */}
      <section id="locations" className="pt-10 pb-4">
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3 mb-5">
          <div>
            <Eyebrow><T k="locationsEyebrow" /></Eyebrow>
            <h2 className="font-display font-black text-2xl sm:text-4xl tracking-tight mt-2">
              <T k="locationsTitle" />
            </h2>
            <p className="text-ink-2 mt-1.5 text-sm sm:text-base max-w-2xl">
              <T k="locationsDesc" />
            </p>
          </div>
          <Link href="/map?location=all" className="font-extrabold text-sm sm:text-base text-brick hover:underline shrink-0 whitespace-nowrap">
            <T k="seeAllLocationsMap" />
          </Link>
        </div>

        <HorizontalCarousel ariaLabel="Daftar 6 kawasan Sunmor Jogja" gapClass="gap-3 sm:gap-4">
          {locations.map((loc, idx) => {
            const meta = getLocationMeta(loc);
            return (
              <div
                key={loc.id}
                className="w-[78%] sm:w-[calc((100%-1rem)/2)] lg:w-[calc((100%-2rem)/3)] shrink-0 snap-start flex"
              >
                <article className="h-full w-full bg-card border-2 border-ink rounded-2xl p-4 sm:p-5 shadow-[0_4px_0_rgba(23,53,43,0.85)] flex flex-col justify-between gap-3 hover:-translate-y-0.5 transition-transform">
                  <div className="space-y-2">
                    <div className="flex items-start justify-between gap-2">
                      <span className="inline-flex items-center justify-center w-7 h-7 rounded-full bg-sun border-2 border-ink text-xs font-black text-ink shrink-0">
                        {idx + 1}
                      </span>
                      <span className="rounded-full bg-[#dff2e4] text-[#11603f] px-2.5 py-0.5 text-[11px] font-extrabold shrink-0 whitespace-nowrap">
                        <T k="activeBooths" vars={{ n: loc._count.stands }} /> · {loc._count.zones} <T k="zoneUnit" />
                      </span>
                    </div>

                    <div>
                      <h3 className="font-display font-black text-base sm:text-lg leading-snug text-ink line-clamp-1">
                        {meta.shortName}
                      </h3>
                      <p className="text-xs font-semibold text-ink-2 flex items-center gap-1 mt-0.5 truncate">
                        <MapPin className="w-3.5 h-3.5 text-brick shrink-0" />
                        <span className="truncate">{loc.city}</span>
                      </p>
                    </div>

                    <p className="text-xs font-bold text-ink flex items-center gap-1.5 bg-paper-2 border border-line rounded-xl px-3 py-2 truncate">
                      <Clock className="w-3.5 h-3.5 text-leaf shrink-0" />
                      <span className="truncate"><LocationSchedule slug={loc.slug} location={loc} /></span>
                    </p>

                    <p className="text-xs text-ink-2 leading-relaxed line-clamp-2 min-h-[2.3rem]">
                      <LocationSummary slug={loc.slug} fallbackDescription={loc.description} location={loc} />
                    </p>
                  </div>

                  <div className="pt-2 border-t border-dashed border-line space-y-2">
                    <div className="flex items-center gap-2">
                      <Link
                        href={`/map?location=${encodeURIComponent(loc.slug)}`}
                        className="flex-1 inline-flex items-center justify-center gap-1.5 rounded-full bg-ink text-white border-2 border-ink px-3.5 py-2 text-xs font-extrabold hover:bg-brick transition-colors"
                      >
                        <MapPin className="w-3.5 h-3.5" />
                        <T k="openLocationMap" />
                      </Link>
                      <Link
                        href={`/discover?location=${encodeURIComponent(loc.slug)}`}
                        className="inline-flex items-center justify-center rounded-full bg-paper-2 text-ink border-2 border-ink px-3.5 py-2 text-xs font-extrabold hover:bg-sun transition-colors"
                      >
                        <T k="boothListShort" />
                      </Link>
                    </div>

                    <div className="flex items-center justify-between text-[11px] font-bold text-ink-2 px-1">
                      <a
                        href={meta.mapsUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1 hover:text-leaf"
                      >
                        Google Maps <ExternalLink className="w-3 h-3" />
                      </a>
                      {meta.igUrl && (
                        <a
                          href={meta.igUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1 text-brick hover:underline"
                        >
                          {meta.igLabel ?? "Info IG"} <ExternalLink className="w-3 h-3" />
                        </a>
                      )}
                    </div>
                  </div>
                </article>
              </div>
            );
          })}
        </HorizontalCarousel>
      </section>

      {/* KATEGORI — Shopee-style Horizontal Carousel */}
      <section id="categories" className="py-8">
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-2.5 mb-5">
          <div>
            <Eyebrow><T k="categoriesEyebrow" /></Eyebrow>
            <h2 className="font-display font-black text-2xl sm:text-4xl tracking-tight mt-2">
              <T k="categoriesTitle" />
            </h2>
          </div>
          <Link href="/discover" className="font-extrabold text-sm sm:text-base text-brick hover:underline shrink-0 whitespace-nowrap">
            <T k="seeAllBooths" />
          </Link>
        </div>

        <HorizontalCarousel ariaLabel="Kategori UMKM Sunmor" gapClass="gap-3 sm:gap-4">
          {categories.map((cat) => (
            <Link
              key={cat.id}
              href={`/discover?category=${cat.slug}`}
              className="w-[42%] sm:w-[calc((100%-3rem)/4)] lg:w-[calc((100%-5rem)/6)] shrink-0 snap-start group bg-card border-2 border-ink rounded-2xl overflow-hidden shadow-[0_3px_0_rgba(23,53,43,0.85)] hover:-translate-y-0.5 transition-transform"
            >
              <div className="relative aspect-square overflow-hidden bg-paper">
                <Image
                  src={safeImageSrc(cat.image)}
                  alt=""
                  fill
                  sizes="(max-width: 640px) 44vw, (max-width: 1024px) 25vw, 180px"
                  className="object-cover group-hover:scale-105 transition-transform duration-300"
                />
              </div>
              <div className="p-2.5 sm:p-3 flex items-center justify-between gap-1">
                <div className="min-w-0">
                  <h3 className="font-extrabold text-sm leading-tight truncate">
                    <CategoryName slug={cat.slug} fallback={cat.name} />
                  </h3>
                  <p className="text-xs font-semibold text-ink-2">
                    {cat._count.stands} <T k="boothUnit" />
                  </p>
                </div>
                <span aria-hidden="true" className="font-black text-sm group-hover:translate-x-0.5 transition-transform shrink-0">→</span>
              </div>
            </Link>
          ))}
        </HorizontalCarousel>
      </section>

      {/* BOOTH PILIHAN LINTAS KAWASAN — Shopee-style Horizontal Carousel */}
      {featuredStands.length > 0 && (
        <section className="py-4 pb-10">
          <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-2.5 mb-5">
            <div>
              <Eyebrow><T k="featuredEyebrow" /></Eyebrow>
              <h2 className="font-display font-black text-2xl sm:text-4xl tracking-tight mt-2">
                <T k="featuredTitle" />
              </h2>
              <p className="text-ink-2 mt-1.5 text-sm sm:text-base max-w-2xl">
                <T k="featuredDesc" />
              </p>
            </div>
            <Link href="/discover" className="font-extrabold text-sm sm:text-base text-brick hover:underline shrink-0 whitespace-nowrap">
              <T k="allBooths" />
            </Link>
          </div>
          <HorizontalCarousel ariaLabel="Booth pilihan lintas kawasan">
            {featuredStands.map((stand) => (
              <div
                key={stand.code}
                className="w-[45.5%] sm:w-[calc((100%-2rem)/3)] xl:w-[calc((100%-3rem)/4)] shrink-0 snap-start flex"
              >
                <StandCard stand={stand} />
              </div>
            ))}
          </HorizontalCarousel>
        </section>
      )}

      {/* STATUS BUKA SESUAI JADWAL */}
      <section className="bg-paper-2 border-2 border-line rounded-3xl p-5 sm:p-8 mb-12 min-w-0">
        <Eyebrow><T k="openStatusEyebrow" /></Eyebrow>
        <h2 className="font-display font-black text-3xl sm:text-4xl tracking-tight mt-2 mb-2">
          {openNowStands.length > 0 ? (
            <T k="openNowCount" vars={{ n: openNowStands.length }} />
          ) : (
            <T k="openSundayTitle" />
          )}
        </h2>
        <p className="text-ink-2 max-w-2xl mb-6">
          <T k="openStatusDesc" />
        </p>
        <OpenNowGrid stands={openNowStands} />
      </section>

      {/* PLAYFUL DISCOVERY: SPIN THE LAPAK + PASAR QUEST + BUDGET HUNTER */}
      <section className="py-4 pb-12 space-y-6 min-w-0">
        <div className="grid grid-cols-1 md:grid-cols-12 gap-6 items-stretch">
          <div className="min-w-0 md:col-span-6">
            <SpinLapakWidget stands={enrichedStands} />
          </div>
          <div className="min-w-0 md:col-span-6 bg-leaf text-white border-2 border-ink rounded-3xl shadow-[0_4px_0_#17352b] p-5 sm:p-8 flex flex-col justify-between gap-5">
            <div className="space-y-3">
              <span className="inline-block rounded-full border-2 border-ink bg-sun text-ink px-3 py-0.5 text-[11px] font-black uppercase tracking-wider">
                <T k="questBannerBadge" />
              </span>
              <h3 className="font-display text-2xl sm:text-4xl font-black leading-[1.05] tracking-tight">
                <T k="questBannerTitle" />
              </h3>
              <p className="text-xs sm:text-sm text-[#e9f0e6] leading-relaxed">
                <T k="questBannerDesc" />
              </p>
            </div>
            <div className="flex flex-wrap gap-3">
              <Link
                href="/quest"
                className="inline-flex items-center gap-2 rounded-full bg-sun text-ink border-2 border-ink px-7 py-3.5 text-xs font-extrabold uppercase tracking-[0.1em] hover:bg-card transition-colors whitespace-nowrap"
              >
                <T k="questBannerCta" />
              </Link>
            </div>
          </div>
        </div>

        <BudgetHunterWidget locations={locations} />
      </section>

      {/* MASALAH & BUKTI */}
      <section className="py-4 pb-12">
        <Eyebrow><T k="problemEyebrow" /></Eyebrow>
        <h2 className="font-display font-black text-3xl sm:text-4xl tracking-tight mt-2 mb-3">
          <T k="problemTitle" />
        </h2>
        <p className="text-ink-2 max-w-3xl mb-7">
          <T k="problemDesc" />
        </p>
        <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
          <article className="min-w-0 bg-paper-2 border-2 border-line rounded-3xl p-5 sm:p-6">
            <ClipboardCheck className="w-7 h-7 text-brick mb-3" />
            <p className="font-display font-black text-3xl"><T k="respondents" /></p>
            <h3 className="font-extrabold mt-1"><T k="surveyTitle" /></h3>
            <p className="text-ink-2 text-sm mt-1">
              <T k="surveyBody" />
            </p>
            <span className="inline-block mt-3 rounded-full bg-[#fff0c2] text-[#7a5600] px-2.5 py-0.5 text-[11px] font-extrabold">
              <T k="fillAfterSurvey" />
            </span>
          </article>
          <article className="min-w-0 bg-paper-2 border-2 border-line rounded-3xl p-5 sm:p-6">
            <MessagesSquare className="w-7 h-7 text-leaf mb-3" />
            <p className="font-display font-black text-3xl">5 dari 11</p>
            <h3 className="font-extrabold mt-1"><T k="visitorVoice" /></h3>
            <p className="text-ink-2 text-sm mt-1">
              <T k="visitorQuote" />
            </p>
          </article>
          <article className="min-w-0 bg-paper-2 border-2 border-line rounded-3xl p-5 sm:p-6">
            <Store className="w-7 h-7 text-zone-d mb-3" />
            <p className="font-display font-black text-3xl">1 penjual</p>
            <h3 className="font-extrabold mt-1"><T k="merchantVoice" /></h3>
            <p className="text-ink-2 text-sm mt-1">
              <T k="merchantQuote" />
            </p>
          </article>
        </div>
        <div className="mt-4 flex flex-col items-start gap-1.5 text-sm text-ink-2">
          <p className="leading-relaxed">
            <T k="verifiedNote" />
          </p>
          <Link href="/about" className="font-extrabold text-brick hover:underline whitespace-nowrap">
            <T k="readFullStory" />
          </Link>
        </div>
      </section>

      {/* PEDAGANG + RINGKASAN 6 KAWASAN AKTIF */}
      <section className="grid grid-cols-1 lg:grid-cols-5 gap-5 pb-14 min-w-0 items-stretch">
        <div className="min-w-0 lg:col-span-3 bg-leaf text-white border-2 border-ink rounded-3xl p-5 sm:p-7 lg:p-8 shadow-[0_4px_0_rgba(23,53,43,0.85)] flex flex-col justify-between gap-6">
          <div className="space-y-5">
            <div>
              <span className="inline-flex items-center gap-2 text-xs font-extrabold tracking-[0.14em] uppercase text-[#ffe9b8]">
                <span className="w-6 h-[3px] rounded-full bg-sun inline-block" />
                <T k="forMerchants" />
              </span>
              <h2 className="font-display font-black text-2xl sm:text-3xl lg:text-4xl tracking-tight mt-2 leading-tight">
                <T k="merchantCtaTitle" />
              </h2>
            </div>

            <ol className="space-y-2.5">
              {(["merchantStep1", "merchantStep2", "merchantStep3"] as const).map(
                (stepKey, i) => (
                  <li
                    key={stepKey}
                    className="flex items-start gap-3 rounded-2xl bg-white/10 border border-white/15 px-4 py-3 text-sm text-white/95 leading-relaxed"
                  >
                    <span className="w-6 h-6 rounded-full bg-sun text-ink border border-ink text-xs font-extrabold grid place-items-center shrink-0 mt-0.5">
                      {i + 1}
                    </span>
                    <span className="min-w-0">
                      <T k={stepKey} />
                    </span>
                  </li>
                )
              )}
            </ol>
          </div>

          <div className="pt-4 border-t border-white/15 flex flex-col sm:flex-row sm:items-center justify-between gap-3.5">
            <p className="text-white/85 text-xs sm:text-sm leading-snug max-w-xs">
              <T k="freePilot" />
            </p>
            <Link
              href="/register"
              className="inline-flex items-center justify-center gap-2 rounded-full bg-sun text-ink border-2 border-ink px-6 py-3 text-sm font-extrabold shadow-[0_3px_0_#17352b] hover:-translate-y-px transition-transform whitespace-nowrap shrink-0"
            >
              <Store className="w-4 h-4 shrink-0" /> <T k="registerBooth" />
            </Link>
          </div>
        </div>

        <div className="min-w-0 lg:col-span-2 bg-card border-2 border-ink rounded-3xl p-5 sm:p-7 shadow-[0_4px_0_rgba(23,53,43,0.85)]">
          <Eyebrow><T k="roadmapEyebrow" /></Eyebrow>
          <h2 className="font-display font-black text-2xl tracking-tight mt-2">
            <T k="roadmapTitle" />
          </h2>
          <p className="text-ink-2 text-sm mt-2">
            <T k="roadmapDesc" />
          </p>
          <ul className="mt-5 space-y-2.5">
            {locations.map((loc) => {
              const meta = getLocationMeta(loc);
              return (
                <li
                  key={loc.id}
                  className="flex items-center justify-between gap-2 min-w-0 border-b-2 border-dashed border-line pb-2.5 last:border-b-0 last:pb-0"
                >
                  <Link
                    href={`/map?location=${encodeURIComponent(loc.slug)}`}
                    className="min-w-0 flex-1 hover:text-brick transition-colors"
                  >
                    <span className="block font-extrabold text-sm truncate">{meta.shortName}</span>
                    <span className="block text-[11px] font-semibold text-ink-2 truncate">
                      <LocationSchedule slug={loc.slug} location={loc} />
                    </span>
                  </Link>
                  <span className="rounded-full bg-[#dff2e4] text-[#11603f] px-2.5 py-0.5 text-[11px] font-extrabold shrink-0 whitespace-nowrap">
                    <T k="activeBooths" vars={{ n: loc._count.stands }} />
                  </span>
                </li>
              );
            })}
          </ul>
          <Link href="/map" className="inline-flex items-center gap-2 mt-6 font-extrabold text-brick hover:underline whitespace-nowrap">
            <MapPin className="w-4 h-4 shrink-0" /> <T k="exploreSunmorMap" />
          </Link>
        </div>
      </section>
    </Shell>
  );
}
