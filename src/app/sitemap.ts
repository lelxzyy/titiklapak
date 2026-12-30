import type { MetadataRoute } from "next";
import { prisma } from "@/lib/db";

const BASE_URL = "https://titiklapak.com";

export const dynamic = "force-dynamic";

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const now = new Date();
  const staticPages: MetadataRoute.Sitemap = [
    { url: `${BASE_URL}/`, lastModified: now, changeFrequency: "daily", priority: 1.0 },
    { url: `${BASE_URL}/discover`, lastModified: now, changeFrequency: "daily", priority: 0.9 },
    { url: `${BASE_URL}/map`, lastModified: now, changeFrequency: "daily", priority: 0.9 },
    { url: `${BASE_URL}/quest`, lastModified: now, changeFrequency: "weekly", priority: 0.7 },
    { url: `${BASE_URL}/about`, lastModified: now, changeFrequency: "monthly", priority: 0.6 },
    { url: `${BASE_URL}/privacy`, lastModified: now, changeFrequency: "monthly", priority: 0.5 },
  ];

  try {
    const stands = await prisma.stand.findMany({
      where: { isVerified: true },
      select: { code: true, updatedAt: true },
      orderBy: { code: "asc" },
    });

    const standPages: MetadataRoute.Sitemap = stands.map((s) => ({
      url: `${BASE_URL}/stands/${encodeURIComponent(s.code)}`,
      lastModified: s.updatedAt,
      changeFrequency: "weekly",
      priority: 0.8,
    }));

    return [...staticPages, ...standPages];
  } catch {
    return staticPages;
  }
}
