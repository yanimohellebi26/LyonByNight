import { getGuide } from "@/lib/data/guide";
import type { Lieu } from "@/types/guide";
import { ZONES, zoneOf } from "./line";

/**
 * A page needs this many places that say something: under that, it would show no more than
 * the ten neighbours at the bottom of the page of any place, and the filters of the explorer do as well.
 */
export const ENOUGH = 8;

/**
 * A record with a name and a position, and nothing else to read: no description, no hours, no way to
 * reach it, no photograph, no guide that names it. It stays on the map; no search engine is sent to it.
 */
export const isBare = (l: Lieu): boolean =>
  !(
    l.description ||
    l.ouvertures ||
    l.horaires_texte ||
    l.site_web ||
    l.instagram ||
    l.telephone ||
    l.photo ||
    l.visite ||
    l.tarif ||
    l.guides.length > 0
  );

export interface Kind {
  readonly genre: string;
  readonly total: number;
  /** Places in each zone that has a page of its own, in the order of ZONES. */
  readonly zones: readonly { readonly zone: string; readonly total: number }[];
}

let cache: ReadonlyMap<string, Kind> | null = null;

/** The kinds of places that have a page, those with the most places first. */
export function kinds(): ReadonlyMap<string, Kind> {
  if (cache) return cache;
  const byGenre = new Map<string, Lieu[]>();
  for (const lieu of getGuide()) {
    for (const genre of new Set(lieu.genres)) {
      const list = byGenre.get(genre);
      if (list) list.push(lieu);
      else byGenre.set(genre, [lieu]);
    }
  }
  const enough = (list: readonly Lieu[]) => list.filter((l) => !isBare(l)).length >= ENOUGH;
  cache = new Map(
    [...byGenre]
      .filter(([, list]) => enough(list))
      .sort((a, b) => b[1].length - a[1].length)
      .map(([genre, list]) => {
        const zones = ZONES.flatMap((zone) => {
          const inside = list.filter((l) => zoneOf(l) === zone);
          return enough(inside) ? [{ zone, total: inside.length }] : [];
        });
        return [genre, { genre, total: list.length, zones }];
      }),
  );
  return cache;
}

/** The page of a kind, in one zone or everywhere; null when there is none. */
export function kindPath(genre: string, zone: string | null = null): string | null {
  const kind = kinds().get(genre);
  if (!kind) return null;
  if (zone === null) return `/guide/${genre}`;
  return kind.zones.some((z) => z.zone === zone) ? `/guide/${genre}/${zone}` : null;
}
