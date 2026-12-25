import type { MetadataRoute } from "next";
import { SITE } from "@/lib/site";

/** Every page can be read by a search engine; the API has nothing to show it. */
export default function robots(): MetadataRoute.Robots {
  return {
    rules: { userAgent: "*", allow: "/", disallow: "/api/" },
    sitemap: `${SITE}/sitemap.xml`,
  };
}
