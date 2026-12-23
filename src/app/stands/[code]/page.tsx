import Link from "next/link";
import { notFound } from "next/navigation";
import { ensureSeeded, prisma } from "@/lib/db";
import {
  computeStandStatus,
  formatIDR,
  formatRelativeTime,
} from "@/lib/stand-status";
import { Shell } from "@/components/Shell";
import { StandStatusBadge, StockStatusBadge } from "@/components/StatusBadge";
import { BookmarkButton } from "@/components/BookmarkButton";
import { SunburstRadiate } from "@/components/DoodleAccents";
import { VisitTracker } from "@/components/VisitTracker";
import {
  MapPin,
  Clock,
  User,
  Calendar,
  ArrowLeft,
  Navigation,
  Sparkles,
} from "lucide-react";

export const dynamic = "force-dynamic";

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

  if (!stand) {
    notFound();
  }

  const computed = computeStandStatus(stand);
  const minPrice =
    stand.products.length > 0
      ? Math.min(...stand.products.map((p) => p.price))
      : null;

  return (
    <Shell>
      <VisitTracker standCode={stand.code} />

      {/* Top Back Breadcrumb */}
      <div className="px-5 sm:px-10 py-4 border-b-[1.5px] border-[#171717] bg-[#FFF9F0] flex items-center justify-between gap-4">
        <Link
          href="/discover"
          className="inline-flex items-center gap-2 text-xs font-extrabold uppercase tracking-wider hover:text-[#E72B2B]"
        >
          <ArrowLeft className="w-4 h-4" /> Kembali ke Daftar UMKM
        </Link>
        <span className="rounded-full border-[1.5px] border-[#171717] bg-[#F5EBDD] px-3 py-0.5 text-[11px] font-black uppercase tracking-wider">
          {stand.code}
        </span>
      </div>

      {/* Editorial Hero Detail Section (inspired by mobile product screen in reference) */}
      <section className="grid grid-cols-1 lg:grid-cols-12 border-b-[1.5px] border-[#171717]">
        {/* Left: Stand Photo with Radiating Doodle Lines */}
        <div className="lg:col-span-5 bg-[#F5EBDD] p-8 sm:p-10 flex items-center justify-center relative border-b-[1.5px] lg:border-b-0 lg:border-r-[1.5px] border-[#171717] overflow-hidden">
          <SunburstRadiate className="w-72 h-72 sm:w-80 sm:h-80 text-[#171717]/30 absolute pointer-events-none" />
          <div className="relative z-10 w-60 h-72 sm:w-72 sm:h-80 border-[2px] border-[#171717] bg-[#FFF9F0] p-2.5 editorial-shadow">
            <img
              src={stand.image}
              alt={stand.name}
              className="w-full h-full object-cover border border-[#171717]"
            />
            <div className="absolute -top-3 -right-3 rounded-full bg-[#E72B2B] text-[#FFF9F0] border-[1.5px] border-[#171717] px-3 py-1 text-[10px] font-black uppercase tracking-wider">
              {stand.category.name}
            </div>
          </div>
        </div>

        {/* Right: Stand Info & Pill Rows */}
        <div className="lg:col-span-7 bg-[#FFF9F0] p-6 sm:p-10 flex flex-col justify-between gap-6">
          <div className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <StandStatusBadge status={computed.status} />
              <span className="text-xs font-semibold text-[#171717]/70 flex items-center gap-1.5">
                <Clock className="w-3.5 h-3.5" />
                Diperbarui {computed.updatedAgo}
              </span>
            </div>

            <div className="flex flex-col sm:flex-row sm:items-baseline justify-between gap-2">
              <h1 className="text-2xl sm:text-4xl font-black uppercase tracking-tight text-[#171717]">
                {stand.name}
              </h1>
              {minPrice !== null && (
                <span className="text-lg sm:text-xl font-black text-[#E72B2B] shrink-0">
                  Mulai {formatIDR(minPrice)}
                </span>
              )}
            </div>

            <p className="text-sm text-[#171717]/85 leading-relaxed">
              {stand.description}
            </p>

            {stand.statusNote && (
              <div className="bg-[#F5EBDD] border-[1.5px] border-[#171717] px-4 py-3 text-xs font-semibold flex items-start gap-2">
                <Sparkles className="w-4 h-4 text-[#E72B2B] shrink-0 mt-0.5" />
                <span>Catatan Pedagang: &ldquo;{stand.statusNote}&rdquo;</span>
              </div>
            )}

            {/* Pill-Bordered Stand Info Rows (Reference Nutritional Info Layout) */}
            <div className="pt-2 space-y-2.5">
              <h2 className="text-xs font-black uppercase tracking-[0.14em] text-[#171717]">
                STAND INFORMATION
              </h2>

              <div className="rounded-full border-[1.5px] border-[#171717] bg-[#F5EBDD] flex items-center justify-between overflow-hidden">
                <span className="px-4 py-2 text-xs font-bold flex items-center gap-2">
                  <MapPin className="w-3.5 h-3.5 text-[#E72B2B]" /> Kawasan &amp; Zona
                </span>
                <span className="px-4 py-2 bg-[#FFF9F0] border-l-[1.5px] border-[#171717] text-xs font-extrabold text-right">
                  {stand.location ? `${stand.location.name} · ` : ""}
                  {stand.zone.name}
                </span>
              </div>

              <div className="rounded-full border-[1.5px] border-[#171717] bg-[#F5EBDD] flex items-center justify-between overflow-hidden">
                <span className="px-4 py-2 text-xs font-bold flex items-center gap-2">
                  <Calendar className="w-3.5 h-3.5 text-[#E99A45]" /> Jam Operasional
                </span>
                <span className="px-4 py-2 bg-[#FFF9F0] border-l-[1.5px] border-[#171717] text-xs font-extrabold text-right">
                  {stand.openDays} · {stand.openTime}–{stand.closeTime} WIB
                </span>
              </div>

              <div className="rounded-full border-[1.5px] border-[#171717] bg-[#F5EBDD] flex items-center justify-between overflow-hidden">
                <span className="px-4 py-2 text-xs font-bold flex items-center gap-2">
                  <User className="w-3.5 h-3.5" /> Pemilik Stand
                </span>
                <span className="px-4 py-2 bg-[#FFF9F0] border-l-[1.5px] border-[#171717] text-xs font-extrabold text-right">
                  {stand.ownerName}
                </span>
              </div>
            </div>
          </div>

          {/* Primary CTA: FIND THIS STAND + BOOKMARK */}
          <div className="pt-2 flex flex-col sm:flex-row gap-3">
            <Link
              href={`/map?stand=${stand.code}${
                stand.location ? `&location=${stand.location.slug}` : ""
              }`}
              className="flex-1 inline-flex items-center justify-center gap-2 rounded-full bg-[#171717] text-[#F5EBDD] border-[1.5px] border-[#171717] px-7 py-3.5 text-xs font-extrabold uppercase tracking-[0.12em] hover:bg-[#E72B2B] hover:text-[#FFF9F0] transition-colors editorial-shadow-sm"
            >
              <Navigation className="w-4 h-4" />
              FIND THIS STAND
            </Link>
            <BookmarkButton standCode={stand.code} variant="pill" />
            <Link
              href="/map"
              className="inline-flex items-center justify-center rounded-full bg-[#F5EBDD] text-[#171717] border-[1.5px] border-[#171717] px-6 py-3.5 text-xs font-extrabold uppercase tracking-[0.1em] hover:bg-[#E99A45] transition-colors"
            >
              OPEN FULL MAP
            </Link>
          </div>
        </div>
      </section>

      {/* Product Catalog Section */}
      <section className="bg-[#F5EBDD] px-5 sm:px-10 py-12">
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 mb-8">
          <div>
            <span className="text-[11px] font-extrabold uppercase tracking-[0.16em] text-[#E72B2B]">
              MENU &amp; LIVE STOCK
            </span>
            <h2 className="text-2xl sm:text-4xl font-black uppercase tracking-tight text-[#171717] mt-1">
              PRODUCT CATALOG ({stand.products.length})
            </h2>
          </div>
          <p className="text-xs font-semibold text-[#171717]/75">
            Stok diperbarui langsung oleh pedagang agar tidak kehabisan saat datang.
          </p>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5">
          {stand.products.map((product) => (
            <div
              key={product.id}
              className="bg-[#FFF9F0] border-[1.5px] border-[#171717] flex flex-col overflow-hidden"
            >
              <div className="relative h-48 border-b-[1.5px] border-[#171717] bg-[#F5EBDD]">
                <img
                  src={product.image}
                  alt={product.name}
                  className="w-full h-full object-cover"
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
                    <h3 className="text-base font-extrabold uppercase tracking-tight text-[#171717] leading-snug">
                      {product.name}
                    </h3>
                    <span className="text-base font-black text-[#E72B2B] shrink-0">
                      {formatIDR(product.price)}
                    </span>
                  </div>
                  <p className="mt-1.5 text-xs text-[#171717]/75 leading-relaxed">
                    {product.description}
                  </p>
                </div>

                <div className="pt-2 border-t border-[#171717]/15 flex items-center justify-between text-[11px] font-semibold text-[#171717]/65">
                  <span>
                    Stok:{" "}
                    <strong className="text-[#171717]">
                      {product.stockStatus === "SOLD_OUT"
                        ? "Habis"
                        : `${product.stockQty} unit`}
                    </strong>
                  </span>
                  <span>Update {formatRelativeTime(product.stockUpdatedAt)}</span>
                </div>
              </div>
            </div>
          ))}
        </div>
      </section>
    </Shell>
  );
}
