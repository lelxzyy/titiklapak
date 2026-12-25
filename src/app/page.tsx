import Link from "next/link";
import { T, CategoryName } from "@/lib/i18n";
import { ensureSeeded, prisma } from "@/lib/db";
import { computeStandStatus } from "@/lib/stand-status";
import { Shell } from "@/components/Shell";
import { StandCard } from "@/components/StandCard";
import { OpenNowGrid, QuickSearchBar } from "@/components/HomeInteractiveSections";
import { SpinLapakWidget } from "@/components/SpinLapakWidget";
import { BudgetHunterWidget } from "@/components/BudgetHunterWidget";
import { MiniMapPreview } from "@/components/MiniMapPreview";
import type { LatLng } from "@/lib/sunmor-graph";
import { MapPin, ArrowRight, Store, ClipboardCheck, MessagesSquare } from "lucide-react";

export const dynamic = "force-dynamic";

function Eyebrow({ children }: { children: React.ReactNode }) {
  return (
    <span className="inline-flex items-center gap-2 text-xs font-extrabold tracking-[0.14em] uppercase text-brick">
      <span className="w-6 h-[3px] rounded-full bg-sun inline-block" />
      {children}
    </span>
  );
}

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
    minPrice: s.products.length > 0 ? Math.min(...s.products.map((p) => p.price)) : null,
    availableCount: s.products.filter((p) => p.stockStatus !== "SOLD_OUT").length,
  }));

  /* Pilot difokuskan ke satu objek konkret: UMKM booth Sunmor UGM.
     Kawasan lain ditampilkan sebagai roadmap "segera hadir", bukan kawasan aktif. */
  const sunmorStands = enrichedStands.filter((s) => s.location?.slug === "sunmor-ugm");
  const pilotStands = sunmorStands.length > 0 ? sunmorStands : enrichedStands;
  const sunmorZones = zones.filter((z) => z.code.startsWith("ZONA-"));
  const featuredStands = pilotStands.filter((s) => s.isFeatured).slice(0, 3);
  const openNowStands = pilotStands.filter((s) => s.computedStatus.isOpenNow);
  const otherLocations = locations.filter((l) => l.slug !== "sunmor-ugm");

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
      {/* HERO */}
      <section className="grid lg:grid-cols-2 gap-10 items-center pt-10 sm:pt-14 pb-10">
        <div>
          <Eyebrow><T k="heroEyebrow" /></Eyebrow>
          <h1 className="font-display font-black text-[38px] sm:text-[54px] leading-[1.05] tracking-tight mt-3">
            <T k="heroTitle1" />
            <br />
            <T k="heroTitle2" />{" "}
            <span className="text-brick"><T k="heroTitleAccent" /></span>
          </h1>
          <p className="mt-5 text-base sm:text-lg text-ink-2 leading-relaxed max-w-xl">
<T k="heroDesc" />
          </p>
          <div className="mt-7 flex flex-col sm:flex-row gap-3">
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
          <dl className="mt-9 flex flex-wrap gap-x-8 gap-y-4">
            <div>
              <dt className="sr-only">Booth terdaftar</dt>
              <dd className="font-display font-black text-3xl leading-none">{pilotStands.length}</dd>
              <dd className="text-sm font-bold text-ink-2 mt-1"><T k="statBooths" /></dd>
            </div>
            <div>
              <dt className="sr-only">Zona</dt>
              <dd className="font-display font-black text-3xl leading-none">{sunmorZones.length || 4}</dd>
              <dd className="text-sm font-bold text-ink-2 mt-1"><T k="statZones" /></dd>
            </div>
            <div>
              <dt className="sr-only">Kategori</dt>
              <dd className="font-display font-black text-3xl leading-none">{categories.length}</dd>
              <dd className="text-sm font-bold text-ink-2 mt-1"><T k="statCategories" /></dd>
            </div>
            <div>
              <dt className="sr-only">Jadwal</dt>
              <dd className="font-display font-black text-3xl leading-none"><T k="sunday" /></dd>
              <dd className="text-sm font-bold text-ink-2 mt-1">06.00–11.30 WIB</dd>
            </div>
          </dl>
        </div>

        <div className="bg-card border-2 border-ink rounded-3xl p-4 shadow-[8px_8px_0_rgba(23,53,43,0.9)] rotate-[0.6deg]">
          <div className="flex items-center justify-between mb-3 px-1">
            <p className="text-xs font-extrabold tracking-[0.14em] uppercase"><T k="zoneMapTitle" /></p>
            <Link href="/map" className="text-sm font-extrabold text-brick hover:underline">
              <T k="openFullMap" />
            </Link>
          </div>
          <MiniMapPreview boundaryPolygon={boundaryPolygon} zones={zones} stands={pilotStands} />
          <div className="flex flex-wrap gap-x-4 gap-y-1.5 mt-3 px-1 text-[13px] font-bold text-ink-2">
            {sunmorZones.map((z) => (
              <span key={z.id} className="inline-flex items-center gap-1.5">
                <span
                  className="w-3 h-3 rounded border border-ink inline-block"
                  style={{ backgroundColor: z.color ?? "#17624a" }}
                />
                {z.name.split("–")[0].trim()}
              </span>
            ))}
          </div>
          <p className="text-sm text-ink-2 mt-2 px-1">
