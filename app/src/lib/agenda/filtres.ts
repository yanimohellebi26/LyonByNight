import { addDays } from "@/lib/calendar/paris";
import { normalizeText } from "@/lib/search/keywords";
import { compareEvents } from "@/lib/utils/event-time";
import type { CategorieEvenement, Evenement, SeanceEvenement } from "@/types";

/** The filters of the agenda: read from the address by the page, the API and the calendar feed. */

export const QUANDS = ["ce-soir", "week-end", "7-jours", "semaine-prochaine", "30-jours"] as const;
export type Quand = (typeof QUANDS)[number];
export const QUAND_PAR_DEFAUT: Quand = "7-jours";

export const CATEGORIES = ["soiree", "concert", "culture", "sport", "langues", "etudiant", "tech", "famille"] as const satisfies readonly CategorieEvenement[];

export const ZONES_AGENDA = ["1er", "2e", "3e", "4e", "5e", "6e", "7e", "8e", "9e", "villeurbanne", "metropole"] as const;
export type ZoneAgenda = (typeof ZONES_AGENDA)[number];

export interface FiltresAgenda {
  readonly quand: Quand;
  readonly categories: readonly CategorieEvenement[];
  readonly gratuit: boolean;
  readonly zone: ZoneAgenda | null;
  readonly q: string;
  /** Id of a source, for the links from an association to its own events */
  readonly source: string | null;
}

/** Names in the address. */
export const CLES = ["quand", "cat", "gratuit", "zone", "q", "source"] as const;

/** Reads the address; what it does not know is left out rather than refused. */
export function lireFiltres(get: (cle: string) => string | null | undefined): FiltresAgenda {
  const parmi = <T extends string>(liste: readonly T[], valeur: string | null | undefined) => liste.find((x) => x === valeur);
  const demandees = (get("cat") ?? "").split(",");
  return {
    quand: parmi(QUANDS, get("quand")) ?? QUAND_PAR_DEFAUT,
    categories: CATEGORIES.filter((c) => demandees.includes(c)),
    gratuit: get("gratuit") === "1",
    zone: parmi(ZONES_AGENDA, get("zone")) ?? null,
    q: (get("q") ?? "").trim().slice(0, 80),
    source: get("source")?.match(/^[a-z_]{1,40}$/)?.[0] ?? null,
  };
}

/** The same filters as an address, defaults left out: "?cat=concert&gratuit=1", or nothing. */
export function adresseFiltres({ quand, categories, gratuit, zone, q, source }: Partial<FiltresAgenda>): string {
  const params = new URLSearchParams({
    ...(quand && quand !== QUAND_PAR_DEFAUT && { quand }),
    ...(categories?.length && { cat: categories.join(",") }),
    ...(gratuit && { gratuit: "1" }),
    ...(zone && { zone }),
    ...(q && { q }),
    ...(source && { source }),
  });
  const texte = params.toString().replaceAll("%2C", ",");
  return texte ? `?${texte}` : "";
}

/** 1 = Monday to 7 = Sunday */
export const jourSemaine = (date: string): number => new Date(`${date}T12:00:00Z`).getUTCDay() || 7;

/** First and last day of a choice. */
export function fenetre(quand: Quand, aujourdhui: string): { du: string; au: string } {
  const jour = jourSemaine(aujourdhui);
  switch (quand) {
    case "ce-soir":
      return { du: aujourdhui, au: aujourdhui };
    case "week-end":
      return { du: jour >= 5 ? aujourdhui : addDays(aujourdhui, 5 - jour), au: addDays(aujourdhui, 7 - jour) };
    case "semaine-prochaine":
      return { du: addDays(aujourdhui, 8 - jour), au: addDays(aujourdhui, 14 - jour) };
    case "30-jours":
      return { du: aujourdhui, au: addDays(aujourdhui, 29) };
    default:
      return { du: aujourdhui, au: addDays(aujourdhui, 6) };
  }
}

/** The evening starts here, for "tonight" and for the Friday of a weekend. */
const SOIR = "17:00";
/** An event that gives no end is no longer worth going to so long after its start. */
const DUREE_SUPPOSEE_H = 2;

export const seancesDe = (e: Evenement): readonly SeanceEvenement[] =>
  e.seances ?? [{ date: e.date, heure_debut: e.heure_debut, ...(e.heure_fin && { heure_fin: e.heure_fin }) }];

