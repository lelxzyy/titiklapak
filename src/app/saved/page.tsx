import Link from "next/link";
import type { Metadata } from "next";
import { getSessionUser } from "@/lib/auth";

export const metadata: Metadata = {
  title: "Booth Tersimpan",
  description:
    "Daftar bookmark booth UMKM Sunmor Jogja favoritmu untuk cek status buka dan rute jalan kaki dengan cepat.",
  robots: { index: false, follow: false },
};
import { ensureSeeded, prisma } from "@/lib/db";
import { computeStandStatus } from "@/lib/stand-status";
import { Shell } from "@/components/Shell";
import { StandCard } from "@/components/StandCard";
import { T } from "@/lib/i18n";
import { Bookmark, Compass, LogIn } from "lucide-react";

export const dynamic = "force-dynamic";

export default async function SavedStandsPage() {
  const user = await getSessionUser();

  let savedStands: Array<{
    code: string;
    name: string;
    image: string;
    category: { name: string; slug: string };
    zone: { code: string; name: string };
    location?: { slug: string; name: string } | null;
    minPrice: number | null;
    availableCount: number;
    computedStatus: ReturnType<typeof computeStandStatus>;
  }> = [];

  if (user) {
    await ensureSeeded();
    const bookmarks = await prisma.bookmark.findMany({
      where: { userId: user.id, stand: { isVerified: true } },
      include: {
        stand: {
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
        },
      },
      orderBy: { createdAt: "desc" },
    });

    savedStands = bookmarks.map((b) => ({
      ...b.stand,
      computedStatus: computeStandStatus(b.stand),
      minPrice:
        b.stand.products.length > 0
          ? Math.min(...b.stand.products.map((p) => p.price))
          : null,
      availableCount: b.stand.products.filter(
        (p) => p.stockStatus !== "SOLD_OUT"
      ).length,
    }));
  }

  return (
    <Shell>
      <section className="py-10 sm:py-12 space-y-8">
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 border-b-[1.5px] border-[#17352B] pb-6">
          <div>
            <span className="inline-flex items-center gap-1.5 text-[11px] font-extrabold uppercase tracking-[0.16em] text-[#C7432B]">
              <Bookmark className="w-3.5 h-3.5 fill-current" /> <T k="savedEyebrow" />
            </span>
            <h1 className="font-display text-3xl sm:text-5xl font-black uppercase tracking-tight text-[#17352B] mt-1">
              <T k="savedTitle" />
            </h1>
            <p className="text-sm text-[#17352B]/80 mt-1">
              <T k="savedDesc" />
            </p>
          </div>
          <Link
            href="/discover"
            className="inline-flex items-center gap-2 rounded-full border-2 border-[#17352B] bg-[#FFFDF7] px-5 py-2.5 text-xs font-extrabold uppercase tracking-wider hover:bg-[#17352B] hover:text-[#FBF3DF] transition-colors self-start"
          >
            <Compass className="w-4 h-4" /> <T k="exploreUmkm" />
          </Link>
        </div>

        {!user ? (
          <div className="bg-[#FFFDF7] border-2 border-[#17352B] rounded-3xl shadow-[0_4px_0_rgba(23,53,43,0.85)] p-8 sm:p-12 text-center space-y-4 max-w-xl mx-auto">
            <div className="w-12 h-12 rounded-full border-2 border-[#17352B] bg-[#C7432B] text-[#FFFDF7] flex items-center justify-center mx-auto">
              <Bookmark className="w-5 h-5" />
            </div>
            <h2 className="text-xl font-black uppercase">
              <T k="savedLoginTitle" />
            </h2>
            <p className="text-xs text-[#17352B]/75 leading-relaxed">
              <T k="savedLoginDesc" />
            </p>
            <div className="flex flex-wrap justify-center gap-3 pt-2">
              <Link
                href="/login?next=/saved"
                className="inline-flex items-center gap-2 rounded-full bg-[#17352B] text-[#FBF3DF] border-2 border-[#17352B] px-7 py-3 text-xs font-extrabold uppercase tracking-wider hover:bg-[#C7432B] whitespace-nowrap"
              >
                <LogIn className="w-4 h-4 shrink-0" /> <T k="loginNow" />
              </Link>
              <Link
                href="/register?next=/saved"
                className="inline-flex items-center gap-2 rounded-full bg-[#FBF3DF] text-[#17352B] border-2 border-[#17352B] px-6 py-3 text-xs font-extrabold uppercase tracking-wider hover:bg-[#F2A81D] whitespace-nowrap"
              >
                <T k="registerFree" />
              </Link>
            </div>
          </div>
        ) : savedStands.length === 0 ? (
          <div className="bg-[#FFFDF7] border-2 border-[#17352B] rounded-3xl p-10 text-center space-y-4">
            <p className="text-lg font-black uppercase">
              <T k="savedEmptyTitle" />
            </p>
            <p className="text-xs text-[#17352B]/75 max-w-md mx-auto">
              <T k="savedEmptyDesc1" />
              <strong><T k="savedEmptySaveWord" /></strong>
              <T k="savedEmptyDesc2" />
            </p>
            <Link
              href="/discover"
              className="inline-flex items-center gap-2 rounded-full bg-[#17352B] text-[#FBF3DF] border-2 border-[#17352B] px-6 py-3 text-xs font-extrabold uppercase tracking-wider hover:bg-[#C7432B]"
            >
              <T k="findUmkmNow" />
            </Link>
          </div>
        ) : (
          <div className="grid grid-cols-2 sm:grid-cols-3 xl:grid-cols-4 gap-3 sm:gap-4">
            {savedStands.map((stand) => (
              <StandCard key={stand.code} stand={stand} showExploreSticker />
            ))}
          </div>
        )}
      </section>
    </Shell>
  );
}
