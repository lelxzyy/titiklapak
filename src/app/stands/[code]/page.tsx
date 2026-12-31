import Link from "next/link";
import Image from "next/image";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { ensureSeeded, prisma } from "@/lib/db";
import {
  computeStandStatus,
  formatIDR,
  formatRelativeTime,
} from "@/lib/stand-status";
import { Shell } from "@/components/Shell";
import { getSessionUser } from "@/lib/auth";
import { canViewStand, isLocationActive, isZoneActive, isCategoryActive } from "@/lib/stand-visibility";
import { StandStatusBadge, StockStatusBadge } from "@/components/StatusBadge";
import { BookmarkButton } from "@/components/BookmarkButton";
import { QuestCheckInButton } from "@/components/QuestCheckInButton";
import { SunburstRadiate } from "@/components/DoodleAccents";
import { VisitTracker } from "@/components/VisitTracker";
import { T, CategoryName, ScheduleText, RelativeTimeText } from "@/lib/i18n";
import { isDataImageUrl, safeImageSrc } from "@/lib/validators";
import {
  MapPin,
  Clock,
  User,
  Calendar,
  ArrowLeft,
  Navigation,
  Sparkles,
  BadgeCheck,
  ShieldAlert,
} from "lucide-react";

export const dynamic = "force-dynamic";

export async function generateMetadata({
  params,
}: {
  params: Promise<{ code: string }>;
}): Promise<Metadata> {
  const { code } = await params;
  await ensureSeeded();
  const stand = await prisma.stand.findUnique({
    where: { code: code.toUpperCase() },
    include: {
      category: true,
      zone: true,
      location: true,
      products: { orderBy: { price: "asc" }, take: 1 },
    },
  });

  if (!stand || !canViewStand(stand, await getSessionUser())) {
    return {
      title: "Booth Tidak Ditemukan",
      robots: { index: false, follow: false },
    };
  }

  const area = stand.location?.name ?? "Sunmor Jogja";
  const priceHint =
    stand.products.length > 0
      ? ` Mulai ${formatIDR(stand.products[0].price)}.`
      : "";
  const title = `${stand.name} (${stand.code}) — ${area}`;
  // Template layout menambah "| TitikLapak" hanya untuk <title>, tidak untuk OG/Twitter
  const socialTitle = `${title} | TitikLapak`;
  const description = `${stand.category.name} di ${area} (${stand.zone.code}).${priceHint} ${stand.description}`.slice(
    0,
    160
  );

  const shareableImage =
    stand.image && !isDataImageUrl(stand.image) ? stand.image : undefined;

  return {
    title,
    description,
    openGraph: {
      title: socialTitle,
      description,
      type: "website",
      images: shareableImage
        ? [{ url: shareableImage, alt: `${stand.name} — TitikLapak` }]
        : undefined,
    },
    twitter: {
      card: "summary_large_image",
      title: socialTitle,
      description,
      images: shareableImage ? [shareableImage] : undefined,
    },
  };
}

