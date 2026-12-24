import { createHash } from "crypto";
import { memeAdresse, memeNom } from "./lieux";
import { prochaine, trier, type Candidat } from "./normaliser";
import { jetons, recoupement, simple } from "./texte";
import type { Evenement, SeanceEvenement } from "./types";

/** Say what sort of thing it is, not which one. */
const GENERIQUES = new Set(
  "concert spectacle atelier visite guidee soiree exposition expo conference projection festival match stage cours rencontre theatre".split(" ")
);

const cleTitre = (e: Pick<Candidat, "titre">) => jetons(e.titre).join(" ") || simple(e.titre);
const cleLieu = (e: Pick<Candidat, "lieu_nom" | "adresse">) => jetons(e.lieu_nom || e.adresse || "").join(" ");

const seancesDe = (e: Candidat): SeanceEvenement[] =>
  e.seances ? [...e.seances] : [{ date: e.date, heure_debut: e.heure_debut, ...(e.heure_fin && { heure_fin: e.heure_fin }) }];

/** Same day, for sessions as for periods. */
function memeJour(a: Candidat, b: Candidat): boolean {
  if (a.du && a.au) {
    if (b.du && b.au) return a.du <= b.au && b.du <= a.au;
    return seancesDe(b).some((s) => s.date >= a.du! && s.date <= a.au!);
  }
  if (b.du) return memeJour(b, a);
  const jours = new Set(seancesDe(a).map((s) => s.date));
  return seancesDe(b).some((s) => jours.has(s.date));
}

/** On a day they share, both give a time and no time is the same. */
function heuresContraires(a: Candidat, b: Candidat): boolean {
  if (a.du || b.du) return false;
  const [sa, sb] = [seancesDe(a), seancesDe(b)];
  return sa.some((x) => {
    if (!x.heure_debut) return false;
    const autres = sb.filter((y) => y.date === x.date);
    return autres.length > 0 && autres.every((y) => y.heure_debut && y.heure_debut !== x.heure_debut);
  });
}

/** Near enough, far apart, or null when one of the two does not say. */
function memeLieu(a: Candidat, b: Candidat): boolean | null {
  if (a.lieu_id && a.lieu_id === b.lieu_id) return true;
  if (memeNom(a.lieu_nom, b.lieu_nom)) return true;
  const adresse = memeAdresse(a.adresse, b.adresse);
  if (adresse !== null) return adresse;
  if (a.zone && b.zone && a.zone !== b.zone) return false;
  if (cleLieu(a) && cleLieu(b) && a.lieu_nom && b.lieu_nom) return cleLieu(a) === cleLieu(b) ? true : null;
  return null;
}

/** Announced twice: same day, near title, near place. In doubt, both stay. */
export function memeEvenement(a: Candidat, b: Candidat): boolean {
  if (!memeJour(a, b)) return false;
  const lieu = memeLieu(a, b);
  const [ta, tb] = [cleTitre(a), cleTitre(b)];
  const memeSource = a.liens.some((l) => b.liens.some((x) => x.source === l.source));
  const mots = (t: string) => t.split(" ").filter((mot) => !GENERIQUES.has(mot));
  const { communs, court, long } = recoupement(mots(ta), mots(tb));
  const titreProche = communs >= 2 && long >= 0.8;
  if (lieu === false) {
    // A theatre has a door on the square and another on the street: only a title that says it all, in the same district.
    return titreProche && !memeSource && a.zone !== undefined && a.zone === b.zone && !heuresContraires(a, b);
  }
  if (ta === tb) return true;
  // Within one source, two titles are two events.
  if (memeSource || heuresContraires(a, b)) return false;
  return titreProche || (lieu === true && (court === 1 || (communs >= 2 && long >= 0.6)));
}

function unirSeances(a: Candidat, b: Candidat): SeanceEvenement[] {
  const parDate = new Map<string, SeanceEvenement[]>();
  for (const s of [...seancesDe(a), ...seancesDe(b)]) {
    const jour = parDate.get(s.date) ?? [];
    if (jour.some((x) => x.heure_debut === s.heure_debut)) continue;
    parDate.set(s.date, [...jour, s]);
  }
  // A date without a time says nothing more once the time is known.
  return trier([...parDate.values()].flatMap((jour) => (jour.some((s) => s.heure_debut) ? jour.filter((s) => s.heure_debut) : jour)));
}

/** The first one is kept as it is; the second fills what is missing and adds its link. */
export function unir(a: Candidat, b: Candidat, aujourdhui: string): Candidat {
  const liens = [...a.liens, ...b.liens.filter((l) => !a.liens.some((x) => x.source === l.source))];
  const place = a.lieu_id || !b.lieu_id ? {} : { lieu_id: b.lieu_id };
  const commun = {
    ...b,
    ...a,
    ...place,
    type: a.type === "autre" ? b.type : a.type,
    categories: [...new Set([...a.categories, ...b.categories])],
    liens,
    description: "",
  };
  // Prices go together: half of one and half of the other would be wrong.
  if (a.prix_entree || a.gratuit !== undefined) {
    if (a.gratuit_etudiants === undefined) delete commun.gratuit_etudiants;
  }
  delete commun.seances;
  delete commun.du;
  delete commun.au;
  delete commun.heure_fin;

  // A list of sessions says more than a period, which says more than a single date.
  const periode = a.du && (b.du || seancesDe(b).length === 1) ? a : null;
  if (periode) {
    const debut = prochaine(periode, aujourdhui)!;
    return { ...commun, du: periode.du, au: periode.au, date: debut.date, heure_debut: "" };
  }
  const seances = a.du ? seancesDe(b) : b.du ? seancesDe(a) : unirSeances(a, b);
  const debut = prochaine({ seances }, aujourdhui) ?? seances[0];
  return {
    ...commun,
    date: debut.date,
    heure_debut: debut.heure_debut,
    ...(debut.heure_fin && { heure_fin: debut.heure_fin }),
    ...(seances.length > 1 && { seances }),
  };
}

/** Short, readable, and the same from one run to the next as long as title and place are. */
export function identifiant(e: Candidat): string {
  const mots = simple(e.titre).replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 48).replace(/-+$/, "");
  return `${mots || "evenement"}-${createHash("sha1").update(`${cleTitre(e)}|${cleLieu(e)}`).digest("hex").slice(0, 6)}`;
}

/** Candidates in order of trust; the result is in order of date, each event once. */
export function fusionner(candidats: readonly Candidat[], aujourdhui: string): Evenement[] {
  // One source, one title, one place: the dates of a single event.
  const series = new Map<string, Candidat>();
  for (const c of candidats) {
    const cle = c.du ? `${c.source}|${c.url}|${c.du}` : `${c.source}|${cleTitre(c)}|${cleLieu(c)}`;
    const connu = series.get(cle);
    series.set(cle, connu ? unir(connu, c, aujourdhui) : c);
  }

  const gardes: Candidat[] = [];
  for (const c of series.values()) {
    const i = gardes.findIndex((g) => memeEvenement(g, c));
    if (i === -1) gardes.push(c);
    else gardes[i] = unir(gardes[i], c, aujourdhui);
  }

  const pris = new Set<string>();
  return gardes
    .sort((a, b) => `${a.date} ${a.heure_debut || "99"}`.localeCompare(`${b.date} ${b.heure_debut || "99"}`) || a.titre.localeCompare(b.titre))
    .map((c) => {
      let id = identifiant(c);
      if (pris.has(id)) id = `${id}-${c.date}`;
      while (pris.has(id)) id = `${id}-bis`;
      pris.add(id);
      return { id, ...c };
    });
}
