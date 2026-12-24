import { randomBytes } from "crypto";
import { getEventById, isAt } from "@/lib/data/events";
import { getGuide, getLieu } from "@/lib/data/guide";
import { placeLine } from "@/lib/guide/line";
import { finder } from "@/lib/guide/find";
import type { Evenement } from "@/types";
import type { Lieu } from "@/types/guide";
import { isCityName } from "./calendrier";
import type { LieuInput } from "./schema";
import type { SortieLieu } from "./types";

export interface LieuTrouve extends SortieLieu {
  readonly genre: string;
}

const toSortieLieu = (lieu: Lieu): SortieLieu => ({
  id: lieu.id,
  nom: lieu.nom,
  adresse: placeLine(lieu) || null,
  coordonnees: lieu.coordonnees,
  slug: lieu.slug,
});

/** The same place with the hours the guide has today. For what is sent to the page, not for what is saved. */
export function withHours<T extends SortieLieu>(lieu: T): T {
  const ouvertures = lieu.slug ? getLieu(lieu.slug)?.ouvertures : null;
  return ouvertures ? { ...lieu, ouvertures } : lieu;
}

/** Places of the guide that answer every word of the search, the name first. */
export async function searchPlaces(query: string, limit = 7): Promise<LieuTrouve[]> {
  const text = query.trim().slice(0, 80);
  if (text.length < 2) return [];
  const guide = getGuide();
  const { score } = finder(guide, text);
  return guide
    .map((lieu) => ({ lieu, score: score(lieu) }))
    .filter(({ score }) => score > 0)
    .sort((a, b) => b.score - a.score)
    .slice(0, limit)
    .map(({ lieu }) => ({ ...toSortieLieu(lieu), genre: lieu.genres[0] }));
}

const EVENT_PREFIX = "ev:";

/** Where an event takes place: the guide's own record when the name is the same, else the name alone. */
export async function placeOfEvent(event: Pick<Evenement, "id" | "lieu_id" | "lieu_nom">): Promise<SortieLieu | null> {
  const nom = event.lieu_nom?.trim();
  if (!nom || isCityName(nom)) return null;
  const known = getLieu(event.lieu_id) ?? getGuide().find((lieu) => isAt(event, lieu));
  if (known) return toSortieLieu(known);
  return { id: `${EVENT_PREFIX}${event.id}`, nom, adresse: null, coordonnees: null, slug: null };
}

/**
 * The place meant by a visitor's choice, or null when it does not exist.
 * `known` holds the places already in the outing, kept as they are.
 */
export async function resolveLieu(input: LieuInput, known: readonly SortieLieu[] = []): Promise<SortieLieu | null> {
  if ("nom" in input) {
    return {
      id: `x-${randomBytes(5).toString("hex")}`,
      nom: input.nom,
      adresse: input.adresse || null,
      coordonnees: null,
      slug: null,
    };
  }
  const kept = known.find((l) => l.id === input.ref);
  if (kept) return kept;
  if (input.ref.startsWith(EVENT_PREFIX)) {
    const event = await getEventById(input.ref.slice(EVENT_PREFIX.length));
    return event ? placeOfEvent(event) : null;
  }
  const lieu = getLieu(input.ref);
  return lieu && toSortieLieu(lieu);
}
