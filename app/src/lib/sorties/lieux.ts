import { readFileSync } from "fs";
import { randomBytes } from "crypto";
import { getEventById } from "@/lib/data/events";
import { getLieuById } from "@/lib/data/lieux";
import { normalizeText } from "@/lib/search/keywords";
import { getDataFilePath } from "@/lib/utils/data-path";
import type { Coordonnees, Evenement } from "@/types";
import { GENRES } from "./genres";
import type { LieuInput } from "./schema";
import type { SortieLieu } from "./types";

/** What the two files of the guide have in common. */
interface Fiche {
  readonly id: string;
  readonly nom: string;
  readonly slug: string;
  readonly adresse: string | null;
  readonly arrondissement: string | null;
  readonly quartier?: string | null;
  readonly coordonnees: Coordonnees | null;
  readonly genre?: string;
  readonly genres?: readonly string[];
}

interface Entry {
  readonly fiche: Fiche;
  /** A bar or club, which has its page at /lieu/<slug> */
  readonly nuit: boolean;
  readonly genre: string;
  readonly name: string;
  readonly text: string;
}

export interface LieuTrouve extends SortieLieu {
  readonly genre: string;
}

/** Several sources only give the city: that is not a place to meet. */
export const isCityOnly = (nom: string): boolean => /^lyon$/i.test(nom.trim());

/** Letters and digits only: "Musée des Confluences, Lyon 2e" → "musee des confluences" */
const plain = (text: string) =>
  normalizeText(text.replace(/,\s*(Lyon|Villeurbanne)\b[^,]*$/i, ""))
    .replace(/[^a-z0-9]+/g, " ")
    .trim();

let index: { entries: Entry[]; byId: Map<string, Entry>; byName: Map<string, Entry> } | null = null;

function load() {
  if (index) return index;
  const read = (file: string) => JSON.parse(readFileSync(getDataFilePath(file), "utf-8")) as Fiche[];
  const toEntry = (nuit: boolean) => (fiche: Fiche): Entry => {
    const genre = fiche.genre ?? fiche.genres?.[0] ?? "bar";
    const labels = GENRES[genre];
    return {
      fiche,
      nuit,
      genre,
      name: plain(fiche.nom),
      text: plain([fiche.nom, fiche.adresse, fiche.quartier, labels?.fr, labels?.en, fiche.arrondissement].filter(Boolean).join(" ")),
    };
  };
  const entries = [...read("lieux.json").map(toEntry(true)), ...read("adresses.json").map(toEntry(false))];
  index = {
    entries,
    byId: new Map(entries.map((e) => [e.fiche.id, e])),
    // The first one wins: bars and clubs come before the other addresses.
    byName: new Map([...entries].reverse().map((e) => [e.name, e])),
  };
  return index;
}

/** The address as shown and sent to calendars; the district when there is nothing better. */
function addressOf({ adresse, arrondissement }: Fiche): string | null {
  if (adresse) return adresse;
  if (!arrondissement) return null;
  return /^\d/.test(arrondissement) ? `Lyon ${arrondissement}` : arrondissement;
}

async function toLieu({ fiche, nuit }: Entry): Promise<SortieLieu> {
  return {
    id: fiche.id,
    nom: fiche.nom,
    adresse: addressOf(fiche),
    coordonnees: fiche.coordonnees,
    slug: nuit && (await getLieuById(fiche.slug)) ? fiche.slug : null,
  };
}

/** Places of the guide whose name, street, district or kind holds every word of the search. */
export async function searchPlaces(query: string, limit = 7): Promise<LieuTrouve[]> {
  const words = plain(query.slice(0, 80)).split(" ").filter(Boolean);
  if (words.join("").length < 2) return [];
  const phrase = words.join(" ");
  const rank = ({ name }: Entry) =>
    name === phrase ? 0 : name.startsWith(phrase) ? 1 : ` ${name}`.includes(` ${phrase}`) ? 2 : name.includes(phrase) ? 3 : 4 + words.filter((w) => !name.includes(w)).length;
  const found = load()
    .entries.filter(({ text }) => words.every((w) => ` ${text}`.includes(w.length < 3 ? ` ${w}` : w)))
    .map((entry) => ({ entry, rank: rank(entry) }))
    .sort((a, b) => a.rank - b.rank || Number(b.entry.nuit) - Number(a.entry.nuit))
    .slice(0, limit);
  return Promise.all(found.map(async ({ entry }) => ({ ...(await toLieu(entry)), genre: entry.genre })));
}

const EVENT_PREFIX = "ev:";

/** Where an event takes place: the guide's own record when the name is the same, else the name alone. */
export async function placeOfEvent(event: Pick<Evenement, "id" | "lieu_id" | "lieu_nom">): Promise<SortieLieu | null> {
  const nom = event.lieu_nom?.trim();
  if (!nom || isCityOnly(nom)) return null;
  const { byId, byName } = load();
  const known = byId.get(event.lieu_id) ?? byName.get(plain(nom));
  if (known) return toLieu(known);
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
  const entry = load().byId.get(input.ref) ?? load().entries.find((e) => e.nuit && e.fiche.slug === input.ref);
  return entry ? toLieu(entry) : null;
}
