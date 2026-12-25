import { DAY, rangesOfDay } from "./hours";
import { EMPTY, searchScore, textOf, words } from "./search";
import { STATION_RADIUS, STATIONS, stationIn, type Station } from "./stations";
import { quarterOf } from "@/lib/map/quarters";
import { CHEAP, CLUB, CUISINES, KINDS, THEMES } from "@/lib/rag/vocabulary";
import { normalizeText } from "@/lib/search/keywords";
import { haversineDistance } from "@/lib/utils/geo";
import type { Lieu } from "@/types/guide";

/**
 * The search of the guide. `searchScore` finds the words as they are written;
 * this adds what people mean by them ("boîte de nuit" is a club, "pas cher" a
 * known low price), then tries again without the typing mistakes when nothing answers.
 */

type Test = (lieu: Lieu) => boolean;
interface Meaning {
  /** On the text without accents; `g` so that every match is taken out */
  readonly ask: RegExp;
  readonly test: Test;
  /** A bar, a club or a restaurant: a table called "…Bar" is not one. A theatre filed under another kind still is. */
  readonly kind?: boolean;
  /** A way of speaking: its words found in a description say nothing. */
  readonly spoken?: boolean;
}

/** Euros: a pint or a cocktail at or under this is cheap in Lyon. */
const CHEAP_PINT = 6;
const CHEAP_COCKTAIL = 8;
const CHEAP_MEAL = 15;

const kind =
  (...genres: readonly string[]): Test =>
  (l) =>
    l.genres.some((g) => genres.includes(g));
/** One of these words, whole, in what the place says of itself. */
const says =
  (match: readonly string[]): Test =>
  (l) => {
    const { name, rest } = textOf(l);
    const text = `${name}${rest} `;
    return match.some((m) => text.includes(`${words(m)} `) || text.includes(`${words(m)}s `));
  };
const either =
  (...tests: readonly Test[]): Test =>
  (l) =>
    tests.some((t) => t(l));
const g = (pattern: RegExp) => new RegExp(pattern.source, "g");

const DAYS = [
  ["lundis?|mondays?", 0],
  ["mardis?|tuesdays?", 1],
  ["mercredis?|wednesdays?", 2],
  ["jeudis?|thursdays?", 3],
  ["vendredis?|fridays?", 4],
  ["samedis?|saturdays?", 5],
  ["dimanches?|sundays?", 6],
] as const;

/** Names of parts of the city, as typed, and the quarters of the map they stand for. */
const PARTS_OF_CITY: readonly (readonly [RegExp, readonly string[]])[] = [
  [/\b(?:vieux.lyon|old (?:lyon|town)|saint.jean|st.jean|saint.georges)\b/g, ["vieux-lyon"]],
  [/\bfourviere\b/g, ["fourviere"]],
  [/\bterreaux\b/g, ["terreaux"]],
  [/\bpentes(?: de la croix.rousse)?\b/g, ["pentes"]],
  [/\bcroix.rousse\b/g, ["croix-rousse", "pentes"]],
  [/\bpresqu.?ile\b/g, ["terreaux", "cordeliers", "bellecour", "perrache"]],
  [/\bcordeliers\b/g, ["cordeliers"]],
  [/\bbellecour\b/g, ["bellecour"]],
  [/\b(?:perrache|ainay)\b/g, ["perrache"]],
  [/\bconfluences?\b/g, ["confluence"]],
  [/\bguillotiere\b/g, ["guillotiere"]],
  [/\bjean.mace\b/g, ["jean-mace"]],
  [/\bgerland\b/g, ["gerland"]],
  [/\bbrotteaux\b/g, ["brotteaux"]],
  [/\bpart.dieu\b/g, ["part-dieu"]],
  [/\bmonplaisir\b/g, ["monplaisir"]],
  [/\bmontchat\b/g, ["montchat"]],
  [/\bvaise\b/g, ["vaise"]],
  [/\bcharpennes\b/g, ["charpennes"]],
  [/\b(?:la )?doua\b/g, ["la-doua"]],
  [/\bgratte.ciel\b/g, ["gratte-ciel"]],
];

