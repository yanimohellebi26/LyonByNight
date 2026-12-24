import type { MetadataRoute } from "next";
import { getGuide } from "@/lib/data/guide";

const SITE = "https://lyon-inky.vercel.app";

/** The pages that say something to a search engine, with the weight of each. */
const PAGES = [
  ["", 1],
  ["/explorer", 0.9],
  ["/ce-soir", 0.9],
  ["/evenements", 0.9],
  ["/rencontrer", 0.7],
  ["/visiter", 0.9],
  ["/carte", 0.8],
  ["/sortie", 0.6],
  ["/vie-etudiante", 0.6],
  ["/comparer", 0.4],
] as const;

/** Each page with its version in the other language. */
const both = (path: string) => ({ languages: { fr: `${SITE}/fr${path}`, en: `${SITE}/en${path}` } });

export default function sitemap(): MetadataRoute.Sitemap {
  return [
    ...PAGES.map(([path, priority]) => ({
      url: `${SITE}/fr${path}`,
      changeFrequency: "daily" as const,
      priority,
      alternates: both(path),
    })),
    ...getGuide().map(({ slug, date_maj, visite, guides }) => ({
      url: `${SITE}/fr/lieu/${slug}`,
      lastModified: new Date(date_maj),
      changeFrequency: "monthly" as const,
      priority: visite || guides.length > 1 ? 0.7 : 0.5,
      alternates: both(`/lieu/${slug}`),
    })),
  ];
}
