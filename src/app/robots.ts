import type { MetadataRoute } from "next";

export default function robots(): MetadataRoute.Robots {
  return {
    rules: [
      {
        userAgent: "*",
        allow: ["/", "/discover", "/map", "/quest", "/about", "/stands/"],
        disallow: ["/api/", "/admin", "/merchant", "/account"],
      },
    ],
    sitemap: "https://titiklapak.com/sitemap.xml",
    host: "https://titiklapak.com",
  };
}
