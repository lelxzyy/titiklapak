import type { LatLng } from "./sunmor-graph";

export interface LocationMeta {
  slug: string;
  shortName: string;
  areaLabel: string;
  descEn: string;
  scheduleId: string;
  scheduleEn: string;
  noteId?: string;
  noteEn?: string;
  igUrl?: string;
  igLabel?: string;
  mapsUrl: string;
  simStart: LatLng;
  simLabelId: string;
  simLabelEn: string;
}

export const LOCATION_META: Record<string, LocationMeta> = {
  "sunmor-ugm": {
    slug: "sunmor-ugm",
    shortName: "Sunmor UGM",
    areaLabel: "Lembah, Lingkar Timur UGM & Jl. Wirata Utara, Sleman",
    descEn:
      "Sunday Morning MSME market stretching along Jl. Lingkar Timur Lembah UGM north through Jl. Wirata to Plaza Agro UGM.",
    scheduleId: "Minggu · 06.00–12.00 WIB",
    scheduleEn: "Sundays · 06:00–12:00 WIB",
    mapsUrl: "https://www.google.com/maps/search/?api=1&query=-7.770327,110.384622",
    simStart: [-7.772354, 110.381867],
    simLabelId: "Gerbang Lembah UGM",
    simLabelEn: "Lembah UGM Gate",
  },
  "sunmor-maguwoharjo": {
    slug: "sunmor-maguwoharjo",
    shortName: "Sunmor Maguwoharjo",
    areaLabel: "Patung Elang Jawa ke Barat – Depan Jogja Bay & Stadion, Sleman",
    descEn:
      "Sunday morning corridor from Patung Elang Jawa west toward Maguwoharjo Stadium and in front of Jogja Bay.",
    scheduleId: "Minggu · 06.00–10.00 WIB",
    scheduleEn: "Sundays · 06:00–10:00 WIB",
    noteId: "Tutup jika ada jadwal pertandingan/acara stadion",
    noteEn: "Closed on stadium match/event days",
    igUrl: "https://www.instagram.com/sunmor_stadionmaguwoharjo/",
    igLabel: "@sunmor_stadionmaguwoharjo",
    mapsUrl: "https://www.google.com/maps/search/?api=1&query=-7.749257,110.421006",
    simStart: [-7.750356, 110.422556],
    simLabelId: "Patung Elang Jawa Maguwoharjo",
    simLabelEn: "Patung Elang Jawa Maguwoharjo",
  },
  "sunmor-ssa-bantul": {
    slug: "sunmor-ssa-bantul",
    shortName: "Sunmor SSA Bantul",
    areaLabel: "Stadion Sultan Agung, Sewon, Bantul",
    descEn:
      "Lively Sunday morning market circling the outer asphalt ring road of Sultan Agung Stadium in Sewon, Bantul.",
    scheduleId: "Minggu · 06.00–10.00/12.00 WIB",
    scheduleEn: "Sundays · 06:00–10:00/12:00 WIB",
    mapsUrl: "https://www.google.com/maps/search/?api=1&query=-7.875272,110.380208",
    simStart: [-7.874265, 110.379719],
    simLabelId: "Ring Luar Stadion Sultan Agung",
    simLabelEn: "Sultan Agung Stadium Outer Ring",
  },
  "cfd-sudirman": {
    slug: "cfd-sudirman",
    shortName: "Jl. Jend. Sudirman (Bethesda)",
    areaLabel: "Depan RS Bethesda, Jl. Jenderal Sudirman, Kota Jogja",
    descEn:
      "Compact Sunday morning MSME strip along Jl. Jenderal Sudirman directly in front of RS Bethesda, Yogyakarta City.",
    scheduleId: "Minggu · 06.00–09.00 WIB",
    scheduleEn: "Sundays · 06:00–09:00 WIB",
    igUrl: "https://www.instagram.com/p/DYFF0IKE4aY/",
    igLabel: "Info Sudirman",
    mapsUrl: "https://www.google.com/maps/search/?api=1&query=-7.782997,110.377585",
    simStart: [-7.783001, 110.378095],
    simLabelId: "Depan Halte RS Bethesda",
    simLabelEn: "In front of RS Bethesda Bus Stop",
  },
  "cfd-malioboro": {
    slug: "cfd-malioboro",
    shortName: "Malioboro – Titik Nol",
    areaLabel: "Jl. Malioboro – Titik Nol Kilometer, Kota Jogja",
    descEn:
      "Weekend morning pedestrian corridor along Jl. Malioboro and Jl. Margo Mulyo down to Yogyakarta's Zero Kilometer Point.",
    scheduleId: "Sabtu & Minggu · 05.00–09.00 WIB",
    scheduleEn: "Sat & Sun · 05:00–09:00 WIB",
    igUrl: "https://www.instagram.com/p/Dbrqf86kmWB/",
    igLabel: "Info Malioboro",
    mapsUrl: "https://www.google.com/maps/search/?api=1&query=-7.795755,110.365461",
    simStart: [-7.79036, 110.366138],
    simLabelId: "Gerbang Utara Malioboro",
    simLabelEn: "North Malioboro Gate",
  },
  "sunmor-denggung": {
    slug: "sunmor-denggung",
    shortName: "Sunmor Lapangan Pemda / Denggung",
    areaLabel: "Lapangan Pemda Sleman / Denggung, Tridadi, Sleman",
    descEn:
      "Community Sunday market along the four perimeter streets surrounding Sleman Regency Field in Denggung, Tridadi.",
    scheduleId: "Minggu · 06.00–10.00 WIB",
    scheduleEn: "Sundays · 06:00–10:00 WIB",
    mapsUrl: "https://www.google.com/maps/search/?api=1&query=-7.718483,110.355125",
    simStart: [-7.718115, 110.354811],
    simLabelId: "Sisi Utara Lapangan Pemda",
    simLabelEn: "North Side of Lapangan Pemda",
  },
};

export function getLocationMeta(slug?: string | null): LocationMeta {
  if (slug && LOCATION_META[slug]) return LOCATION_META[slug];
  return LOCATION_META["sunmor-ugm"];
}