<T k="mapHint" />
          </p>
        </div>
      </section>

      {/* PENCARIAN */}
      <section className="bg-ink text-white rounded-3xl p-6 sm:p-8 shadow-[0_10px_30px_rgba(23,53,43,0.18)]">
        <h2 className="font-display font-black text-2xl sm:text-3xl"><T k="cravingTitle" /></h2>
        <p className="text-white/80 mt-1 mb-5">
<T k="cravingDesc" />
        </p>
        <QuickSearchBar categories={categories} />
      </section>

      {/* KATEGORI */}
      <section id="categories" className="py-12">
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3 mb-7">
          <div>
            <Eyebrow><T k="categoriesEyebrow" /></Eyebrow>
            <h2 className="font-display font-black text-3xl sm:text-4xl tracking-tight mt-2">
              <T k="categoriesTitle" />
            </h2>
          </div>
          <Link href="/discover" className="font-extrabold text-brick hover:underline shrink-0">
            <T k="seeAllBooths" />
          </Link>
        </div>
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-4">
          {categories.map((cat) => (
            <Link
              key={cat.id}
              href={`/discover?category=${cat.slug}`}
              className="group bg-card border-2 border-ink rounded-2xl overflow-hidden shadow-[0_3px_0_rgba(23,53,43,0.85)] hover:-translate-y-0.5 transition-transform"
            >
              <div className="aspect-square overflow-hidden bg-paper">
                <img
                  src={cat.image}
                  alt={cat.name}
                  className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                  loading="lazy"
                />
              </div>
              <div className="p-3 flex items-center justify-between gap-1">
                <div>
                  <h3 className="font-extrabold leading-tight"><CategoryName slug={cat.slug} fallback={cat.name} /></h3>
                  <p className="text-[13px] font-semibold text-ink-2">{cat._count.stands} <T k="boothUnit" /></p>
                </div>
                <span aria-hidden="true" className="font-black group-hover:translate-x-0.5 transition-transform">→</span>
              </div>
            </Link>
          ))}
        </div>
      </section>

      {/* BOOTH PILIHAN */}
      {featuredStands.length > 0 && (
        <section className="py-4 pb-12">
          <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3 mb-7">
            <div>
              <Eyebrow><T k="featuredEyebrow" /></Eyebrow>
              <h2 className="font-display font-black text-3xl sm:text-4xl tracking-tight mt-2">
                <T k="featuredTitle" />
              </h2>
              <p className="text-ink-2 mt-2 max-w-2xl">
<T k="featuredDesc" />
              </p>
            </div>
            <Link href="/discover" className="font-extrabold text-brick hover:underline shrink-0">
              <T k="allBooths" />
            </Link>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5">
            {featuredStands.map((stand) => (
              <StandCard key={stand.code} stand={stand} />
            ))}
          </div>
        </section>
      )}

      {/* STATUS BUKA SESUAI JADWAL */}
      <section className="bg-paper-2 border-2 border-line rounded-3xl p-6 sm:p-8 mb-12">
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
      <section className="py-4 pb-12 space-y-6">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
          <div className="lg:col-span-6">
            <SpinLapakWidget stands={enrichedStands} />
          </div>
          <div className="lg:col-span-6 bg-leaf text-white border-2 border-ink rounded-3xl shadow-[0_4px_0_#17352b] p-6 sm:p-8 flex flex-col justify-between gap-5">
            <div className="space-y-3">
              <span className="inline-block rounded-full border-2 border-ink bg-sun text-ink px-3 py-0.5 text-[11px] font-black uppercase tracking-wider">
                GAMIFIKASI &amp; STAMP DIGITAL
              </span>
              <h3 className="font-display text-2xl sm:text-4xl font-black leading-[1.05] tracking-tight">
                Pasar Quest: Jadi Penakluk Sunmor!
              </h3>
              <p className="text-xs sm:text-sm text-[#e9f0e6] leading-relaxed">
                Check-in di lapak dari tiap zona berbeda untuk mengumpulkan
                stempel digital. Lengkapi koleksinya dan unduh kartu editorial
                untuk dibagikan ke Instagram Story!
              </p>
            </div>
            <div className="flex flex-wrap gap-3">
              <Link
                href="/quest"
                className="inline-flex items-center gap-2 rounded-full bg-sun text-ink border-2 border-ink px-7 py-3.5 text-xs font-extrabold uppercase tracking-[0.1em] hover:bg-card transition-colors"
              >
                Buka Pasar Quest →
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
        <div className="grid md:grid-cols-3 gap-5">
          <article className="bg-paper-2 border-2 border-line rounded-3xl p-6">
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
          <article className="bg-paper-2 border-2 border-line rounded-3xl p-6">
            <MessagesSquare className="w-7 h-7 text-leaf mb-3" />
            <p className="font-display font-black text-3xl">“…”</p>
            <h3 className="font-extrabold mt-1"><T k="visitorVoice" /></h3>
            <p className="text-ink-2 text-sm mt-1">
              <T k="visitorQuote" />
            </p>
            <span className="inline-block mt-3 rounded-full bg-[#fff0c2] text-[#7a5600] px-2.5 py-0.5 text-[11px] font-extrabold">
              <T k="fillAfterInterview" />
            </span>
          </article>
          <article className="bg-paper-2 border-2 border-line rounded-3xl p-6">
            <Store className="w-7 h-7 text-zone-d mb-3" />
            <p className="font-display font-black text-3xl">“…”</p>
            <h3 className="font-extrabold mt-1"><T k="merchantVoice" /></h3>
            <p className="text-ink-2 text-sm mt-1">
