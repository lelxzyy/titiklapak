import type { MetadataRoute } from "next";

export default function robots(): MetadataRoute.Robots {
  return {
    rules: [
      {
        userAgent: "*",
        allow: ["/", "/discover", "/map", "/quest", "/about", "/privacy", "/stands/"],
        disallow: ["/api/", "/admin", "/merchant", "/account", "/saved", "/login", "/register"],
      },
    ],
    sitemap: "https://titiklapak.com/sitemap.xml",
    host: "https://titiklapak.com",
  };
}