/** Over at that time of the same day. One that ends "before" it starts goes on into the night. */
function terminee(s: SeanceEvenement, heure: string): boolean {
  if (!s.heure_debut) return false;
  if (s.heure_fin) return s.heure_fin > s.heure_debut && s.heure_fin <= heure;
  const [h, m] = s.heure_debut.split(":");
  return Number(h) + DUREE_SUPPOSEE_H < 24 && `${String(Number(h) + DUREE_SUPPOSEE_H).padStart(2, "0")}:${m}` <= heure;
}

/** Date and clock time in Lyon. */
export interface Maintenant {
  readonly date: string;
  readonly heure: string;
}

function dansLaFenetre(s: SeanceEvenement, quand: Quand, { du, au }: { du: string; au: string }, maintenant: Maintenant): boolean {
  if (s.date < du || s.date > au) return false;
  if (s.date === maintenant.date && terminee(s, maintenant.heure)) return false;
  const soirSeul = quand === "ce-soir" || (quand === "week-end" && jourSemaine(s.date) === 5);
  return !soirSeul || !s.heure_debut || s.heure_debut >= SOIR || s.heure_debut < "05:00";
}

/** Everything but the day. */
export function correspond(e: Evenement, { categories, gratuit, zone, q, source }: FiltresAgenda): boolean {
  if (source && !e.liens?.some((l) => l.source === source)) return false;
  // "Langues et Erasmus" is where students look for people to meet: a story time in another language is not that.
  const compte = (c: CategorieEvenement) => (e.categories?.includes(c) ?? false) && !(c === "langues" && pourEnfants(e));
  if (categories.length > 0 && !categories.some(compte)) return false;
  if (gratuit && !e.gratuit) return false;
  if (zone && e.zone !== zone) return false;
  if (!q) return true;
  const texte = normalizeText([e.titre, e.lieu_nom, e.adresse, e.artiste].filter(Boolean).join(" "));
  return normalizeText(q).split(/\s+/).every((mot) => texte.includes(mot));
}

/** The guide is written for 18-30: events for children are only shown to those who ask. */
export const pourEnfants = (e: Evenement) => e.categories?.includes("famille") ?? false;

export interface Selection {
  /** Each event once, at its first session in the window */
  readonly dates: readonly Evenement[];
  /** Started before the window and still on: exhibitions, festivals; the first to end comes first */
  readonly enCours: readonly Evenement[];
  /** Events for children left out of the two lists */
  readonly enfants: number;
}

export function selectionner(evenements: readonly Evenement[], filtres: FiltresAgenda, maintenant: Maintenant): Selection {
  const periode = fenetre(filtres.quand, maintenant.date);
  const dates: Evenement[] = [];
  const enCours: Evenement[] = [];
  let enfants = 0;

  for (const e of evenements) {
    if (!correspond(e, filtres)) continue;
    let garde: Evenement | null = null;
    let commence = true;
    if (e.du && e.au) {
      if (e.du <= periode.au && e.au >= periode.du) {
        commence = e.du >= periode.du;
        garde = { ...e, date: commence ? e.du : e.au, heure_debut: "" };
      }
    } else {
      const s = seancesDe(e).find((x) => dansLaFenetre(x, filtres.quand, periode, maintenant));
      garde = s ? { ...e, date: s.date, heure_debut: s.heure_debut, heure_fin: s.heure_fin } : null;
    }
    if (!garde) continue;
    if (pourEnfants(e) && !filtres.categories.includes("famille")) enfants++;
    else (commence ? dates : enCours).push(garde);
  }

  return { dates: dates.sort(compareEvents), enCours: enCours.sort((a, b) => a.date.localeCompare(b.date)), enfants };
}

/** An event as it stands today: its next session, or null once over. */
export function aJour(e: Evenement, aujourdhui: string): Evenement | null {
  if (e.du && e.au) {
    if (e.au < aujourdhui) return null;
    return { ...e, date: e.du >= aujourdhui ? e.du : e.au };
  }
  const seances = seancesDe(e).filter((s) => s.date >= aujourdhui);
  if (seances.length === 0) return null;
  return {
    ...e,
    date: seances[0].date,
    heure_debut: seances[0].heure_debut,
    heure_fin: seances[0].heure_fin,
    seances: seances.length > 1 ? seances : undefined,
  };
}
