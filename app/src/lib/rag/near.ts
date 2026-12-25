import { readFileSync } from "fs";
import { join } from "path";
import { QUARTERS } from "@/lib/map/quarters";
import { normalizeText } from "@/lib/search/keywords";
import { metersBetween } from "@/lib/visite/zones";
import type { Coordonnees } from "@/types";

/** Somewhere to be close to: a metro stop, a whole line, a quarter, or places already named. */
export interface Near {
  readonly label: string;
  readonly points: readonly Coordonnees[];
  /** Further than that is a miss; without it, the closest only come first */
  readonly within?: number;
}

/** Ten minutes on foot, streets not being straight. */
const STOP_METERS = 700;
/** A quarter is wider than a stop. */
const QUARTER_METERS = 1200;

interface Stop {
  readonly name: string;
  /** Ways to say it, without accents nor dashes, the longest first */
  readonly said: readonly string[];
  readonly lines: readonly string[];
  readonly at: Coordonnees;
}

/** Also ordinary words, or streets somewhere else: only a stop when the request speaks of the metro. */
const AMBIGUOUS = new Set(["cuire", "republique", "sans souci", "minimes", "valmy"]);

const flat = (text: string) => normalizeText(text).replace(/[-—]+/g, " ").replace(/\s+/g, " ").trim();

let stops: readonly Stop[] | null = null;
function metro(): readonly Stop[] {
  if (stops) return stops;
  const { features } = JSON.parse(readFileSync(join(process.cwd(), "public", "metro.geojson"), "utf-8")) as {
    features: {
      properties: { name: string; lines: string };
      geometry: { type: string; coordinates: [number, number] };
    }[];
  };
  stops = features
    .filter((f) => f.geometry.type === "Point")
    .map(({ properties: { name, lines }, geometry }) => {
      // "Saxe - Gambetta" is said whole or by its first half; "Lumière" alone is a museum, not a stop.
      const [first] = name.split(/\s+-\s+|—/);
      const short = flat(first).replace(/^(?:gare|place)(?: de| d')? ?/, "");
      const said = [...new Set([flat(name), flat(first), short])].filter((s) => s.length > 3);
      return {
        name,
        said: said.sort((a, b) => b.length - a.length),
        lines: lines.split(" "),
        at: { lng: geometry.coordinates[0], lat: geometry.coordinates[1] },
      };
    });
  return stops;
}

/** Quarters that are neither a stop nor a part of one district only. */
const QUARTER_NAMES: readonly (readonly [ask: RegExp, id: string])[] = [
  [/\b(?:la )?doua\b/, "la-doua"],
  [/\bmontchat\b/, "montchat"],
  [/\b(?:la )?duchere\b/, "duchere"],
  [/\bpoint du jour\b/, "point-du-jour"],
];

const STATION = /\b(?:metros?|stations?|arrets?|subway|underground|tube|gare)\b/;
export const CLOSE =
  /\b(?:pres|proches?|a cote|pas (?:trop )?loin|a deux pas|a proximite|en face|autour|vers|du cote|a la sortie|near(?:by)?|close(?: (?:to|by))?|next to|around|not (?:too )?far)\b/;

/**
 * Reads a metro stop, a line or a small quarter out of a message, and gives back
 * the rest. `inArea` says whether the message already names a part of the city
 * the search filters by district: the stop then only puts the closest first,
 * unless the metro itself is named.
 */
export function readNear(text: string, inArea: boolean): { readonly near?: Near; readonly rest: string } {
  const said = text.replace(/[-—]+/g, " ").replace(/\s+/g, " ");
  const station = STATION.test(said);
  const without = (pattern: RegExp) => said.replace(pattern, " ").replace(/\b(?:metros?|stations?|arrets?|subway|gare|lignes?|line)\b/g, " ");

  const line = /\b(?:lignes?|line) ([abcd])\b(?: (?:du |de )?metro)?/.exec(said);
  if (line) {
    const name = line[1].toUpperCase();
    return {
      near: {
        label: `ligne ${name} du métro`,
        points: metro().filter((s) => s.lines.includes(name)).map((s) => s.at),
        within: STOP_METERS,
      },
      rest: without(new RegExp(line[0])),
    };
  }

  const found = metro()
    .flatMap((stop) => stop.said.map((name) => ({ stop, name })))
    .filter(({ name }) => new RegExp(`\\b${name}\\b`).test(said) && (station || !AMBIGUOUS.has(name)))
    .sort((a, b) => b.name.length - a.name.length)[0];
  if (found) {
    const { stop, name } = found;
    // "L'Hôtel de Ville se visite ?" is about the building.
    const there = station || CLOSE.test(said) || new RegExp(`\\b(?:a|au|aux|at|in|sur|de|du) (?:la |le |l')?(?:place |rue |gare )?(?:de )?${name}\\b`).test(said);
    if (there) {
      const hard = station || !inArea;
      return {
        near: { label: hard ? `métro ${stop.name}` : stop.name, points: [stop.at], ...(hard && { within: STOP_METERS }) },
        // The name of a part of the city is still read by the filter on districts.
        rest: hard ? without(new RegExp(`\\b${name}\\b`, "g")) : text,
      };
    }
  }

  for (const [ask, id] of QUARTER_NAMES) {
    if (!ask.test(said)) continue;
    const { nom, lat, lng } = QUARTERS.find((q) => q.id === id)!;
    return { near: { label: nom, points: [{ lat, lng }], within: QUARTER_METERS }, rest: said.replace(ask, " ") };
  }
  return { rest: text };
}

export const metersTo = (at: Coordonnees, { points }: Near): number => Math.min(...points.map((p) => metersBetween(p, at)));