export default async function StandDetailPage({
  params,
}: {
  params: Promise<{ code: string }>;
}) {
  const { code } = await params;
  await ensureSeeded();

  const stand = await prisma.stand.findUnique({
    where: { code: code.toUpperCase() },
    include: {
      category: true,
      zone: true,
      location: true,
      products: { orderBy: { price: "asc" } },
    },
  });

  if (!stand || !canViewStand(stand, await getSessionUser())) {
    notFound();
  }

  const computed = computeStandStatus(stand);
  const areaActive = isLocationActive(stand.location);
  const zoneActive = isZoneActive(stand.zone);
  const categoryActive = isCategoryActive(stand.category);
  const minPrice =
    stand.products.length > 0
      ? Math.min(...stand.products.map((p) => p.price))
      : null;

  return (
    <Shell>
      {stand.isVerified && areaActive && zoneActive && categoryActive && (
        <VisitTracker standCode={stand.code} />
      )}

      <div className="py-5 sm:py-8 space-y-6 sm:space-y-8">
        {/* Top Back Breadcrumb */}
        <div className="flex items-center justify-between gap-3 px-1">
          <Link
            href="/discover"
            className="inline-flex items-center gap-2 rounded-full border-2 border-[#17352B] bg-[#FFFDF7] px-4 py-2 text-xs font-extrabold uppercase tracking-wider hover:bg-[#F2A81D] transition-colors whitespace-nowrap"
          >
            <ArrowLeft className="w-3.5 h-3.5 shrink-0" /> <T k="backToCatalog" />
          </Link>
          <span className="rounded-full border-2 border-[#17352B] bg-[#FBF3DF] px-3.5 py-1.5 text-xs font-black uppercase tracking-wider shrink-0">
            {stand.code}
          </span>
        </div>

        {/* Main Stand Card — sudut membulat natural (rounded-3xl luar, rounded-2xl dalam, rounded-xl konten) */}
        <section className="grid grid-cols-1 lg:grid-cols-12 bg-[#FFFDF7] border-2 border-[#17352B] rounded-3xl overflow-hidden shadow-[0_6px_0_rgba(23,53,43,0.85)]">
          {/* Left: Stand Photo with Radiating Doodle Lines */}
          <div className="min-w-0 lg:col-span-5 bg-[#FBF3DF] p-7 sm:p-10 flex items-center justify-center relative border-b-2 lg:border-b-0 lg:border-r-2 border-[#17352B] overflow-hidden">
            <SunburstRadiate className="w-72 h-72 sm:w-80 sm:h-80 text-[#17352B]/25 absolute pointer-events-none" />
            <div className="relative z-10 w-60 h-72 sm:w-72 sm:h-80 rounded-2xl border-2 border-[#17352B] bg-[#FFFDF7] p-2.5 shadow-[4px_4px_0_#17352B]">
              <div className="relative w-full h-full rounded-xl border border-[#17352B]/40 overflow-hidden">
                <Image
                  src={safeImageSrc(stand.image)}
                  alt={stand.name}
                  fill
                  priority
                  unoptimized={isDataImageUrl(safeImageSrc(stand.image))}
                  sizes="(max-width: 640px) 240px, 288px"
                  className="object-cover"
                />
              </div>
              <div className="absolute -top-3 -right-3 rounded-full bg-[#C7432B] text-[#FFFDF7] border-2 border-[#17352B] px-3 py-1 text-[10px] font-black uppercase tracking-wider shadow-[2px_2px_0_#17352B]">
                <CategoryName slug={stand.category.slug} fallback={stand.category.name} />
              </div>
            </div>
          </div>

          {/* Right: Stand Info & Actions */}
          <div className="min-w-0 lg:col-span-7 bg-[#FFFDF7] p-5 sm:p-8 lg:p-9 flex flex-col justify-between gap-6">
            <div className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2.5">
                <div className="flex flex-wrap items-center gap-2">
                  <StandStatusBadge status={computed.status} />
                  {!areaActive && (
                    <span className="inline-flex items-center gap-1 rounded-full bg-[#fff0c2] text-[#7a5600] border border-[#17352B]/40 px-2.5 py-1 text-[11px] font-bold">
                      Kawasan Nonaktif
                    </span>
                  )}
                  {!zoneActive && (
                    <span className="inline-flex items-center gap-1 rounded-full bg-[#fff0c2] text-[#7a5600] border border-[#17352B]/40 px-2.5 py-1 text-[11px] font-bold">
                      Zona Nonaktif
                    </span>
                  )}
                  {!categoryActive && (
                    <span className="inline-flex items-center gap-1 rounded-full bg-[#fff0c2] text-[#7a5600] border border-[#17352B]/40 px-2.5 py-1 text-[11px] font-bold">
                      Kategori Nonaktif
                    </span>
                  )}
                  {stand.isSample ? (
                    <span className="inline-flex items-center gap-1 rounded-full bg-[#FBF3DF] text-[#17352B] border border-[#17352B]/40 px-2.5 py-1 text-[11px] font-bold">
                      <T k="sampleBoothBadge" />
                    </span>
                  ) : stand.isVerified ? (
                    <span className="inline-flex items-center gap-1 rounded-full bg-[#dff2e4] text-[#11603f] border border-[#17624A]/40 px-2.5 py-1 text-[11px] font-bold">
                      <BadgeCheck className="w-3.5 h-3.5 shrink-0" />
                      <T k="verifiedBoothBadge" />
                    </span>
                  ) : (
                    <span className="inline-flex items-center gap-1 rounded-full bg-[#fff0c2] text-[#7a5600] border border-[#9a5608]/40 px-2.5 py-1 text-[11px] font-bold">
                      <ShieldAlert className="w-3.5 h-3.5 shrink-0" />
                      <T k="unverifiedBoothBadge" />
                    </span>
                  )}
                </div>
                <span className="text-xs font-semibold text-[#17352B]/70 flex items-center gap-1.5">
                  <Clock className="w-3.5 h-3.5 shrink-0" />
                  <T k="updatedPrefix" /> <RelativeTimeText ago={computed.updatedAgo} />
                </span>
              </div>

              <div className="flex flex-col sm:flex-row sm:items-baseline justify-between gap-1.5">
                <h1 className="font-display text-2xl sm:text-3xl lg:text-4xl font-black uppercase tracking-tight text-[#17352B] leading-tight">
                  {stand.name}
                </h1>
                {minPrice !== null && (
                  <span className="text-lg sm:text-xl font-black text-[#C7432B] shrink-0">
                    <T k="startsShort" /> {formatIDR(minPrice)}
                  </span>
                )}
              </div>

              <p className="text-sm text-[#17352B]/85 leading-relaxed">
                {stand.description}
              </p>

              {stand.statusNote && (
                <div className="rounded-2xl bg-[#FBF3DF] border-[1.5px] border-[#17352B] px-4 py-3 text-xs font-semibold flex items-start gap-2.5">
                  <Sparkles className="w-4 h-4 text-[#C7432B] shrink-0 mt-0.5" />
                  <span className="leading-relaxed">
                    <T k="merchantNote" /> &ldquo;{stand.statusNote}&rdquo;
                  </span>
                </div>
              )}

              {/* Informasi Stand — 1 kartu tabel rounded-2xl bersih tanpa lekukan kapsul berlebihan */}
              <div className="pt-1 space-y-2">
                <h2 className="text-xs font-black uppercase tracking-[0.14em] text-[#17352B]">
                  <T k="standInfoTitle" />
                </h2>

                <div className="rounded-2xl border-[1.5px] border-[#17352B] overflow-hidden divide-y-[1.5px] divide-[#17352B]/15">
                  <div className="grid grid-cols-1 sm:grid-cols-[175px_1fr]">
                    <span className="bg-[#FBF3DF] px-4 py-2 sm:py-3 text-xs font-bold flex items-center gap-2 text-[#17352B]">
                      <MapPin className="w-3.5 h-3.5 text-[#C7432B] shrink-0" /> <T k="areaAndZone" />
                    </span>
                    <span className="bg-[#FFFDF7] px-4 py-2.5 sm:py-3 sm:border-l-[1.5px] border-[#17352B]/15 text-xs font-extrabold sm:text-right leading-snug text-[#17352B]">
                      {stand.location ? `${stand.location.name} · ` : ""}
                      {stand.zone.name}
                    </span>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-[175px_1fr]">
                    <span className="bg-[#FBF3DF] px-4 py-2 sm:py-3 text-xs font-bold flex items-center gap-2 text-[#17352B]">
                      <Calendar className="w-3.5 h-3.5 text-[#D97C06] shrink-0" /> <T k="operatingHours" />
                    </span>
                    <span className="bg-[#FFFDF7] px-4 py-2.5 sm:py-3 sm:border-l-[1.5px] border-[#17352B]/15 text-xs font-extrabold sm:text-right text-[#17352B]">
                      <ScheduleText text={computed.scheduleSummary} />
                    </span>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-[175px_1fr]">
                    <span className="bg-[#FBF3DF] px-4 py-2 sm:py-3 text-xs font-bold flex items-center gap-2 text-[#17352B]">
                      <User className="w-3.5 h-3.5 text-[#17624A] shrink-0" /> <T k="standOwner" />
                    </span>
                    <span className="bg-[#FFFDF7] px-4 py-2.5 sm:py-3 sm:border-l-[1.5px] border-[#17352B]/15 text-xs font-extrabold sm:text-right text-[#17352B]">
                      {stand.ownerName}
                    </span>
                  </div>
                </div>
              </div>
            </div>

            {/* Primary CTA: TEMUKAN DI PETA + SIMPAN */}
            <div className="pt-2 space-y-4">
              <div className="flex flex-col sm:flex-row flex-wrap gap-2.5">
                <Link
                  href={`/map?stand=${stand.code}${
                    stand.location ? `&location=${stand.location.slug}` : ""
                  }`}
                  className="flex-1 inline-flex items-center justify-center gap-2 rounded-full bg-[#17352B] text-[#FBF3DF] border-2 border-[#17352B] px-5 py-3 text-xs font-extrabold uppercase tracking-[0.1em] hover:bg-[#C7432B] hover:border-[#17352B] hover:text-[#FFFDF7] transition-colors shadow-[0_3px_0_#17352B] whitespace-nowrap"
                >
                  <Navigation className="w-4 h-4 shrink-0" />
                  <T k="findOnMap" />
                </Link>
                {stand.isVerified && (
                  <BookmarkButton standCode={stand.code} variant="pill" className="whitespace-nowrap" />
                )}
                <Link
                  href="/map"
                  className="inline-flex items-center justify-center rounded-full bg-[#FBF3DF] text-[#17352B] border-2 border-[#17352B] px-5 py-3 text-xs font-extrabold uppercase tracking-[0.08em] hover:bg-[#F2A81D] transition-colors whitespace-nowrap"
                >
                  <T k="openFullMapUpper" />
                </Link>
              </div>

              {stand.isVerified && (
                <div className="pt-3 border-t border-dashed border-[#E3D3AE]">
                  <QuestCheckInButton
                    standCode={stand.code}
                    standLat={stand.lat}
                    standLng={stand.lng}
                  />
                </div>
              )}
            </div>
          </div>
        </section>

        {/* Product Catalog Section */}
        <section className="rounded-3xl bg-[#FFFAF0] border-2 border-[#E3D3AE] p-5 sm:p-8">
          <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3 mb-6">
            <div>
              <span className="text-[11px] font-extrabold uppercase tracking-[0.16em] text-[#C7432B]">
                <T k="menuStockEyebrow" />
              </span>
              <h2 className="font-display text-2xl sm:text-3xl font-black uppercase tracking-tight text-[#17352B] mt-1">
                <T k="productCatalogTitle" vars={{ n: stand.products.length }} />
              </h2>
            </div>
            <p className="text-xs font-semibold text-[#17352B]/75">
              <T k="productStockHint" />
            </p>
          </div>

          {stand.products.length === 0 ? (
            <div className="rounded-2xl border-2 border-dashed border-[#E3D3AE] bg-[#FFFDF7] p-8 text-center">
              <p className="text-sm font-extrabold text-[#17352B]">
                <T k="emptyProductCatalog" />
              </p>
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5">
              {stand.products.map((product) => (
                <article
                  key={product.id}
                  className="bg-[#FFFDF7] border-2 border-[#17352B] rounded-2xl shadow-[0_4px_0_rgba(23,53,43,0.85)] flex flex-col overflow-hidden"
                >
                  <div className="relative h-44 sm:h-48 border-b-2 border-[#17352B] bg-[#FBF3DF] overflow-hidden">
                    <Image
                      src={safeImageSrc(product.image)}
                      alt={product.name}
                      fill
                      unoptimized={isDataImageUrl(safeImageSrc(product.image))}
                      sizes="(max-width: 640px) 100vw, (max-width: 1024px) 50vw, 33vw"
                      className="object-cover"
                    />
                    <div className="absolute top-3 left-3">
                      <StockStatusBadge
                        status={product.stockStatus}
                        qty={product.stockQty}
                      />
                    </div>
                  </div>

                  <div className="p-4 flex-1 flex flex-col justify-between gap-3">
                    <div>
                      <div className="flex items-start justify-between gap-2">
                        <h3 className="text-[15px] font-extrabold tracking-tight text-[#17352B] leading-snug">
                          {product.name}
                        </h3>
                        <span className="text-[15px] font-black text-[#C7432B] shrink-0">
                          {formatIDR(product.price)}
                        </span>
                      </div>
                      <p className="mt-1.5 text-xs text-[#17352B]/75 leading-relaxed">
                        {product.description}
                      </p>
                    </div>

                    <div className="pt-2.5 border-t border-dashed border-[#E3D3AE] flex items-center justify-between text-[11px] font-semibold text-[#17352B]/70">
                      <span>
                        <T k="stockLabel" />{" "}
                        <strong className="text-[#17352B]">
                          {product.stockStatus === "SOLD_OUT" ? (
                            <T k="stockSoldOut" />
                          ) : (
                            <T k="stockUnit" vars={{ n: product.stockQty }} />
                          )}
                        </strong>
                      </span>
                      <span>
                        <T k="updatedPrefix" />{" "}
                        <RelativeTimeText ago={formatRelativeTime(product.stockUpdatedAt)} />
                      </span>
                    </div>
                  </div>
                </article>
              ))}
            </div>
          )}
        </section>
      </div>
    </Shell>
  );
}
