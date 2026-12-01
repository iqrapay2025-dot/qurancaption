import type { MetadataRoute } from "next";
import { SITE } from "@/lib/site";

export default function sitemap(): MetadataRoute.Sitemap {
  const baseRoutes = [
    { path: "", priority: 1.0 },
    { path: "/today", priority: 0.9 },
    { path: "/ramadan", priority: 0.8 },
    { path: "/ramadan/khatam", priority: 0.7 },
    { path: "/ramadan/tracker", priority: 0.7 },
    { path: "/adhkar/ramadan", priority: 0.7 },
    { path: "/blog", priority: 0.7 },
    { path: "/quran", priority: 0.8 },
    { path: "/listen", priority: 0.8 },
    { path: "/sources", priority: 0.5 },
    { path: "/donate", priority: 0.5 },
    { path: "/guide", priority: 0.5 },
    { path: "/terms", priority: 0.3 },
    { path: "/privacy", priority: 0.3 },
    { path: "/refunds", priority: 0.3 },
    { path: "/contact", priority: 0.3 },
  ];

  const staticEntries: MetadataRoute.Sitemap = baseRoutes.map(({ path, priority }) => ({
    url: `${SITE.url}${path}`,
    changeFrequency: "monthly",
    priority,
  }));

  const surahEntries: MetadataRoute.Sitemap = Array.from({ length: 114 }, (_, i) => ({
    url: `${SITE.url}/quran/${i + 1}`,
    changeFrequency: "monthly",
    priority: 0.6,
  }));

  const curatedAyahs = [
    "/ayah/1/1",
    "/ayah/2/255",
    "/ayah/36/1",
    "/ayah/55/1",
    "/ayah/67/1",
    "/ayah/112/1",
  ];

  const ayahEntries: MetadataRoute.Sitemap = curatedAyahs.map((path) => ({
    url: `${SITE.url}${path}`,
    changeFrequency: "monthly",
    priority: 0.5,
  }));

  return [...staticEntries, ...surahEntries, ...ayahEntries];
}
