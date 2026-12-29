import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "TitikLapak — Peta Booth UMKM Sunmor Jogja",
    short_name: "TitikLapak",
    description:
      "Peta digital booth UMKM, katalog menu & stok live, dan rute jalan kaki lintas 6 kawasan Sunmor Yogyakarta.",
    start_url: "/",
    display: "standalone",
    background_color: "#FBF3DF",
    theme_color: "#17624A",
    lang: "id",
    icons: [
      {
        src: "/icon.png",
        sizes: "512x512",
        type: "image/png",
      },
      {
        src: "/titiklapak-logo-teal.png",
        sizes: "192x192",
        type: "image/png",
      },
    ],
  };
}