/** Read in this order: each takes its words out of the text before the next one. */
const MEANINGS: readonly Meaning[] = [
  {
    ask: /\b(?:(?:boire|prendre) (?:un|des) (?:verres?|coups?|pots?)|(?:have|get|grab|go for) (?:a )?drinks?)\b/g,
    test: kind("bar", "pub"),
    spoken: true,
  },
  { ask: /\bhappy.?hours?\b/g, test: (l) => l.happy_hours_osm !== null },
  { ask: /\b(?:jeux? de societe|board ?games?)\b/g, test: either(kind("jeux"), says(["jeux de société", "board game"])) },
  // A free entry is not a low price.
  {
    ask: /\b(?:gratuite?s?|free(?: entry)?)\b/g,
    test: (l) => l.gratuit === true || l.visite?.tarif_plein_eur === 0,
  },
  {
    ask: new RegExp(`${CHEAP.source}|\\bpas cher\\b`, "g"),
    test: (l) =>
      (l.prix.pinte !== null && l.prix.pinte <= CHEAP_PINT) ||
      (l.prix.cocktail !== null && l.prix.cocktail <= CHEAP_COCKTAIL) ||
      (l.univers === "manger" && l.tarif_min !== null && l.tarif_min <= CHEAP_MEAL),
  },
  ...DAYS.map(([names, day]) => ({
    ask: new RegExp(`\\b(?:ouverte?s? |open )?(?:le |on )?(?:${names})\\b`, "g"),
    test: (l: Lieu) => l.ouvertures !== null && rangesOfDay(l.ouvertures, day).length > 0,
  })),
  {
    ask: /\b(?:ouverte?s? |open )?(?:tard|late|apres minuit|after midnight)\b/g,
    test: (l) => l.ouvertures?.some(([start, end]) => end >= (Math.floor(start / DAY) + 1) * DAY + 30) ?? false,
  },
  ...KINDS.map(([ask, genres]) => ({ ask, test: kind(...genres) })),
  { ask: /\bwi-?fi\b/g, test: (l) => l.wifi === true },
  { ask: /\b(?:restaurants?|restos?)\b/g, test: kind("restaurant", "bouchon", "vegetarien"), kind: true },
  { ask: g(CLUB), test: kind("club"), kind: true },
  { ask: /\b(?:bars?|pubs?)\b/g, test: kind("bar", "pub"), kind: true },
  { ask: /\b(?:etudiante?s?|students?|erasmus)\b/g, test: kind("etudiant") },
  { ask: /\b(?:lgbt\w*|gays?|queer|lesbien\w*|lesbian)\b/g, test: either(kind("lgbt"), says(["gay", "queer", "lgbt"])) },
  { ask: /\bterrasses?\b|\bterraces?\b/g, test: (l) => l.terrasse === true },
  { ask: /\b(?:shishas?|chichas?|narguiles?|hookahs?)\b/g, test: says(["shisha", "chicha", "narguilé", "hookah"]) },
  ...CUISINES.map(([ask, cuisine]) => ({ ask, test: (l: Lieu) => l.cuisine.some((c) => cuisine.includes(c)) })),
  ...PARTS_OF_CITY.map(([ask, quarters]) => ({
    ask,
    test: (l: Lieu) => quarters.includes(quarterOf(l.coordonnees).id),
  })),
  ...Object.values(THEMES).map(({ ask, match }) => ({ ask: g(ask), test: says(match) })),
];

interface Reading {
  readonly meanings: readonly { readonly words: string; readonly test: Test; readonly kind?: boolean }[];
  /** What no meaning explains: looked up as written */
  readonly rest: string;
  readonly spoken: boolean;
}

/** Words that join two others once a meaning is read. */
const LINKS = /\b(?:avec|with|pour|for|ouverte?s?|open|sans|qui|est|is|are|near|pres)\b/g;

