/** Signs that a place has closed for good, and those that only deserve a look. */
import { ressemblance } from "../guide/commun.mjs";
import { simple } from "../agenda/texte";
import { urlOsm } from "./deriver";
import type { ElementOsm, Fiche, LieuTourisme, Suivi, Tags } from "./types";

const PRINCIPALES = ["amenity", "shop", "leisure", "tourism"] as const;
const DESAFFECTE = /^(disused|abandoned|was|demolished|removed|razed):(amenity|shop|leisure|tourism|building|club)$/;

export type Verdict =
  | { readonly ferme: true; readonly raison: string; readonly source: string; readonly url: string }
  | { readonly ferme: false; readonly motif: string; readonly url: string | null };

/** A bar that became a pub or serves food is the same place. */
const TABLES = /^(bar|pub|biergarten|restaurant|cafe|fast_food|ice_cream|nightclub|music_venue|hookah_lounge|karaoke_box)$/;
const nature = (t: Tags) => PRINCIPALES.flatMap((k) => (t[k] ? [k === "amenity" && TABLES.test(t[k]) ? "bar ou restaurant" : `${k}=${t[k]}`] : []));

/** `element` is undefined when the source did not answer, null when it no longer has the element. */
function osm(fiche: Fiche, suivi: Suivi, element: ElementOsm | null | undefined): Verdict | null {
  if (!suivi.osm || element === undefined) return null;
  const url = urlOsm(suivi.osm.ref);
  if (element === null) return { ferme: false, motif: "supprimé d'OpenStreetMap", url };
  const actif = nature(element.t);
  if (Object.keys(element.t).some((k) => DESAFFECTE.test(k)) && !actif.length)
    return { ferme: true, raison: "signalé fermé dans OpenStreetMap", source: "OpenStreetMap", url };
  const avant = nature(suivi.osm.t);
  if (avant.length && !avant.some((n) => actif.includes(n)))
    return { ferme: false, motif: `a changé de nature dans OpenStreetMap : ${avant.join(", ")} → ${actif.join(", ") || "rien"}`, url };
  if (element.nom && suivi.osm.t.name && element.nom !== suivi.osm.t.name && ressemblance(element.nom, fiche.nom) < 0.5)
    return { ferme: false, motif: `s'appelle « ${element.nom} » dans OpenStreetMap`, url };
  return null;
}

function tourisme(lieu: LieuTourisme | undefined): Verdict | null {
  const texte = simple(`${lieu?.p.ouvertureenclair ?? ""} ${lieu?.p.descrcourtfr ?? ""}`);
  return /ferm\w* definitive|definitivement ferm|cessation d.activite|n.est plus (visitable|accessible au (grand )?public)/.test(texte)
    ? { ferme: true, raison: "signalé fermé définitivement par ONLYLYON Tourisme", source: "ONLYLYON Tourisme", url: "https://data.grandlyon.com" }
    : null;
}

const urlEtablissement = (siret: string) => `https://annuaire-entreprises.data.gouv.fr/etablissement/${siret}`;

/** The register closes a company, not always the place: another owner may keep the name, and the map says so. */
function sirene(suivi: Suivi, vuOuvert: string | undefined): Verdict | null {
  const s = suivi.sirene;
  if (s?.etat !== "ferme") return null;
  // Seen open since: by a contributor of the map who checked the place, or by the person who keeps the guide.
  const t = suivi.osm?.t ?? {};
  const visites = [vuOuvert, t["check_date:opening_hours"], t.check_date, t["survey:date"]];
  if (s.fermeture && visites.some((d) => d && d > s.fermeture!)) return null;
  // A company closed ten years ago at that address says nothing of the place mapped there today.
  if (!s.fermeture || Date.parse(s.lu_le) - Date.parse(s.fermeture) > 3 * 365 * 86_400_000) return null;
  const url = urlEtablissement(s.siret!);
  const depuis = ` depuis le ${s.fermeture}`;
  const encore = suivi.osm ? "OpenStreetMap" : suivi.tourisme && suivi.tourisme.p.datemaj.slice(0, 10) > (s.fermeture) ? "ONLYLYON Tourisme" : null;
  return encore
    ? { ferme: false, motif: `fermé au registre des entreprises${depuis}, toujours présent dans ${encore}`, url }
    : { ferme: true, raison: `fermé au registre des entreprises${depuis}`, source: "Répertoire SIRENE", url };
}

/** What the page of the place says of the register, when the place stays in the guide. */
export function signalRegistre(suivi: Suivi, vuOuvert?: string): Fiche["fermeture_signalee"] {
  return sirene(suivi, vuOuvert) ? { date: suivi.sirene!.fermeture!, url: urlEtablissement(suivi.sirene!.siret!) } : undefined;
}

export function verdict(
  fiche: Fiche,
  suivi: Suivi,
  { element, lieu, vuOuvert }: { element: ElementOsm | null | undefined; lieu: LieuTourisme | undefined; vuOuvert?: string }
): Verdict | null {
  const avis = [osm(fiche, suivi, element), tourisme(lieu), sirene(suivi, vuOuvert)].filter((v) => v !== null);
  const ferme = avis.find((v) => v.ferme);
  // A must-see was written by hand: a person takes it down, not a run.
  if (ferme?.ferme && fiche.visite) return { ferme: false, motif: ferme.raison, url: ferme.url };
  return ferme ?? avis[0] ?? null;
}
