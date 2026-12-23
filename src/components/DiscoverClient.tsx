"use client";

import React, { useMemo, useState } from "react";
import { Search, RotateCcw } from "lucide-react";
import { StandCard, type StandCardData } from "./StandCard";

interface DiscoverStand extends StandCardData {
  description: string;
  ownerName: string;
  products: Array<{ name: string }>;
}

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
  const [q, setQ] = useState(initialQuery);
  const [category, setCategory] = useState(initialCategory);
  const [zone, setZone] = useState("ALL");
  const [status, setStatus] = useState(initialStatus);
  const [locationSlug, setLocationSlug] = useState(initialLocation);

  const filtered = useMemo(() => {
    const query = q.trim().toLowerCase();
    return stands.filter((s) => {
      if (category !== "all" && s.category.slug !== category) return false;
      if (zone !== "ALL" && s.zone.code !== zone) return false;
      if (status !== "ALL" && s.computedStatus.status !== status) return false;
      if (
        locationSlug !== "ALL" &&
        s.location &&
        s.location.slug !== locationSlug
      ) {
        return false;
      }
      if (query) {
        const hay = [
          s.code,
          s.name,
          s.ownerName,
          s.description,
          s.category.name,
          s.zone.name,
          s.location?.name ?? "",
          ...s.products.map((p) => p.name),
        ]
          .join(" ")
          .toLowerCase();
        if (!hay.includes(query)) return false;
      }
      return true;
    });
  }, [stands, q, category, zone, status, locationSlug]);

  const resetFilters = () => {
    setQ("");
    setCategory("all");
    setZone("ALL");
    setStatus("ALL");
    setLocationSlug("ALL");
  };

  return (
    <div className="space-y-8">
      {/* Search & Filter Panel */}
      <div className="bg-[#FFF9F0] border-[1.5px] border-[#171717] p-5 sm:p-6 editorial-shadow-sm space-y-5">
        <div className="grid grid-cols-1 md:grid-cols-12 gap-3">
          <div className="md:col-span-4 relative">
            <Search className="w-4 h-4 text-[#171717]/60 absolute left-4 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={q}
              onChange={(e) => setQ(e.target.value)}
              placeholder="Cari makanan, nama stand, atau kode..."
              className="w-full h-11 pl-10 pr-4 rounded-full border-[1.5px] border-[#171717] bg-[#F5EBDD] text-sm font-medium focus:outline-none focus:ring-2 focus:ring-[#E72B2B]"
            />
          </div>
          <div className="md:col-span-3">
            <select
              value={locationSlug}
              onChange={(e) => setLocationSlug(e.target.value)}
              className="w-full h-11 px-4 rounded-full border-[1.5px] border-[#171717] bg-[#F5EBDD] text-xs font-bold uppercase"
            >
              <option value="ALL">Semua Lokasi Pasar</option>
              {locations.map((loc) => (
                <option key={loc.id} value={loc.slug}>
                  {loc.name}
                </option>
              ))}
            </select>
          </div>
          <div className="md:col-span-3">
            <select
              value={zone}
              onChange={(e) => setZone(e.target.value)}
              className="w-full h-11 px-4 rounded-full border-[1.5px] border-[#171717] bg-[#F5EBDD] text-xs font-bold uppercase"
            >
              <option value="ALL">Semua Zona</option>
              {zones.map((z) => (
                <option key={z.id} value={z.code}>
                  {z.code} – {z.name.split("–")[1]?.trim() || z.name}
                </option>
              ))}
            </select>
          </div>
          <div className="md:col-span-2">
            <select
              value={status}
              onChange={(e) => setStatus(e.target.value)}
              className="w-full h-11 px-4 rounded-full border-[1.5px] border-[#171717] bg-[#F5EBDD] text-xs font-bold uppercase"
            >
              <option value="ALL">Semua Status</option>
              <option value="OPEN">Open Now</option>
              <option value="NOT_OPEN_YET">Not Open Yet</option>
              <option value="TEMPORARILY_UNAVAILABLE">Temp. Unavailable</option>
              <option value="RELOCATED">Relocated</option>
              <option value="CLOSED">Closed</option>
            </select>
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => setCategory("all")}
              className={`rounded-full border-[1.5px] border-[#171717] px-4 py-1.5 text-xs font-bold uppercase tracking-wider cursor-pointer transition-colors ${
                category === "all"
                  ? "bg-[#171717] text-[#F5EBDD]"
                  : "bg-[#F5EBDD] hover:bg-[#E99A45]"
              }`}
            >
              All ({stands.length})
            </button>
            {categories.map((c) => (
              <button
                key={c.id}
                type="button"
                onClick={() => setCategory(c.slug)}
                className={`rounded-full border-[1.5px] border-[#171717] px-4 py-1.5 text-xs font-bold uppercase tracking-wider cursor-pointer transition-colors ${
                  category === c.slug
                    ? "bg-[#E72B2B] text-[#FFF9F0]"
                    : "bg-[#F5EBDD] hover:bg-[#E99A45]"
                }`}
              >
                {c.name}
              </button>
            ))}
          </div>

          {(q ||
            category !== "all" ||
            zone !== "ALL" ||
            status !== "ALL" ||
            locationSlug !== "ALL") && (
            <button
              type="button"
              onClick={resetFilters}
              className="inline-flex items-center gap-1.5 text-xs font-extrabold uppercase text-[#E72B2B] hover:underline cursor-pointer"
            >
              <RotateCcw className="w-3.5 h-3.5" /> Reset Filter
            </button>
          )}
        </div>
      </div>

      {/* Results Header */}
      <div className="flex items-center justify-between">
        <p className="text-xs font-extrabold uppercase tracking-[0.12em] text-[#171717]/75">
          Menampilkan {filtered.length} UMKM Sunmor UGM
        </p>
      </div>

      {/* Grid */}
      {filtered.length === 0 ? (
        <div className="bg-[#FFF9F0] border-[1.5px] border-[#171717] p-12 text-center space-y-3">
          <p className="text-lg font-black uppercase">
            Stand tidak ditemukan
          </p>
          <p className="text-sm text-[#171717]/70">
            Coba ubah kata kunci pencarian atau reset filter kategori dan zona.
          </p>
          <button
            type="button"
            onClick={resetFilters}
            className="rounded-full border-[1.5px] border-[#171717] bg-[#171717] text-[#F5EBDD] px-6 py-2.5 text-xs font-bold uppercase tracking-wider cursor-pointer"
          >
            Tampilkan Semua Stand
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
          {filtered.map((stand) => (
            <StandCard key={stand.code} stand={stand} showExploreSticker />
          ))}
        </div>
      )}
    </div>
  );
}
