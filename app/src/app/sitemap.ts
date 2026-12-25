import type { MetadataRoute } from "next";
import { routing } from "@/i18n/routing";
import { getEvents } from "@/lib/data/events";
import { getGuide } from "@/lib/data/guide";
import { isBare, kinds } from "@/lib/guide/kinds";
import { latestSource } from "@/lib/guide/line";
import { SITE } from "@/lib/site";

/** The agenda changes between two deployments. */
export const revalidate = 21600;

/** The pages that say something to a search engine, with the weight of each. */
const PAGES = [
  ["", 1],
  ["/explorer", 0.9],
  ["/guide", 0.8],
  ["/ce-soir", 0.9],
  ["/evenements", 0.9],
  ["/rencontrer", 0.7],
  ["/visiter", 0.9],
  ["/carte", 0.8],
  ["/sortie", 0.6],
  ["/soiree", 0.6],
  ["/vie-etudiante", 0.6],
  ["/comparer", 0.4],
  ["/photos", 0.2],
] as const;

type Entry = Omit<MetadataRoute.Sitemap[number], "url" | "alternates">;

/** One entry for each language, each naming both: a search engine asks for the pair on either side. */
const both = (path: string, entry: Entry): MetadataRoute.Sitemap => {
  const languages = Object.fromEntries(routing.locales.map((l) => [l, `${SITE}/${l}${path}`]));
  return routing.locales.map((l) => ({ url: languages[l], ...entry, alternates: { languages } }));
};

async function eventPages(): Promise<MetadataRoute.Sitemap> {
  try {
    return (await getEvents()).flatMap(({ id }) =>
      both(`/evenement/${encodeURIComponent(id)}`, { changeFrequency: "weekly", priority: 0.5 }),
    );
  } catch (err) {
    console.error("[sitemap] events failed:", err);
    return [];
  }
}

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  return [
    ...PAGES.flatMap(([path, priority]) => both(path, { changeFrequency: "daily", priority })),
    ...[...kinds().values()].flatMap(({ genre, zones }) => [
      ...both(`/guide/${genre}`, { changeFrequency: "weekly", priority: 0.8 }),
      ...zones.flatMap(({ zone }) => both(`/guide/${genre}/${zone}`, { changeFrequency: "weekly", priority: 0.7 })),
    ]),
    ...getGuide()
      .filter((lieu) => !isBare(lieu))
      .flatMap(({ slug, sources, visite, guides }) =>
        both(`/lieu/${slug}`, {
          // The day the file was built says nothing of the place: its last dated source does.
          lastModified: latestSource({ sources }) ?? undefined,
          changeFrequency: "monthly",
          priority: visite || guides.length > 1 ? 0.7 : 0.5,
        }),
      ),
    ...(await eventPages()),
  ];
}
