import { addDays } from "./dates";
import type { CategorieEvenement, Evenement } from "./types";

const CATEGORIES: ReadonlySet<CategorieEvenement> = new Set([
  "soiree", "concert", "culture", "sport", "langues", "tech", "etudiant", "famille",
]);
const DATE = /^\d{4}-\d{2}-\d{2}$/;
const HEURE = /^(\d{2}:\d{2})?$/;

/** What is wrong with one event, or null. */
export function defaut(e: Evenement, sources: ReadonlySet<string>, aujourdhui: string): string | null {
  if (!e.id || !e.titre.trim()) return "sans id ou sans titre";
  if (!DATE.test(e.date) || e.date < aujourdhui || e.date > addDays(aujourdhui, 366)) return `date ${e.date}`;
  if (!HEURE.test(e.heure_debut) || !HEURE.test(e.heure_fin ?? "")) return `heure ${e.heure_debut}`;
  if (e.seances?.some((s) => !DATE.test(s.date) || !HEURE.test(s.heure_debut))) return "séance illisible";
  if (Boolean(e.du) !== Boolean(e.au) || (e.du && e.au && e.du > e.au)) return "période incomplète";
  if (!e.liens?.length || e.liens[0].source !== e.source || e.liens[0].url !== e.url) return "sans lien";
  if (e.liens.some((l) => !sources.has(l.source) || !/^https?:\/\//.test(l.url))) return "lien ou source inconnus";
  if (e.categories?.some((c) => !CATEGORIES.has(c))) return "catégorie inconnue";
  if (e.description || e.image) return "texte ou image recopiés";
  const p = e.coordonnees;
  if (p && !(p.lat > 45.5 && p.lat < 46 && p.lng > 4.5 && p.lng < 5.2)) return "position hors de la métropole";
  return null;
}

/** Throws rather than let a bad file replace a good one. */
export function valider(
  evenements: readonly Evenement[],
  { sources, precedents, aujourdhui }: {
    readonly sources: ReadonlySet<string>;
    /** Events of the last run that are still to come and whose source still exists */
    readonly precedents: number;
    readonly aujourdhui: string;
  }
): void {
  if (evenements.length === 0) throw new Error("aucun événement : fichier laissé tel quel");
  if (evenements.length < precedents * 0.4) {
    throw new Error(`${evenements.length} événements contre ${precedents} encore à venir : fichier laissé tel quel`);
  }
  const defauts = evenements.flatMap((e) => {
    const d = defaut(e, sources, aujourdhui);
    return d ? [`${e.id} : ${d}`] : [];
  });
  if (new Set(evenements.map((e) => e.id)).size !== evenements.length) defauts.push("identifiants en double");
  if (defauts.length > 0) throw new Error(`${defauts.length} événements refusés\n${defauts.slice(0, 10).join("\n")}`);
}
