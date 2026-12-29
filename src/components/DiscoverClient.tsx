"use client";

import React, { useMemo, useState } from "react";
import { Search, RotateCcw, SlidersHorizontal, ChevronDown, LayoutGrid, GalleryHorizontalEnd } from "lucide-react";
import { StandCard, type StandCardData } from "./StandCard";
import { HorizontalCarousel } from "./HorizontalCarousel";
import { getLocationMeta } from "@/lib/locations-meta";
import { useLanguage } from "@/lib/i18n";

interface DiscoverStand extends StandCardData {
  description: string;
  ownerName: string;
  products: Array<{ name: string }>;
}

/* Bahasa sehari-hari pengunjung -> kata kunci yang ada di data */
const SYNONYMS: Record<string, string[]> = {
  makanan: ["food", "bakso", "dimsum", "sate", "ayam", "nasi"],
  jajan: ["food", "snacks", "drinks"],
  kuliner: ["food", "snacks", "drinks"],
  minuman: ["drinks", "es", "kopi", "teh", "matcha", "wedang"],
  es: ["drinks", "es"],
  kopi: ["kopi", "drinks"],
  teh: ["teh", "drinks"],
  pakaian: ["fashion", "thrift", "batik", "hijab", "kemeja"],
  baju: ["fashion", "thrift", "batik"],
  thrift: ["thrift", "fashion"],
  camilan: ["snacks", "kue", "pisang", "roti", "croffle"],
  jajanan: ["snacks", "food"],
  kerajinan: ["handmade", "manik", "totebag", "beads"],
  aksesoris: ["accessories", "hijab", "gelang", "scrunchie"],
  oleh: ["handmade", "batik"],
  food: ["food", "bakso", "dimsum", "sate", "ayam", "nasi"],
  drinks: ["drinks", "es", "kopi", "teh", "matcha"],
  drink: ["drinks", "es", "kopi", "teh"],
  coffee: ["kopi", "drinks"],
  tea: ["teh", "drinks"],
  clothes: ["fashion", "thrift", "batik", "hijab", "kemeja"],
  clothing: ["fashion", "thrift", "batik"],
  snacks: ["snacks", "kue", "pisang", "roti", "croffle"],
  snack: ["snacks", "kue", "roti"],
  handmade: ["handmade", "manik", "totebag", "beads"],
  accessories: ["accessories", "hijab", "gelang", "scrunchie"],
};

/* Kelipatan 12 (KPK dari 2 kolom HP, 3 kolom tablet, dan 4 kolom desktop) agar baris grid selalu terisi penuh */
const GRID_BATCH = 12;

