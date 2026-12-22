import React from "react";
import Link from "next/link";
import { MapPin } from "lucide-react";
import { StandStatusBadge } from "./StatusBadge";
import { BookmarkButton } from "./BookmarkButton";
import { formatIDR } from "@/lib/stand-status";

export interface StandCardData {
  code: string;
  name: string;
  image: string;
  category: { name: string; slug: string };
  zone: { code: string; name: string };
  location?: { slug: string; name: string } | null;
  minPrice?: number | null;
  availableCount?: number;
  computedStatus: {
    status: string;
    label: string;
    isOpenNow: boolean;
    updatedAgo: string;
  };
  distanceMeters?: number | null;
}

export function StandCard({
  stand,
  showExploreSticker = false,
}: {
  stand: StandCardData;
  showExploreSticker?: boolean;
}) {
  return (
    <Link
      href={`/stands/${stand.code}`}
      className="group relative flex flex-col bg-[#FFF9F0] border-[1.5px] border-[#171717] transition-all duration-200 hover:-translate-y-0.5 hover:shadow-[4px_4px_0px_#171717]"
    >
      {/* Image Container */}
      <div className="relative h-52 sm:h-56 w-full bg-[#F5EBDD] overflow-hidden">
        <img
          src={stand.image}
          alt={stand.name}
          className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-105"
        />

        {/* Top Badges */}
        <div className="absolute top-3 left-3 right-3 flex items-center justify-between gap-2">
          <StandStatusBadge status={stand.computedStatus.status} compact />
          <div className="flex items-center gap-1.5">
            <span className="rounded-full border-[1.5px] border-[#171717] bg-[#F5EBDD] px-2.5 py-0.5 text-[10px] font-extrabold uppercase tracking-wider text-[#171717]">
              {stand.code}
            </span>
            <BookmarkButton standCode={stand.code} variant="icon" />
          </div>
        </div>

        {typeof stand.distanceMeters === "number" && (
          <div className="absolute bottom-3 left-3 inline-flex items-center gap-1 rounded-full border-[1.5px] border-[#171717] bg-[#171717] text-[#F5EBDD] px-2.5 py-0.5 text-[10px] font-bold">
            <MapPin className="w-3 h-3 text-[#E99A45]" />
            {stand.distanceMeters < 1000
              ? `${Math.round(stand.distanceMeters)} m`
              : `${(stand.distanceMeters / 1000).toFixed(1)} km`}
          </div>
        )}
      </div>

      {/* Floating Editorial EXPLORE Sticker (matches reference red badge) */}
      {showExploreSticker && (
        <div className="absolute right-3 top-[11.2rem] sm:top-[12.2rem] z-10 h-14 w-14 rounded-full bg-[#E72B2B] border-[1.5px] border-[#171717] text-[#FFF9F0] flex flex-col items-center justify-center shadow-[2px_2px_0px_#171717] group-hover:scale-110 transition-transform">
          <span className="text-[9px] font-black uppercase tracking-wider leading-none">
            EXPLORE
          </span>
          <span className="text-[8px] font-semibold uppercase tracking-wider opacity-90 mt-0.5">
            STAND
          </span>
        </div>
      )}

      {/* Horizontal Editorial Divider + Card Body */}
      <div className="border-t-[1.5px] border-[#171717] p-4 flex-1 flex flex-col justify-between gap-2">
        <div>
          <div className="flex items-center justify-between gap-2 text-[10px] font-bold uppercase tracking-[0.08em] text-[#171717]/70 mb-1">
            <span>{stand.category.name}</span>
            <span className="truncate">
              {stand.location ? `${stand.location.name} · ${stand.zone.code}` : stand.zone.code}
            </span>
          </div>
          <h3 className="text-sm sm:text-base font-extrabold uppercase tracking-tight text-[#171717] leading-snug group-hover:text-[#E72B2B] transition-colors">
            {stand.name}
          </h3>
        </div>

        <div className="pt-2 flex items-center justify-between gap-2 border-t border-[#171717]/15">
          <div>
            <span className="block text-[10px] font-medium text-[#171717]/65 uppercase">
              Mulai dari
            </span>
            <span className="text-sm font-bold text-[#171717]">
              {stand.minPrice !== null && stand.minPrice !== undefined
                ? formatIDR(stand.minPrice)
                : "Lihat Menu"}
            </span>
          </div>
          <span className="rounded-full border-[1.5px] border-[#171717] bg-[#F5EBDD] px-3 py-1 text-[10px] font-extrabold uppercase tracking-wider group-hover:bg-[#171717] group-hover:text-[#F5EBDD] transition-colors">
            EXPLORE →
          </span>
        </div>
      </div>
    </Link>
  );
}
