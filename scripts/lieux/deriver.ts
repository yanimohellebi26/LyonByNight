/** What the open data say of a place, field by field, as the guide writes it. */
import { contact, instagram, lien, oui, propre, vegetarien } from "../guide/classer.mjs";
import { choisir, lisible, normaliserOsm, type Choix } from "./horaires";
import { lireHoraires } from "./horaires-fr";
import type { ElementOsm, Fiche, Horaires, LieuTourisme, Suivi, Tags } from "./types";

const TAGS = [
  "name", "amenity", "shop", "leisure", "tourism", "historic", "sport", "opening_hours", "check_date:opening_hours",
  "check_date", "survey:date", "website", "contact:website", "contact:instagram", "phone", "contact:phone",
  "wheelchair", "outdoor_seating", "internet_access", "cuisine", "happy_hours",
  "diet:vegetarian", "diet:vegan",
];

export const garderOsm = ({ ref, t, modifie }: ElementOsm): Suivi["osm"] => ({
  ref,
  modifie,
  t: Object.fromEntries(Object.entries(t).filter(([k]) => TAGS.includes(k) || /^(disused|abandoned|was|demolished|removed|razed):/.test(k))),
});

export const garderTourisme = ({ id, p }: LieuTourisme): Suivi["tourisme"] => ({
  id,
  p: { nom: p.nom, datemaj: p.datemaj, theme: [], ouvertureenclair: p.ouvertureenclair ?? null, contact: p.contact ?? [] },
});

/** Hours in words, except those of a year gone by or of the Covid period. */
export function encoreValable(texte: string | null | undefined, aujourdhui: string): string | null {
  const annees = texte?.match(/\b20\d\d\b/g) ?? [];
  if (/covid/i.test(texte ?? "") || (annees.length && annees.every((a) => a < aujourdhui.slice(0, 4)))) return null;
  return propre(texte) as string | null;
}

const INTERDITS = /yelp\.|tripadvisor\./i;
/** Domains that changed owner: the open data still give them, but they no longer lead to the place. */
const DOMAINES_PERDUS = [
  "barlesclameurs.com",
  "burgerandwells.com",
  "casaspano.com",
  "chocolatoqueblanche.fr",
  "dikkenek-cafe.fr",
  "hotelfortsaintlaurent.com",
  "lepetitcarron-restaurant.com",
  "lulucomedy.fr",
  "otaobom.com",
  "protestants-lyon.org",
  "raffinerielyon.fr",
  "restaurant-le-val-d-isere-lyon.fr",
  "restaurant-materr.com",
  "valseuses.com",
];
export function domainePerdu(url: string): boolean {
  const hote = /^(?:https?:\/\/)?(?:[^/@]*@)?([^/:?#]+)/i.exec(url.trim())?.[1].toLowerCase() ?? "";
  return DOMAINES_PERDUS.some((d) => hote === d || hote.endsWith(`.${d}`));
}
/** An e-mail address typed in the field of the site is not a site. */
const COURRIEL = /^(?:https?:\/\/)?[^/?#]*@/i;
const site = (u: string | undefined | null) => (u && !INTERDITS.test(u) && !COURRIEL.test(u.trim()) && !domainePerdu(u) ? (lien(u) as string) : null);

/** Fields copied as they are from the sources, OpenStreetMap first. */
export function champs(suivi: Suivi, fiche: Pick<Fiche, "univers">, aujourdhui: string): Record<string, unknown> {
  const t: Tags = suivi.osm?.t ?? {};
  const p = suivi.tourisme?.p;
  return {
    horaires_texte: t.opening_hours ? null : encoreValable(p?.ouvertureenclair, aujourdhui),
    site_web: site(t.website ?? t["contact:website"] ?? (p && contact(p, "Site web (URL)"))),
    instagram: instagram(t["contact:instagram"]) ?? (p ? instagram(contact(p, "Instagram")) : null),
    telephone: propre(t.phone ?? t["contact:phone"] ?? (p && contact(p, "Téléphone"))),
    acces_fauteuil: t.wheelchair ? oui(t.wheelchair) : null,
    cuisine: t.cuisine?.split(";").map((c) => c.trim()) ?? [],
    vegetarien: vegetarien(t),
    ...(fiche.univers === undefined && {
      terrasse: oui(t.outdoor_seating),
      wifi: t.internet_access ? oui(t.internet_access) : null,
      happy_hours_osm: t.happy_hours ?? null,
    }),
  };
}

const OSM = "OpenStreetMap";
export const urlOsm = (ref: string) => `https://www.openstreetmap.org/${ref}`;
export const TOURISME = { nom: "ONLYLYON Tourisme", url: "https://data.grandlyon.com" };
export const PISCINES = {
  nom: "Métropole de Lyon",
  url: "https://data.grandlyon.com",
};

/** Hours of every source that gives some, in order of preference. */
export function candidats(suivi: Suivi, aujourdhui: string): Horaires[] {
  const { osm, tourisme, piscine, site: officiel } = suivi;
  const sortie: Horaires[] = [];
  const brut = normaliserOsm(osm?.t.opening_hours);
  if (osm && brut) {
    const du = osm.t["check_date:opening_hours"] ?? osm.t.check_date ?? osm.t["survey:date"] ?? null;
    sortie.push({ osm: brut, du, modifie: osm.modifie, source: { nom: OSM, url: urlOsm(osm.ref), date: du, lu_le: aujourdhui } });
  }
  const lu = lireHoraires(encoreValable(tourisme?.p.ouvertureenclair, aujourdhui), aujourdhui);
  if (tourisme && lu) {
    const du = tourisme.p.datemaj.slice(0, 10);
    sortie.push({ osm: lu, du, source: { ...TOURISME, date: du, lu_le: aujourdhui } });
  }
  if (piscine) sortie.push({ osm: piscine.horaires, du: piscine.date, source: { ...PISCINES, date: piscine.date, lu_le: aujourdhui } });
  // Beside another source, the site is compared with what is shown (maj.ts): a page read by a program does not replace it.
  if (officiel?.statut === "horaires" && officiel.horaires && officiel.url && !sortie.some((c) => lisible(c.osm, aujourdhui))) {
    sortie.push({
      osm: officiel.horaires,
      du: officiel.lu_le,
      source: { nom: new URL(officiel.url).hostname.replace(/^www\./, ""), url: officiel.url, date: null, lu_le: officiel.lu_le },
    });
  }
  return sortie;
}

/** The hours to show; words that are not hours ("sur rendez-vous") are kept as OpenStreetMap writes them. */
export function horaires(suivi: Suivi, aujourdhui: string): Choix | null {
  const tous = candidats(suivi, aujourdhui);
  return choisir(tous, aujourdhui) ?? (tous[0] ? { horaires: tous[0], aVerifier: false } : null);
}