export function DiscoverClient({
  stands,
  categories,
  zones,
  locations = [],
  initialQuery = "",
  initialCategory = "all",
  initialStatus = "ALL",
  initialLocation = "ALL",
}: {
  stands: DiscoverStand[];
  categories: Array<{ id: string; name: string; slug: string }>;
  zones: Array<{ id: string; code: string; name: string; locationId?: string | null }>;
  locations?: Array<{ id: string; slug: string; name: string }>;
  initialQuery?: string;
  initialCategory?: string;
  initialStatus?: string;
  initialLocation?: string;
}) {
  const { t, lang, categoryName } = useLanguage();
  const [q, setQ] = useState(initialQuery);
  const [category, setCategory] = useState(initialCategory);
  const [zone, setZone] = useState("ALL");
  const [status, setStatus] = useState(initialStatus);
  const [locationSlug, setLocationSlug] = useState(initialLocation);
  const [maxPrice, setMaxPrice] = useState("");
  const [sort, setSort] = useState("code");
  const [viewMode, setViewMode] = useState<"carousel" | "grid">("carousel");
  const [visibleGridCount, setVisibleGridCount] = useState(GRID_BATCH);
  const [filterOpen, setFilterOpen] = useState(
    initialCategory !== "all" || initialStatus !== "ALL" || initialLocation !== "ALL"
  );

  const filterKey = `${q}|${category}|${zone}|${status}|${locationSlug}|${maxPrice}|${sort}`;
  const [prevFilterKey, setPrevFilterKey] = useState(filterKey);
  if (prevFilterKey !== filterKey) {
    setPrevFilterKey(filterKey);
    if (visibleGridCount !== GRID_BATCH) {
      setVisibleGridCount(GRID_BATCH);
    }
  }

  const visibleZones = useMemo(() => {
    if (locationSlug === "ALL") return zones;
    const loc = locations.find((l) => l.slug === locationSlug);
    if (!loc) return zones;
    return zones.filter((z) => z.locationId === loc.id);
  }, [zones, locations, locationSlug]);

  const filtered = useMemo(() => {
    const words = q.trim().toLowerCase().split(/\s+/).filter(Boolean);
    const list = stands.filter((s) => {
      if (category !== "all" && s.category.slug !== category) return false;
      if (zone !== "ALL" && s.zone.code !== zone) return false;
      if (status !== "ALL" && s.computedStatus.status !== status) return false;
      if (locationSlug !== "ALL" && s.location && s.location.slug !== locationSlug) return false;
      if (maxPrice && (s.minPrice == null || s.minPrice > Number(maxPrice))) return false;
      if (words.length) {
        const hay = [
          s.code, s.name, s.ownerName, s.description,
          s.category.name, s.category.slug, "makanan minuman camilan pakaian aksesoris kerajinan food drinks snacks fashion accessories handmade",
          s.zone.code, s.zone.name, s.location?.name ?? "",
          ...s.products.map((p) => p.name),
        ].join(" ").toLowerCase();
        const ok = words.every(
          (w) => hay.includes(w) || (SYNONYMS[w] ?? []).some((syn) => hay.includes(syn))
        );
        if (!ok) return false;
      }
      return true;
    });
    if (sort === "cheap") list.sort((a, b) => (a.minPrice ?? 9e9) - (b.minPrice ?? 9e9));
    else if (sort === "name") list.sort((a, b) => a.name.localeCompare(b.name));
    else list.sort((a, b) => a.code.localeCompare(b.code));
    return list;
  }, [stands, q, category, zone, status, locationSlug, maxPrice, sort]);

  const activeFilterCount =
    (category !== "all" ? 1 : 0) +
    (zone !== "ALL" ? 1 : 0) +
    (status !== "ALL" ? 1 : 0) +
    (locationSlug !== "ALL" ? 1 : 0) +
    (maxPrice ? 1 : 0) +
    (sort !== "code" ? 1 : 0);

  const hasFilter = Boolean(q || activeFilterCount > 0);

  function resetFilters() {
    setQ(""); setCategory("all"); setZone("ALL"); setStatus("ALL");
    setLocationSlug("ALL"); setMaxPrice(""); setSort("code");
    setVisibleGridCount(GRID_BATCH);
  }

  // Kelompokkan per kategori untuk tampilan rak carousel ala Shopee saat menampilkan semua kategori
  const groupedByCategory = useMemo(() => {
    const groups: Array<{
      slug: string;
      name: string;
      items: DiscoverStand[];
    }> = [];
    for (const cat of categories) {
      const items = filtered.filter((s) => s.category.slug === cat.slug);
      if (items.length > 0) {
        groups.push({
          slug: cat.slug,
          name: categoryName(cat.slug, cat.name),
          items,
        });
      }
    }
    return groups;
  }, [categories, filtered, categoryName]);

  const selectClass =
    "h-11 pl-4 rounded-full border-2 border-line bg-paper-2 text-sm font-bold text-ink focus:outline-none focus:border-leaf w-full min-w-0 cursor-pointer";
  const chipClass = (active: boolean) =>
    `rounded-full border-2 px-4 py-1.5 text-sm font-bold cursor-pointer transition-colors ${
      active ? "bg-ink text-white border-ink" : "bg-paper-2 border-line hover:border-ink"
    }`;

  return (
    <div className="space-y-6">
      {/* Panel pencarian & tombol filter */}
      <div className="bg-card border-2 border-ink rounded-3xl p-3.5 sm:p-5 shadow-[0_4px_0_rgba(23,53,43,0.85)] space-y-3.5">
        <div className="flex items-center gap-2">
          <div className="relative flex-1 min-w-0">
            <Search className="w-4 h-4 sm:w-5 sm:h-5 text-ink-2 absolute left-3.5 sm:left-4 top-1/2 -translate-y-1/2" />
            <input
              type="search"
              value={q}
              onChange={(e) => setQ(e.target.value)}
              placeholder={t("searchPlaceholderCatalog")}
              aria-label={t("searchAria")}
              className="w-full h-11 sm:h-12 pl-10 sm:pl-12 pr-3 sm:pr-4 rounded-full border-2 border-line bg-paper-2 text-sm sm:text-[15px] font-medium focus:outline-none focus:border-leaf"
            />
          </div>

          <button
            type="button"
            onClick={() => setFilterOpen((v) => !v)}
            aria-expanded={filterOpen}
            className={`inline-flex items-center gap-1.5 h-11 sm:h-12 px-3.5 sm:px-4 rounded-full border-2 border-ink text-xs sm:text-sm font-extrabold shrink-0 cursor-pointer transition-colors ${
              filterOpen || activeFilterCount > 0
                ? "bg-ink text-white"
                : "bg-sun text-ink hover:bg-sun/85"
            }`}
          >
            <SlidersHorizontal className="w-4 h-4" />
            <span>Filter</span>
            {activeFilterCount > 0 && (
              <span className="grid place-items-center min-w-[18px] h-[18px] px-1 rounded-full bg-sun text-ink text-[10px] font-black leading-none">
                {activeFilterCount}
              </span>
            )}
            <ChevronDown className={`w-3.5 h-3.5 transition-transform duration-200 ${filterOpen ? "rotate-180" : ""}`} />
          </button>
        </div>

        {filterOpen && (
          <div className="pt-2 border-t border-dashed border-line space-y-3">
            <div className="flex flex-wrap gap-1.5 sm:gap-2" aria-label="Filter kategori">
              <button type="button" onClick={() => setCategory("all")} className={chipClass(category === "all")}>
                {t("all")} ({stands.length})
              </button>
              {categories.map((c) => (
                <button key={c.id} type="button" onClick={() => setCategory(c.slug)} className={chipClass(category === c.slug)}>
                  {categoryName(c.slug, c.name)}
                </button>
              ))}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-2">
              <select
                id="discover-location-filter"
                name="location"
                value={locationSlug}
                onChange={(e) => {
                  setLocationSlug(e.target.value);
                  setZone("ALL");
                }}
                className={selectClass}
                aria-label="Filter kawasan"
              >
                <option value="ALL">{t("allAreas")}</option>
                {locations.map((loc) => (
                  <option key={loc.id} value={loc.slug}>{getLocationMeta(loc.slug).shortName}</option>
                ))}
              </select>
              <select id="discover-zone-filter" name="zone" value={zone} onChange={(e) => setZone(e.target.value)} className={selectClass} aria-label="Filter zona">
                <option value="ALL">{t("allZones")}</option>
                {visibleZones.map((z) => (
                  <option key={z.id} value={z.code}>{z.name.split("–")[0].trim()}</option>
                ))}
              </select>
              <select id="discover-status-filter" name="status" value={status} onChange={(e) => setStatus(e.target.value)} className={selectClass} aria-label="Filter status">
                <option value="ALL">{t("allStatuses")}</option>
                <option value="OPEN">{t("statusOpen")}</option>
                <option value="NOT_OPEN_YET">{t("statusNotYet")}</option>
                <option value="CLOSED">{t("statusClosed")}</option>
                <option value="TEMPORARILY_UNAVAILABLE">{t("statusHoliday")}</option>
                <option value="RELOCATED">{t("statusRelocated")}</option>
              </select>
              <select id="discover-price-filter" name="maxPrice" value={maxPrice} onChange={(e) => setMaxPrice(e.target.value)} className={selectClass} aria-label="Filter harga maksimum">
                <option value="">{t("allPrices")}</option>
                <option value="10000">{t("startsUnder", { price: "10.000" })}</option>
                <option value="15000">{t("startsUnder", { price: "15.000" })}</option>
                <option value="25000">{t("startsUnder", { price: "25.000" })}</option>
              </select>
              <select id="discover-sort-filter" name="sort" value={sort} onChange={(e) => setSort(e.target.value)} className={`${selectClass} sm:col-span-2 lg:col-span-1`} aria-label="Urutkan hasil">
                <option value="code">{t("sortCode")}</option>
                <option value="cheap">{t("sortCheap")}</option>
                <option value="name">{t("sortName")}</option>
              </select>
            </div>
          </div>
        )}
      </div>

      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <p className="font-bold text-ink-2" aria-live="polite">
            {t("foundBooths", { n: filtered.length })}{q.trim() ? t("foundFor", { q: q.trim() }) : ""}
          </p>
          {hasFilter && (
            <button type="button" onClick={resetFilters}
              className="inline-flex items-center gap-1 text-xs sm:text-sm font-extrabold text-brick hover:underline cursor-pointer shrink-0 whitespace-nowrap">
              <RotateCcw className="w-3.5 h-3.5 shrink-0" /> {t("resetFilter")}
            </button>
          )}
        </div>

        {/* Toggle Carousel (Shopee-style) vs Grid */}
        <div
          className="inline-flex items-center rounded-full border-2 border-ink bg-paper-2 p-0.5 shrink-0"
          role="group"
          aria-label="Mode tampilan katalog"
        >
          <button
            type="button"
            onClick={() => setViewMode("carousel")}
            aria-pressed={viewMode === "carousel"}
            className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-extrabold cursor-pointer transition-colors ${
              viewMode === "carousel"
                ? "bg-ink text-white"
                : "text-ink-2 hover:text-ink"
            }`}
          >
            <GalleryHorizontalEnd className="w-3.5 h-3.5" />
            <span>Carousel</span>
          </button>
          <button
            type="button"
            onClick={() => setViewMode("grid")}
            aria-pressed={viewMode === "grid"}
            className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-extrabold cursor-pointer transition-colors ${
              viewMode === "grid"
                ? "bg-ink text-white"
                : "text-ink-2 hover:text-ink"
            }`}
          >
            <LayoutGrid className="w-3.5 h-3.5" />
            <span>Grid</span>
          </button>
        </div>
      </div>

      {filtered.length === 0 ? (
        <div className="bg-paper-2 border-2 border-dashed border-line rounded-3xl p-10 text-center space-y-3">
          <p className="font-display font-black text-2xl">{t("notFoundTitle")}</p>
          <p className="text-ink-2">
            {t("notFoundDesc")}
          </p>
          <div className="flex flex-wrap justify-center gap-2 pt-1">
            {(lang === "en" ? ["food", "drinks", "clothes", "snacks"] : ["makanan", "minuman", "pakaian", "camilan"]).map((w) => (
              <button key={w} type="button" className={chipClass(false)}
                onClick={() => { resetFilters(); setQ(w); }}>
                {w}
              </button>
            ))}
            <button type="button" onClick={resetFilters}
              className="rounded-full bg-ink text-white border-2 border-ink px-5 py-1.5 text-sm font-bold cursor-pointer">
              {t("showAllBooths")}
            </button>
          </div>
        </div>
      ) : viewMode === "carousel" ? (
        category === "all" && !q.trim() && groupedByCategory.length > 1 ? (
          /* Rak geser horizontal per kategori ala Shopee — ringkas, tidak panjang ke bawah */
          <div className="space-y-8">
            {groupedByCategory.map((group) => (
              <div key={group.slug} className="space-y-3">
                <div className="flex items-center justify-between gap-2 px-0.5">
                  <div className="flex items-center gap-2 min-w-0">
                    <h2 className="font-display font-black text-xl sm:text-2xl tracking-tight text-ink truncate">
                      {group.name}
                    </h2>
                    <span className="rounded-full bg-paper-2 border border-line px-2.5 py-0.5 text-xs font-extrabold text-ink-2 shrink-0 whitespace-nowrap">
                      {group.items.length} {t("boothUnit")}
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      setCategory(group.slug);
                      setViewMode("grid");
                      setVisibleGridCount(GRID_BATCH);
                    }}
                    className="text-xs sm:text-sm font-extrabold text-brick hover:underline cursor-pointer shrink-0 whitespace-nowrap"
                  >
                    {lang === "en" ? "See all →" : "Lihat semua →"}
                  </button>
                </div>

                <HorizontalCarousel ariaLabel={`Booth kategori ${group.name}`}>
                  {group.items.map((stand) => (
                    <div
                      key={stand.code}
                      className="w-[45.5%] sm:w-[calc((100%-2rem)/3)] xl:w-[calc((100%-3rem)/4)] shrink-0 snap-start flex"
                    >
                      <StandCard stand={stand} />
                    </div>
                  ))}
                </HorizontalCarousel>
              </div>
            ))}
          </div>
        ) : (
          /* 1 rak carousel geser kiri-kanan untuk hasil filter/pencarian */
          <HorizontalCarousel ariaLabel="Hasil pencarian booth">
            {filtered.map((stand) => (
              <div
                key={stand.code}
                className="w-[45.5%] sm:w-[calc((100%-2rem)/3)] xl:w-[calc((100%-3rem)/4)] shrink-0 snap-start flex"
              >
                <StandCard stand={stand} />
              </div>
            ))}
          </HorizontalCarousel>
        )
      ) : (
        <div className="space-y-6">
          <div className="grid grid-cols-2 sm:grid-cols-3 xl:grid-cols-4 gap-3 sm:gap-4">
            {filtered.slice(0, visibleGridCount).map((stand) => (
              <StandCard key={stand.code} stand={stand} />
            ))}
          </div>
          {filtered.length > visibleGridCount && (
            <div className="flex justify-center pt-1">
              <button
                type="button"
                onClick={() => setVisibleGridCount((n) => n + GRID_BATCH)}
                className="rounded-full bg-sun text-ink border-2 border-ink px-6 py-2.5 text-sm font-extrabold shadow-[0_3px_0_#17352b] hover:-translate-y-px transition-transform cursor-pointer"
              >
                {lang === "en"
                  ? `Load more (${filtered.length - visibleGridCount} remaining)`
                  : `Tampilkan lebih banyak (${filtered.length - visibleGridCount} lagi)`}
              </button>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
