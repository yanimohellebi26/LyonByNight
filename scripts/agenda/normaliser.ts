import { classer } from "./categories";
import { daysBetween } from "./dates";
import { codePostal, rattacher, zoneDe, type LieuGuide } from "./lieux";
import { lirePrix } from "./prix";
import { propre, simple } from "./texte";
import type { CategorieEvenement, Evenement, LienEvenement, Lu, SeanceEvenement, Source } from "./types";

/** An event ready to be compared with those of other sources; it gets its id last. */
export type Candidat = Omit<Evenement, "id" | "categories" | "liens"> & {
  readonly categories: readonly CategorieEvenement[];
  readonly liens: readonly LienEvenement[];
};

/** Open all year long, such as a street market: no day of its own. */
const TOUTE_ANNEE_JOURS = 300;
const HORIZON_JOURS = 365;

const NAVIGATION =
  /^(accueil|agenda|contact|recherche|billetterie|reserver|en savoir (plus|\+)|voir (plus|tout|la fiche|le detail|l'agenda)|lire la suite|test\b.*)$/;

const PAGE_ERREUR =
  /\b(page|contenu|evenement) (introuvable|non trouvee?|not found|inexistante?)\b|^\W*(erreur|error)\b|^\W*(404|403|50\d)\b(?=\W*$|.*\b(erreur|error|found|forbidden|introuvable)\b)|^(not found|access denied|forbidden|just a moment|site en maintenance)\b/;
/** "Concert annulé", "REPORTÉ : ...", "... - REPORTÉ". A word inside a title says nothing: "Le mariage reporté de Lucie". */
const ETAT = "(?:annul|report)ee?s?";
const SANS_SUITE = new RegExp(
  String.raw`^\W*${ETAT}(?=\W*$|\s*[-–—:!\])*|]| au )|[-–—:([|*!]\s*${ETAT}\b(?=\W*$|\s*[-–—:!\])*|]| au )|^(?:concert|spectacle|evenement|seance|soiree|match|conference) ${ETAT}\b|\b(?:cancelled|postponed)\W*$`
);

/** Why a title cannot be shown: the page of an error, an event that will not take place, or no words at all. */
export function titreRefuse(titre: string): string | null {
  const lu = simple(titre);
  if (PAGE_ERREUR.test(lu)) return "page d'erreur";
  if (SANS_SUITE.test(lu)) return "annulé ou reporté";
  // "[théâtre, musique]" is a label without its title, "« »" a title without its words.
  if (!/[\p{L}\p{N}]/u.test(lu.replace(/\[[^\]]*\]/g, ""))) return "titre illisible";
  return titre.length < 3 || NAVIGATION.test(lu) ? "sans titre" : null;
}

/** The day to show for an event: its next session, or the start of its period, or its last day once begun. */
export function prochaine(
  e: { readonly seances?: readonly SeanceEvenement[]; readonly du?: string; readonly au?: string },
  aujourdhui: string
): SeanceEvenement | undefined {
  if (e.du && e.au) {
    if (e.au < aujourdhui) return undefined;
    return { date: e.du >= aujourdhui ? e.du : e.au, heure_debut: "" };
  }
  return e.seances?.find((s) => s.date >= aujourdhui);
}

export const trier = (seances: readonly SeanceEvenement[]): SeanceEvenement[] =>
  [...seances].sort((a, b) => `${a.date} ${a.heure_debut || "99"}`.localeCompare(`${b.date} ${b.heure_debut || "99"}`));

/** Everything a page of the site may show about an event, and nothing else: no text, no picture. */
export function normaliser(
  lu: Lu,
  source: Source,
  { aujourdhui, guide }: { readonly aujourdhui: string; readonly guide: readonly LieuGuide[] }
): Candidat | null {
  const titre = propre(lu.titre);
  const url = lu.url || source.page;
  if (titreRefuse(titre) || !/^https?:\/\//.test(url)) return null;

  const periode = lu.du && lu.au && lu.du !== lu.au ? { du: lu.du, au: lu.au } : null;
  if (periode && daysBetween(periode.du, periode.au) >= TOUTE_ANNEE_JOURS) return null;
  const seances = periode
    ? undefined
    : trier(lu.seances ?? (lu.du ? [{ date: lu.du, heure_debut: "" }] : [])).filter(
        (s) => s.date >= aujourdhui && daysBetween(aujourdhui, s.date) <= HORIZON_JOURS
      );
  const date = prochaine(periode ?? { seances }, aujourdhui);
  if (!date || daysBetween(aujourdhui, date.date) > HORIZON_JOURS) return null;

  const zone = zoneDe({ ...lu, titre });
  if (zone === "ailleurs") return null;

  const lieu_nom = propre(lu.lieu_nom ?? "");
  const code = codePostal(lu);
  const ville = propre(lu.ville ?? "");
  const entiere = propre(lu.adresse ?? "");
  // "23 rue Valentin Haüy, Villeurbanne" with "Villeurbanne" in its own field: the
  // town is written once. "12 cours de Lyon" is a street, not a town.
  const avant = entiere.slice(0, -ville.length);
  const finit = ville && code && !entiere.includes(code) && simple(entiere).endsWith(simple(ville));
  const rue = finit && /^\d.*[\s,]$/.test(avant) && !/\b(de|du|des|la|le)\s$/i.test(avant) ? avant.replace(/[\s,-]+$/, "") : entiere;
  const adresse = rue && code && !rue.includes(code) ? `${rue}, ${code} ${ville}`.trim() : rue;
  const fiche = rattacher({ lieu_nom, adresse, coordonnees: lu.coordonnees }, guide);
  const coordonnees = lu.coordonnees ?? fiche?.coordonnees;
  const lien: LienEvenement = { source: source.id, url, ...(lu.lu_le && { lu_le: lu.lu_le }) };

  return {
    titre: titre.slice(0, 200),
    description: "",
    date: date.date,
    heure_debut: date.heure_debut,
    ...(date.heure_fin && { heure_fin: date.heure_fin }),
    ...classer({ ...lu, titre }, source),
    ...lirePrix(propre(lu.prix ?? "")),
    lieu_id: fiche?.id ?? "",
    ...(lieu_nom && { lieu_nom }),
    ...(adresse && { adresse }),
    ...(zone && { zone }),
    ...(coordonnees && { coordonnees }),
    ...(seances && seances.length > 1 && { seances }),
    ...periode,
    ...(lu.regulier && { regulier: lu.regulier }),
    source: source.id,
    url,
    liens: [lien],
  };
}
