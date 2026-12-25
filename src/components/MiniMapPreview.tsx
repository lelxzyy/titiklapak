"use client";

import dynamic from "next/dynamic";
import type { MapStand, MapZone } from "./SunmorMap";
import type { LatLng } from "@/lib/sunmor-graph";
import { LoadingScreen } from "./LoadingScreen";

const SunmorMap = dynamic(() => import("./SunmorMap"), {
  ssr: false,
  loading: () => (
    <div className="w-full h-full min-h-[300px] wayfinding-grid flex items-center justify-center">
      <LoadingScreen compact subtitle="Memuat peta Sunmor UGM..." />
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
    <div className="w-full h-[300px] sm:h-[340px] border-2 border-line rounded-2xl overflow-hidden relative bg-paper-2">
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
