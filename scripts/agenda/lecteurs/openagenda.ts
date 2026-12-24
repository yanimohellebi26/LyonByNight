import type { Client } from "../client";
import { addDays, lyonDateTime } from "../dates";
import type { Lu, SeanceEvenement } from "../types";

interface Texte {
  readonly fr?: string;
}
interface EvenementOpenAgenda {
  readonly title: Texte;
  readonly canonicalUrl: string;
  readonly status?: number;
  readonly attendanceMode?: number;
  readonly keywords?: { readonly fr?: string[] } | null;
  readonly conditions?: Texte | null;
  readonly age?: { readonly min: number | null; readonly max: number | null } | null;
  readonly timings?: readonly { readonly begin: string; readonly end: string }[];
  readonly rights?: { readonly license?: { readonly id?: string } | null } | null;
  readonly location?: {
    readonly name?: string;
    readonly address?: string;
    readonly postalCode?: string;
    readonly city?: string;
    readonly latitude?: number;
    readonly longitude?: number;
  } | null;
}

/** OpenAgenda codes: 5 is full, 6 cancelled, 3 moved online, 4 postponed; attendance 2 is online only. */
const SANS_LIEU_NI_DATE = new Set([3, 4, 6]);
const EN_LIGNE = 2;
/** Beyond that many sessions, the timings are the opening hours of an exhibition. */
const SEANCES_MAX = 20;

/** Timings in Lyon time; those cut at midnight by the export are joined again. */
export function lireSeances(timings: NonNullable<EvenementOpenAgenda["timings"]>): SeanceEvenement[] {
  const joints: { begin: string; end: string }[] = [];
  for (const { begin, end } of [...timings].sort((a, b) => a.begin.localeCompare(b.begin))) {
    const dernier = joints.at(-1);
    if (dernier && Date.parse(begin) - Date.parse(dernier.end) <= 60_000) dernier.end = end;
    else joints.push({ begin, end });
  }
  return joints.map(({ begin, end }) => {
    const debut = lyonDateTime(new Date(begin));
    // Midnight is how a whole day is written.
    if (debut.time === "00:00") return { date: debut.date, heure_debut: "" };
    return { date: debut.date, heure_debut: debut.time, heure_fin: lyonDateTime(new Date(end)).time };
  });
}

/** Upcoming events of a public agenda. Only those under the open licence are kept. */
export async function lireOpenAgenda(client: Client, agenda: number, aujourdhui: string): Promise<Lu[]> {
  const url = `https://openagenda.com/agendas/${agenda}/events.v2.json?size=300&relative[]=upcoming`;
  const { events } = await client.json<{ events: EvenementOpenAgenda[] }>(url);
  if (!Array.isArray(events)) throw new Error("réponse OpenAgenda sans événements");

  return events
    .filter((e) => e.rights?.license?.id === "etalab-2.0")
    .filter((e) => !SANS_LIEU_NI_DATE.has(e.status ?? 1) && e.attendanceMode !== EN_LIGNE)
    .map((e): Lu => {
      const seances = lireSeances(e.timings ?? []).filter((s) => s.date >= aujourdhui && s.date <= addDays(aujourdhui, 365));
      const l = e.location ?? {};
      // "[théâtre] TITRE": the bracket is a label.
      const etiquette = e.title.fr?.match(/^\s*\[([^\]]+)\]\s*(\S.*)$/s);
      return {
        titre: etiquette?.[2] ?? e.title.fr ?? "",
        url: e.canonicalUrl,
        ...(seances.length > SEANCES_MAX ? { du: seances[0].date, au: seances.at(-1)!.date } : { seances }),
        lieu_nom: l.name,
        adresse: l.address,
        code_postal: l.postalCode,
        ville: l.city,
        ...(l.latitude && l.longitude && { coordonnees: { lat: l.latitude, lng: l.longitude } }),
        prix: e.conditions?.fr,
        mots: [...(e.keywords?.fr ?? []), ...(etiquette ? [etiquette[1]] : [])],
        age_max: e.age?.max,
      };
    });
}
