import type { MetadataRoute } from "next";

const base = process.env.NEXT_PUBLIC_SITE_URL ?? "http://localhost:3000";

// Only public pages; everything behind sign-in is excluded (see robots.ts).
export default function sitemap(): MetadataRoute.Sitemap {
  return ["/", "/login", "/register", "/privacy", "/terms"].map((path) => ({ url: `${base}${path}` }));
}
