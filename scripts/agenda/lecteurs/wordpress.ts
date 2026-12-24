import type { Client } from "../client";
import type { Lu } from "../types";

interface LieuTribe {
  readonly venue?: string;
  readonly address?: string;
  readonly city?: string;
  readonly zip?: string;
}
interface EvenementTribe {
  readonly title: string;
  readonly url: string;
  readonly all_day: boolean;
  /** "2026-12-26 10:30:00", in the time zone of the site */
  readonly start_date: string;
  readonly end_date: string;
  readonly cost: string;
  readonly description: string;
  readonly categories: readonly { readonly name: string }[];
  /** An empty array when the event has no venue */
  readonly venue: LieuTribe | readonly unknown[];
}
interface PageTribe {
  readonly events: readonly EvenementTribe[];
  readonly next_rest_url?: string;
}

/** WordPress sites whose calendar is the extension The Events Calendar, by its public JSON. */
export async function lireWordPress(
  client: Client,
  site: string,
  { du, au }: { readonly du: string; readonly au: string }
): Promise<(Lu & { description: string })[]> {
  const lus: (Lu & { description: string })[] = [];
  let url: string | undefined =
    `${site}/wp-json/tribe/events/v1/events?per_page=50&start_date=${du}&end_date=${encodeURIComponent(`${au} 23:59:59`)}`;
  while (url) {
    const page: PageTribe = await client.json<PageTribe>(url);
    if (!page.events) throw new Error("réponse WordPress sans événements");
    for (const e of page.events) {
      const lieu: LieuTribe = Array.isArray(e.venue) ? {} : (e.venue as LieuTribe);
      const [date, debut] = e.start_date.split(" ");
      lus.push({
        titre: e.title,
        url: e.url,
        seances: [
          e.all_day
            ? { date, heure_debut: "" }
            : { date, heure_debut: debut.slice(0, 5), heure_fin: e.end_date.slice(11, 16) },
        ],
        lieu_nom: lieu.venue,
        adresse: lieu.address,
        code_postal: lieu.zip,
        ville: lieu.city,
        prix: e.cost,
        mots: e.categories.map((c) => c.name),
        description: e.description,
      });
    }
    url = page.next_rest_url;
  }
  return lus;
}