<T k="merchantQuote" />
            </p>
            <span className="inline-block mt-3 rounded-full bg-[#fff0c2] text-[#7a5600] px-2.5 py-0.5 text-[11px] font-extrabold">
              <T k="fillAfterInterview" />
            </span>
          </article>
        </div>
        <p className="text-sm text-ink-2 mt-4">
          <T k="verifiedNote" />{" "}
          <Link href="/about" className="font-extrabold text-brick hover:underline">
            <T k="readFullStory" />
          </Link>
        </p>
      </section>

      {/* PEDAGANG + ROADMAP KAWASAN */}
      <section className="grid lg:grid-cols-5 gap-5 pb-14">
        <div className="lg:col-span-3 bg-leaf text-white rounded-3xl p-7 sm:p-9">
          <p className="text-xs font-extrabold tracking-[0.14em] uppercase text-[#ffe9b8]">
            <T k="forMerchants" />
          </p>
          <h2 className="font-display font-black text-3xl sm:text-4xl tracking-tight mt-2">
            <T k="merchantCtaTitle" />
          </h2>
          <ol className="mt-5 space-y-3 text-white/90">
            <li><T k="merchantStep1" /></li>
            <li><T k="merchantStep2" /></li>
            <li><T k="merchantStep3" /></li>
          </ol>
          <p className="text-white/80 text-sm mt-4"><T k="freePilot" /></p>
          <Link
            href="/register"
            className="inline-flex items-center gap-2 mt-6 rounded-full bg-sun text-ink border-2 border-ink px-7 py-3.5 font-extrabold shadow-[0_3px_0_#17352b] hover:-translate-y-px transition-transform"
          >
            <Store className="w-4 h-4" /> <T k="registerBooth" />
          </Link>
        </div>

        <div className="lg:col-span-2 bg-card border-2 border-ink rounded-3xl p-7 shadow-[0_4px_0_rgba(23,53,43,0.85)]">
          <Eyebrow><T k="roadmapEyebrow" /></Eyebrow>
          <h2 className="font-display font-black text-2xl tracking-tight mt-2">
            <T k="roadmapTitle" />
          </h2>
          <p className="text-ink-2 text-sm mt-2">
<T k="roadmapDesc" />
          </p>
          <ul className="mt-5 space-y-3">
            <li className="flex items-center justify-between gap-3 border-b-2 border-dashed border-line pb-3">
              <span className="font-extrabold">Sunmor UGM</span>
              <span className="rounded-full bg-[#dff2e4] text-[#11603f] px-2.5 py-0.5 text-[11px] font-extrabold">
                <T k="activeBooths" vars={{ n: pilotStands.length }} />
              </span>
            </li>
            {otherLocations.map((loc) => (
              <li key={loc.id} className="flex items-center justify-between gap-3 border-b-2 border-dashed border-line pb-3">
                <span className="font-bold text-ink-2">{loc.name}</span>
                <span className="rounded-full bg-[#fff0c2] text-[#7a5600] px-2.5 py-0.5 text-[11px] font-extrabold shrink-0">
                  <T k="comingSoon" />
                </span>
              </li>
            ))}
          </ul>
          <Link href="/map" className="inline-flex items-center gap-2 mt-6 font-extrabold text-brick hover:underline">
            <MapPin className="w-4 h-4" /> <T k="exploreSunmorMap" />
          </Link>
        </div>
      </section>
    </Shell>
  );
}
