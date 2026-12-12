"use client";

import dynamic from "next/dynamic";
import type { MapStand, MapZone } from "./SunmorMap";
import type { LatLng } from "@/lib/sunmor-graph";

const SunmorMap = dynamic(() => import("./SunmorMap"), {
  ssr: false,
  loading: () => (
    <div className="w-full h-full min-h-[300px] bg-[#F5EBDD] flex items-center justify-center text-xs font-bold uppercase tracking-widest text-[#171717]/60">
      Loading Sunmor UGM Map...
    </div>
  ),
});

export function MiniMapPreview({
  boundaryPolygon,
  zones,
  stands,
}: {
  boundaryPolygon: LatLng[];
  zones: MapZone[];
  stands: MapStand[];
}) {
  return (
    <div className="w-full h-[300px] sm:h-[340px] border-[1.5px] border-[#171717] overflow-hidden relative bg-[#F5EBDD]">
      <SunmorMap
        boundaryPolygon={boundaryPolygon}
        zones={zones}
        stands={stands}
        zoom={16}
        interactive={true}
      />
    </div>
  );
}
