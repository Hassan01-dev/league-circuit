import type { MetadataRoute } from "next";

export const revalidate = 3600; // revalidate at most hourly

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const siteUrl = process.env.NEXT_PUBLIC_APP_URL || "https://leaguecircuit.com";

  // Static marketing pages
  const routes = ["", "/contact", "/privacy", "/terms", "/login", "/register"].map((route) => ({
    url: `${siteUrl}${route}`,
    lastModified: new Date(),
    changeFrequency: "weekly" as const,
    priority: route === "" ? 1.0 : 0.5,
  }));

  // tournaments are share-only (unguessable UUID links) - never list them here
  return routes;
}
