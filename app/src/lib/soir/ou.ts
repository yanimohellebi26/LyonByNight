import type { Coordonnees } from "@/types";
import type { Lieu } from "@/types/guide";
import { parsePoint } from "@/lib/guide/filters";
import { QUARTERS, type Quarter } from "@/lib/map/quarters";
import { haversineDistance } from "@/lib/utils/geo";
import { choisir } from "./soiree";

/** The quarters offered on the evening page, those with the most bars; any other id of QUARTERS works in the address. */
export const PROPOSES = [
  "guillotiere",
  "terreaux",
  "vieux-lyon",
  "croix-rousse",
  "pentes",
  "bellecour",
  "confluence",
  "part-dieu",
  "brotteaux",
  "jean-mace",
  "gerland",
  "vaise",
].map((id) => QUARTERS.find((q) => q.id === id)!) as readonly Quarter[];

/** Km: a quarter of an hour on foot. */
export const A_PIED = 1;
/** Km: beyond, a place is not "around" any more. */
const AU_PLUS = 3;

/** Where the visitor is: a quarter, or a point given by the phone. */
export interface Ou {
  readonly quartier: Quarter | null;
  readonly point: Coordonnees;
}

export function ouDe({ quartier, pres }: { readonly quartier?: unknown; readonly pres?: unknown }): Ou | null {
  const q = QUARTERS.find(({ id }) => id === quartier);
  if (q) return { quartier: q, point: { lat: q.lat, lng: q.lng } };
  const point = typeof pres === "string" ? parsePoint(pres) : null;
  return point && { quartier: null, point };
}

export const kmDe = (lieu: Pick<Lieu, "coordonnees">, { lat, lng }: Coordonnees): number =>
  haversineDistance(lat, lng, lieu.coordonnees.lat, lieu.coordonnees.lng);

/**
 * The choice of the day among the places within a walk, the nearest first.
 * Where there are too few, the nearest beyond complete it: the page gives their distance.
 */
export function choisirPres(
  lieux: readonly Lieu[],
  point: Coordonnees,
  date: string,
  nombre: number,
  poids: (lieu: Lieu) => number,
): readonly Lieu[] {
  const parKm = lieux
    .map((lieu) => ({ lieu, km: kmDe(lieu, point) }))
    .filter(({ km }) => km <= AU_PLUS)
    .sort((a, b) => a.km - b.km);
  const aPied = parKm.filter(({ km }) => km <= A_PIED).map(({ lieu }) => lieu);
  const choix = new Set(aPied.length > nombre ? choisir(aPied, date, nombre, poids) : parKm.slice(0, nombre).map((p) => p.lieu));
  return parKm.flatMap(({ lieu }) => (choix.has(lieu) ? [lieu] : []));
}
