"use client";

import React, { useMemo, useState } from "react";
import { Search, RotateCcw } from "lucide-react";
import { StandCard, type StandCardData } from "./StandCard";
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
  zones: Array<{ id: string; code: string; name: string }>;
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

  const hasFilter =
    q || category !== "all" || zone !== "ALL" || status !== "ALL" ||
    locationSlug !== "ALL" || maxPrice;

  function resetFilters() {
    setQ(""); setCategory("all"); setZone("ALL"); setStatus("ALL");
    setLocationSlug("ALL"); setMaxPrice(""); setSort("code");
  }

  const selectClass =
    "h-11 px-4 rounded-full border-2 border-line bg-paper-2 text-sm font-bold text-ink focus:outline-none focus:border-leaf w-full";
  const chipClass = (active: boolean) =>
    `rounded-full border-2 px-4 py-1.5 text-sm font-bold cursor-pointer transition-colors ${
      active ? "bg-ink text-white border-ink" : "bg-paper-2 border-line hover:border-ink"
    }`;

  return (
    <div className="space-y-6">
      {/* Panel pencarian & filter */}
      <div className="bg-card border-2 border-ink rounded-3xl p-5 sm:p-6 shadow-[0_4px_0_rgba(23,53,43,0.85)] space-y-4">
        <div className="relative">
          <Search className="w-5 h-5 text-ink-2 absolute left-4 top-1/2 -translate-y-1/2" />
          <input
            type="search"
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder={t("searchPlaceholderCatalog")}
            aria-label={t("searchAria")}
            className="w-full h-12 pl-12 pr-4 rounded-full border-2 border-line bg-paper-2 text-[15px] font-medium focus:outline-none focus:border-leaf"
          />
        </div>

        <div className="flex flex-wrap gap-2" aria-label="Filter kategori">
          <button type="button" onClick={() => setCategory("all")} className={chipClass(category === "all")}>
            {t("all")} ({stands.length})
          </button>
          {categories.map((c) => (
            <button key={c.id} type="button" onClick={() => setCategory(c.slug)} className={chipClass(category === c.slug)}>
              {categoryName(c.slug, c.name)}
            </button>
          ))}
        </div>

        <div className="grid grid-cols-2 lg:grid-cols-5 gap-2.5">
          <select value={locationSlug} onChange={(e) => setLocationSlug(e.target.value)} className={selectClass} aria-label="Filter kawasan">
            <option value="ALL">{t("allAreas")}</option>
            {locations.map((loc) => (
              <option key={loc.id} value={loc.slug}>{loc.name}</option>
            ))}
          </select>
          <select value={zone} onChange={(e) => setZone(e.target.value)} className={selectClass} aria-label="Filter zona">
            <option value="ALL">{t("allZones")}</option>
            {zones.map((z) => (
              <option key={z.id} value={z.code}>{z.name.split("–")[0].trim()}</option>
            ))}
          </select>
          <select value={status} onChange={(e) => setStatus(e.target.value)} className={selectClass} aria-label="Filter status">
            <option value="ALL">{t("allStatuses")}</option>
            <option value="OPEN">{t("statusOpen")}</option>
            <option value="NOT_OPEN_YET">{t("statusNotYet")}</option>
            <option value="CLOSED">{t("statusClosed")}</option>
            <option value="TEMPORARILY_UNAVAILABLE">{t("statusHoliday")}</option>
            <option value="RELOCATED">{t("statusRelocated")}</option>
          </select>
          <select value={maxPrice} onChange={(e) => setMaxPrice(e.target.value)} className={selectClass} aria-label="Filter harga maksimum">
            <option value="">{t("allPrices")}</option>
            <option value="10000">{t("startsUnder", { price: "10.000" })}</option>
            <option value="15000">{t("startsUnder", { price: "15.000" })}</option>
            <option value="25000">{t("startsUnder", { price: "25.000" })}</option>
          </select>
          <select value={sort} onChange={(e) => setSort(e.target.value)} className={selectClass} aria-label="Urutkan hasil">
            <option value="code">{t("sortCode")}</option>
            <option value="cheap">{t("sortCheap")}</option>
            <option value="name">{t("sortName")}</option>
          </select>
        </div>
      </div>

      <div className="flex items-center justify-between gap-3">
        <p className="font-bold text-ink-2" aria-live="polite">
          {t("foundBooths", { n: filtered.length })}{q.trim() ? t("foundFor", { q: q.trim() }) : ""}
        </p>
        {hasFilter && (
          <button type="button" onClick={resetFilters}
            className="inline-flex items-center gap-1.5 text-sm font-extrabold text-brick hover:underline cursor-pointer shrink-0">
            <RotateCcw className="w-4 h-4" /> {t("resetFilter")}
          </button>
        )}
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
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5">
          {filtered.map((stand) => (
            <StandCard key={stand.code} stand={stand} />
          ))}
        </div>
      )}
    </div>
  );
}
