import type { MetadataRoute } from "next";
import { SITE_URL } from "@/lib/seo";

// One rule for every crawler, AI answer engines included. /partner and /admin stay crawlable on
// purpose: they carry a noindex meta, which a crawler can only see if it may fetch the page.
export default function robots(): MetadataRoute.Robots {
  return {
    rules: [{ userAgent: "*", allow: "/", disallow: ["/api/", "/mdm/dashboard", "/mdm/super-admin", "/mdm/api/"] }],
    sitemap: `${SITE_URL}/sitemap.xml`,
    host: SITE_URL,
  };
}