function read(query: string): Reading {
  let rest = normalizeText(query).replace(/[^a-z0-9'-]+/g, " ");
  const meanings: { words: string; test: Test; kind?: boolean }[] = [];
  let bySpeech = false;
  for (const { ask, test, kind, spoken } of MEANINGS) {
    const found = rest.match(ask);
    if (!found) continue;
    bySpeech ||= spoken ?? false;
    meanings.push({ words: found.join(" "), test, kind });
    rest = rest.replace(ask, " ");
  }
  const left = meanings.length > 0 ? rest.replace(LINKS, " ") : rest;
  return { meanings, rest: words(left).split(" ").filter((w) => w && !EMPTY.test(w)).join(" "), spoken: bySpeech };
}

/** Every word typed is in the name. */
const inName = (lieu: Lieu, query: string) =>
  searchScore(lieu, query) > 2 * words(query).split(" ").filter((w) => w && !EMPTY.test(w)).length;

function score(lieu: Lieu, query: string, { meanings, rest, spoken }: Reading): number {
  const literal = spoken && !inName(lieu, query) ? 0 : searchScore(lieu, query);
  const { name } = textOf(lieu);
  // "Bar pas cher" asks for a bar: a name with that word is not enough, unless it was typed as it is.
  const typed = words(query);
  const called = typed.trim().includes(" ") && `${name} `.includes(`${typed} `);
  const other = !called && !rest && meanings.some((m) => m.kind && !m.test(lieu));
  if (other) return 0;
  // The words themselves come before what they may mean.
  if (literal > 0) return literal + 1;
  if (meanings.length === 0) return 0;
  if (rest && searchScore(lieu, rest) === 0) return 0;
  let total = 1;
  for (const m of meanings) {
    // The words of the name count more: "musée confluences" is one museum first.
    const named = name.includes(words(m.words));
    if (!named && !m.test(lieu)) return 0;
    if (named) total += 1;
  }
  return total;
}

/** Words of the meanings above, which no place may hold: "discothèque" has to be corrected too. */
const SPOKEN =
  "discotheque nightclub boite vegan vegetarien gratuit etudiant erasmus shisha chicha karaoke cocktail terrasse restaurant bibliotheque happy hour societe rooftop brunch pizza burger dimanche samedi vendredi musee piscine";

const vocabularies = new WeakMap<readonly Lieu[], ReadonlyMap<string, number>>();

/** Every word of the guide with the number of places that have it. */
function vocabularyOf(all: readonly Lieu[]) {
  let known = vocabularies.get(all);
  if (!known) {
    const counts = new Map<string, number>();
    for (const lieu of all) {
      const { name, kinds } = textOf(lieu);
      for (const w of new Set(`${name} ${kinds}`.split(" "))) if (w.length > 3) counts.set(w, (counts.get(w) ?? 0) + 1);
    }
    for (const { nom } of STATIONS)
      for (const w of words(nom).split(" ")) if (w.length > 3) counts.set(w, (counts.get(w) ?? 0) + 1);
    for (const w of SPOKEN.split(" ")) counts.set(w, (counts.get(w) ?? 0) + 50);
    known = counts;
    vocabularies.set(all, known);
  }
  return known;
}

/** Letters to change, add, drop or swap to go from one word to the other; stops counting past `max`. */
function distance(a: string, b: string, max: number): number {
  if (Math.abs(a.length - b.length) > max) return max + 1;
  let before: number[] = [];
  let last = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    const line = [i];
    for (let j = 1; j <= b.length; j++) {
      line[j] = Math.min(last[j] + 1, line[j - 1] + 1, last[j - 1] + Number(a[i - 1] !== b[j - 1]));
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) line[j] = Math.min(line[j], before[j - 2] + 1);
    }
    if (Math.min(...line) > max) return max + 1;
    [before, last] = [last, line];
  }
  return last[b.length];
}

/** The query with its unknown words replaced by the closest known ones; null when there is nothing to correct. */
function correct(all: readonly Lieu[], query: string): string | null {
  const known = vocabularyOf(all);
  const entries = [...known];
  let changed = false;
  const fixed = words(query)
    .trim()
    .split(" ")
    .map((word) => {
      if (word.length < 4 || known.has(word) || read(word).meanings.length > 0) return word;
      const max = word.length >= 8 ? 2 : 1;
      let best: { word: string; distance: number; count: number } | null = null;
      for (const [candidate, count] of entries) {
        // A mistake on the first letter is rare, and would bring in unrelated words.
        if (candidate[0] !== word[0]) continue;
        const d = distance(word, candidate, max);
        if (d > max) continue;
        if (!best || d < best.distance || (d === best.distance && count > best.count)) best = { word: candidate, distance: d, count };
      }
      if (!best) return word;
      changed = true;
      return best.word;
    });
  return changed ? fixed.join(" ") : null;
}

export interface Finder {
  /** 0 when the place does not answer the query */
  readonly score: (lieu: Lieu) => number;
  /** What was searched instead of the words typed, when they gave nothing */
  readonly corrected: string | null;
  /** The metro station the words name: the places are those around it, the nearest first */
  readonly station: Station | null;
}

/** Longer than any sensible search: the rest is not read. */
export const MAX_QUERY = 100;

/** The places around the station named, and those whose own name has every word typed. */
function aroundStation(query: string): Pick<Finder, "score" | "station"> | null {
  const found = stationIn(query);
  if (!found) return null;
  const { station, rest } = found;
  const others = words(rest).split(" ").filter((w) => w && !EMPTY.test(w)).join(" ");
  const reading = read(others);
  return {
    station,
    score: (lieu) => {
      const { lat, lng } = lieu.coordonnees;
      const near = haversineDistance(lat, lng, station.lat, station.lng) <= STATION_RADIUS;
      if (others && inName(lieu, query)) return 2;
      return near && (!others || score(lieu, others, reading) > 0) ? 1 : 0;
    },
  };
}

export function finder(all: readonly Lieu[], typed: string): Finder {
  const query = typed.trim().slice(0, MAX_QUERY);
  const make = (q: string): Pick<Finder, "score" | "station"> => {
    const around = aroundStation(q);
    if (around && all.some((l) => around.score(l) > 0)) return around;
    const reading = read(q);
    return { station: null, score: (lieu) => score(lieu, q, reading) };
  };
  const exact = make(query);
  if (all.some((l) => exact.score(l) > 0)) return { ...exact, corrected: null };
  const corrected = correct(all, query);
  if (corrected) {
    const close = make(corrected);
    if (all.some((l) => close.score(l) > 0)) return { ...close, corrected };
  }
  return { ...exact, corrected: null };
}
