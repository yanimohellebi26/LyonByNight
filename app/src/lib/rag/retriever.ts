import fr from "../../../messages/fr.json";
import { getGuide, getLieu } from "@/lib/data/guide";
import { isEve, isHoliday, rangesOfDay } from "@/lib/guide/hours";
import { clock, euros, placeLine, weekday, zoneName, zoneOf } from "@/lib/guide/line";
import { checkCriteria, neverKnown, type Miss } from "@/lib/rag/criteria";
import { CLOSE, metersTo, type Near } from "@/lib/rag/near";
import { parseConversation, readMessage, readWords, withoutKinds, type PlaceQuery, type Turn } from "@/lib/rag/query";
import { THEMES } from "@/lib/rag/vocabulary";
import { dayName, describeWhen, isShut, nowInLyon, stateOf, stateOn, type Now, type State, type When } from "@/lib/rag/when";
import { keywordPattern, normalizeText } from "@/lib/search/keywords";
import { addDays } from "@/lib/calendar/paris";
import { weekdayOf } from "@/lib/visite/calendar";
import type { Lieu, Ouverture } from "@/types/guide";

/** A constraint that had to be dropped to offer enough places */
export type Relaxed = "secteur" | "type de lieu" | "thème" | "horaire" | Miss;

export interface RetrievedLieu {
  readonly lieu: Lieu;
  /** Constraints this place does not meet; empty when it meets them all */
  readonly misses: readonly Relaxed[];
  /** Criteria the record says nothing about: neither met nor missed */
  readonly unknown: readonly string[];
  /** Whether it is open when asked for; absent when no day and no time was named */
  readonly state?: State;
}

export interface Retrieval {
  readonly query: PlaceQuery;
  readonly now: Now;
  /** Places meeting every constraint first, then the near misses */
  readonly results: readonly RetrievedLieu[];
  /** Words of the last message that no place given answers */
  readonly unread: readonly string[];
  /** The places are those the message speaks of, not the result of a search */
  readonly about?: "nommé" | "cité";
  /** Nothing precise was asked: ideas, of different kinds */
  readonly vague?: boolean;
}

/** Below this number of exact matches, near misses are added (and labelled) */
const ENOUGH = 3;

const GENRES: Record<string, string> = fr.genres;
const CUISINES: Record<string, string> = fr.cuisine;
const genreNames = (l: Lieu) => l.genres.map((g) => GENRES[g] ?? g);
const cuisineNames = (l: Lieu) => l.cuisine.map((c) => CUISINES[c] ?? c);

const THEME_PATTERNS = new Map(Object.entries(THEMES).map(([name, { match }]) => [name, match.map(keywordPattern)]));

interface Text {
  readonly name: string;
  /** What the place is said to be, field by field */
  readonly own: readonly string[];
  readonly rest: string;
  /** The name without its article, to look up in the message; null when it would name too many things */
  readonly called: RegExp | null;
  readonly nameWords: readonly string[];
}

const texts = new WeakMap<Lieu, Text>();
let namesakes: Map<string, number> | null = null;

const ARTICLE = /^(?:le |la |les |l'|the )/;
/** Written as a word of its own, with its article when that is all that makes it a name: "le sucre", "la station" */
const asWritten = (name: string) => new RegExp(`(?<![a-z0-9])${name.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}(?![a-z0-9])`);

/** In how many records each word is: a name made of one common word names nothing. */
let frequency: Map<string, number> | null = null;
const RARE = 12;
function isRare(word: string): boolean {
  if (!frequency) {
    frequency = new Map();
    for (const l of getGuide()) {
      const said = new Set(normalizeText(`${l.nom} ${l.description ?? ""}`).split(/[^a-z0-9]+/));
      for (const w of said) frequency.set(w, (frequency.get(w) ?? 0) + 1);
    }
  }
  return (frequency.get(word) ?? 0) <= RARE;
}

function textOf(lieu: Lieu): Text {
  let text = texts.get(lieu);
  if (!text) {
    if (!namesakes) {
      namesakes = new Map();
      for (const l of getGuide()) {
        const key = normalizeText(l.nom);
        namesakes.set(key, (namesakes.get(key) ?? 0) + 1);
      }
    }
    const name = normalizeText(lieu.nom);
    // "Terrain de basket" is on seventy records: it names none of them.
    const left = withoutKinds(name)
      .split(/[^a-z0-9]+/)
      .filter((w) => w.length > 3);
    const nameWords = [...new Set(readWords(lieu.nom))];
    text = {
      name,
      own: [lieu.nom, ...genreNames(lieu), ...lieu.musique, ...lieu.ambiance, lieu.terrasse ? "terrasse" : ""]
        .filter(Boolean)
        .map(normalizeText)
        // Neither is a place to watch a match.
        .filter((field) => !/^(?:baby.?foot|e-?sports?)$/.test(field)),
      rest: normalizeText([lieu.quartier, lieu.description, ...cuisineNames(lieu)].filter(Boolean).join(" | ")),
      called:
        left.length > 0 && name.includes(" ") && (namesakes.get(name) ?? 0) <= 2
          ? name.replace(ARTICLE, "").includes(" ")
            ? asWritten(name.replace(ARTICLE, ""))
            : nameWords.length > 0 && isRare(left[0])
              ? asWritten(name)
              : null
          : null,
      nameWords,
    };
    texts.set(lieu, text);
  }
  return text;
}

/** A terrace has its own field, which can be unknown. */
const hasTheme = (lieu: Lieu, theme: string): 0 | 1 | 2 => {
  const { own, rest } = textOf(lieu);
  const patterns = THEME_PATTERNS.get(theme) ?? [];
  if (patterns.some((p) => own.some((field) => p.test(field)))) return 2;
  return patterns.some((p) => p.test(rest)) ? 1 : 0;
};

interface Themes {
  /** 2 for each theme the place names itself, 1 when only its description does */
  readonly score: number;
  readonly met: boolean;
  readonly unknown: readonly string[];
}

function themesOf(lieu: Lieu, { themes, anyTheme }: PlaceQuery): Themes {
  const scores = themes.map((name) => hasTheme(lieu, name));
  const score = scores.reduce<number>((a, b) => a + b, 0);
  if (themes.length === 0) return { score, met: true, unknown: [] };
  if (anyTheme && score > 0) return { score, met: true, unknown: [] };
  const missing = themes.filter((_, i) => scores[i] === 0);
  const unknown = missing.filter((name) => name === "terrasse" && lieu.terrasse === null && ["sortir", "manger"].includes(lieu.univers));
  return { score, met: missing.length === unknown.length, unknown };
}

/** Words outside the known themes: mostly names, sometimes a feature */
function wordScore(lieu: Lieu, words: readonly { readonly pattern: RegExp }[]): number {
  if (words.length === 0) return 0;
  const { name, own, rest } = textOf(lieu);
  let score = 0;
  let inName = 0;
  for (const { pattern } of words) {
    if (pattern.test(name)) inName++;
    else if (pattern.test(rest) || own.some((field) => pattern.test(field))) score += 1;
  }
  // The whole request is in the name: this is the place they mean.
  return score + inName * 3 + (inName === words.length ? 5 : 0);
}

/**
 * Is this place named by the words left in the request? "Le Petit Salon" is,
 * when both are there, in any order. A name of one word, as "Table de
 * ping-pong" once its kind is taken out, needs more than "une grande table".
 */
function isNamed(lieu: Lieu, words: readonly string[]): boolean {
  const { name, nameWords } = textOf(lieu);
  if (nameWords.length === 1) return words.length === 1 && words[0] === nameWords[0] && name.replace(ARTICLE, "") === words[0];
  return nameWords.length > 0 && nameWords.every((w) => words.includes(w));
}

/** Somewhere to sit and eat: a market or a bakery only when asked for. */
const EATING = new Set(["restaurant", "bouchon", "restauration-rapide", "cafe", "cafe-wifi", "vegetarien"]);

function isKind(lieu: Lieu, { type, genres, univers, cuisine }: PlaceQuery): boolean {
  const club = lieu.genres.includes("club");
  return (
    (!type || (lieu.univers === "sortir" && club === (type === "club"))) &&
    (!genres || genres.some((g) => lieu.genres.includes(g))) &&
    (!univers || univers.includes(lieu.univers)) &&
    (!univers?.includes("manger") || lieu.univers !== "manger" || lieu.genres.some((g) => EATING.has(g))) &&
    (!cuisine || cuisine.some((c) => lieu.cuisine.includes(c)))
  );
}

function missesOf(lieu: Lieu, query: PlaceQuery, themes: Themes, near: Near | undefined): Relaxed[] {
  const misses: Relaxed[] = [];
  if (!isKind(lieu, query)) misses.push("type de lieu");
  const zone = query.arrondissements && !query.arrondissements.includes(zoneOf(lieu) ?? "");
  if (zone || (near?.within && metersTo(lieu.coordonnees, near) > near.within)) misses.push("secteur");
  if (!themes.met) misses.push("thème");
  return misses;
}

/** What the visitor refused is not a near miss: it is left out. */
function isRefused(lieu: Lieu, { excluded, seen }: PlaceQuery): boolean {
  if (seen?.includes(lieu.id)) return true;
  const { types, genres, cuisine, themes, arrondissements } = excluded;
  const club = lieu.genres.includes("club");
  return (
    types.some((t) => lieu.univers === "sortir" && club === (t === "club")) ||
    genres.some((g) => lieu.genres.includes(g)) ||
    cuisine.some((c) => lieu.cuisine.includes(c)) ||
    arrondissements.includes(zoneOf(lieu) ?? "") ||
    themes.some((name) => hasTheme(lieu, name) > 0)
  );
}

/** What is given up first when too few places match */
const COST: Record<Relaxed, number> = {
  secteur: 1,
  horaire: 1.5,
  prix: 1.5,
  gratuit: 1.5,
  "happy hour": 1.5,
  "type de lieu": 2,
  "accès fauteuil": 3,
  "à l'abri": 3,
  thème: 4,
};
/** What the guide does not know comes after what it knows, and before any miss. */
const COST_UNKNOWN = 0.5;
/** Hours to check come after hours that are sure. */
const COST_CHECK = 0.2;

/** Nor does one recommend first a place whose company is given as closed. */
const COST_CLOSURE = 0.5;

/** Requests for ideas, that name nothing */
const VAGUE =
  /\b(?:ennui\w*|surpren\w*|surprises?|bored|(?:que|quoi|on) (?:faire|fait|visiter|voir)|fait quoi|quoi de (?:beau|neuf|prevu)|les bails|(?:une|des|any|some) (?:idees?|ideas?)|what(?:'s| is)? (?:to do|fun|good|on|up)|things to do|conseill\w*|recommand\w*|recommend\w*|suggest\w*|propose\w*|n'importe quoi|au hasard|endroits?|sympa|cool|fun|spots?|sorties?)\b/;
const EVENING = /\b(?:sortir|soirees?|soir|tonight|verre|boire|drink|go out|night out|bails|teuf)\b/;

/** One place of each part of the guide in turn, best first */
function varied<T extends { readonly lieu: Lieu }>(sorted: readonly T[], limit: number): T[] {
  const parts = new Map<string, T[]>();
  for (const s of sorted) parts.set(s.lieu.univers, [...(parts.get(s.lieu.univers) ?? []), s]);
  const lists = ["patrimoine", "sortir", "nature", "culture", "manger", "loisirs"].map((u) => parts.get(u) ?? []);
  return Array.from({ length: limit }, (_, i) => lists.flatMap((l) => l.slice(i, i + 1))).flat().slice(0, limit);
}

export interface SearchOptions {
  readonly limit?: number;
  readonly now?: Now;
}

/** Every place of the guide with what it misses, best first; `message` is the last one, for the places it names. */
function rank(query: PlaceQuery, near: Near | undefined, isMeant: (lieu: Lieu) => boolean, now: Now) {
  const { when, criteria } = query;
  const words = query.words.map((word) => ({ pattern: keywordPattern(word) }));
  return getGuide()
    .filter((lieu) => isMeant(lieu) || !isRefused(lieu, query))
    .map((lieu) => {
      const themes = themesOf(lieu, query);
      const found = wordScore(lieu, words);
      const named = isMeant(lieu);
      const known = checkCriteria(lieu, criteria, now.date);
      // Asking about a place by name overrides the filters of earlier messages.
      const misses: Relaxed[] = named ? [] : [...missesOf(lieu, query, themes, near), ...known.misses];
      const unknown = named ? [] : [...themes.unknown, ...known.unknown];
      const state = when ? stateOf(lieu, when, now) : isShut(lieu, now) ? "closed" : undefined;
      if (state === "closed") misses.push("horaire");
      const doubt = (state === "unknown" ? COST_UNKNOWN : state === "check" ? COST_CHECK : 0) + (lieu.fermeture_signalee ? COST_CLOSURE : 0);
      return {
        lieu,
        misses,
        unknown,
        state,
        named,
        found,
        // The place they ask about stays first, even closed: that is the answer.
        cost: named ? 0 : misses.reduce((sum, m) => sum + COST[m], doubt + unknown.length * COST_UNKNOWN),
        score:
          (named ? 100 : 0) +
          themes.score * 3 +
          found +
          Math.min(lieu.guides.length, 5) * 0.6 +
          (lieu.visite ? 4 - lieu.visite.priorite : 0) -
          (near ? metersTo(lieu.coordonnees, near) / (near.within ? 250 : 400) : 0) +
          known.saving * 3,
      };
    })
    .sort((a, b) => a.cost - b.cost || b.score - a.score);
}
type Ranked = ReturnType<typeof rank>[number];

export const isSure = (s: Pick<RetrievedLieu, "misses" | "unknown" | "state">) => s.misses.length === 0 && s.unknown.length === 0 && s.state !== "unknown";

const toResult = ({ lieu, misses, unknown, state }: Ranked): RetrievedLieu => ({ lieu, misses, unknown, ...(state && { state }) });

/** What a request without a kind of place is about, by what else it says. */
function widen(query: PlaceQuery, said: string): PlaceQuery {
  if (query.type || query.genres || query.univers || query.cuisine || query.themes.length > 0) return query;
  const { wishes, indoor } = query.criteria;
  if (wishes.includes("adapté aux enfants")) return { ...query, univers: ["nature", "culture", "loisirs", "sport", "patrimoine"] };
  if (indoor) return { ...query, univers: ["culture", "loisirs", "sport"] };
  return EVENING.test(said) ? { ...query, univers: ["sortir"] } : query;
}

const placesOf = (ids: readonly string[] = []): readonly Lieu[] => ids.flatMap((id) => getLieu(id) ?? []);

/** The places a query finds, whatever was said to get there: the exact ones, completed by the nearest misses. */
export function searchPlaces(query: PlaceQuery, { limit = 10, now = nowInLyon() }: SearchOptions = {}): readonly RetrievedLieu[] {
  const scored = rank(query, query.near, () => false, now);
  return keep(scored, limit).map(toResult);
}

function keep(scored: readonly Ranked[], limit: number): readonly Ranked[] {
  const sure = scored.filter(isSure);
  const named = scored.filter((s) => s.named && !isSure(s));
  const kept = sure.length >= ENOUGH ? [...named, ...sure].slice(0, limit) : scored.slice(0, ENOUGH);
  // A closed place is only worth naming when nothing else is left, or when they asked about it.
  const useful = kept.filter((s) => s.named || s.state !== "closed");
  return useful.length > 0 ? useful : kept;
}

/**
 * Places for the conversation so far (the visitor's messages, oldest first, with
 * the ids each answer gave), over the whole guide. Kind, zone, theme, time and
 * criteria are filters. When fewer than 3 places are sure to meet them all, the
 * nearest ones complete the list, each with what it misses or does not say.
 */
export async function retrieveLieux(messages: readonly (string | Turn)[], { limit = 10, now = nowInLyon() }: SearchOptions = {}): Promise<Retrieval> {
  const read = parseConversation(messages, now);
  const message = messages[messages.length - 1] ?? "";
  const said = normalizeText(typeof message === "string" ? message : message.text);
  const heard = readMessage(said, now);
  const answer = (found: readonly Ranked[], more: Partial<Retrieval> = {}): Retrieval => ({
    query: read,
    now,
    results: found.map(toResult),
    unread: [],
    ...more,
  });

  // "Le deuxième est ouvert ?": that place, and no other.
  const about = placesOf(read.about);
  if (about.length > 0) {
    const ranked = rank({ ...read, criteria: { cheap: false, wishes: [] } }, undefined, (l) => about.includes(l), now);
    return answer(about.map((l) => ranked.find((s) => s.lieu === l)!), { about: "cité", unread: heard.words });
  }

  // With a stop of the metro named, "Hôtel de Ville" is not the monument.
  const text = heard.near?.within ? heard.words.join(" ") : heard.text;
  const written = getGuide().filter((lieu) => textOf(lieu).called?.test(text));
  // "Le Ninkasi Gerland" is that one, not the others.
  const named = written.length > 0 ? written : getGuide().filter((lieu) => isNamed(lieu, heard.words));
  const cited = typeof message === "string" ? [] : placesOf(message.cited);
  // "Et le Fantôme ?" after an answer that gave Le Fantôme de l'Opéra
  if (named.length === 0) named.push(...cited.filter((l) => textOf(l).nameWords.some((w) => w.length > 3 && heard.words.includes(w))));
  // "Le Musée des Confluences est ouvert ?" does not ask for a museum: the word belongs to the name.
  const besides = named.reduce((left, l) => left.replace(textOf(l).called ?? "", " "), heard.text);
  const other = named.length > 0 ? readMessage(besides, now) : heard;
  const kind = Boolean(other.type || other.genres || other.univers || other.cuisine);

  // "Un bar près du Sucre", "un bar à côté" after a restaurant: next to these places.
  const beside = kind && named.length > 0 && CLOSE.test(heard.text) ? named : placesOf(read.around);
  const query: PlaceQuery =
    beside.length > 0
      ? { ...read, words: [], near: { label: beside.map((l) => l.nom).join(" ou "), points: beside.map((l) => l.coordonnees), within: 700 } }
      : read;
  const meant = beside.length > 0 ? [] : named;

  const { when, criteria } = query;
  const constrained = Boolean(
    query.type || query.genres || query.univers || query.cuisine || query.arrondissements || query.near || query.themes.length ||
      criteria.max || criteria.cheap || criteria.free || criteria.access || criteria.happyHour || criteria.indoor || criteria.wishes.length
  );
  // "Is it safe to walk in Guillotière?", "météo demain": no address answers that.
  if (criteria.wishes.some((w) => w === "sécurité" || w === "météo") && !heard.type && !heard.genres && !heard.univers?.includes("manger") && meant.length === 0) {
    // Without the park read in "walk": the model would say it found none.
    return { ...answer([]), query: { ...query, univers: undefined, near: undefined } };
  }
  const asked = constrained ? widen(query, said) : query;
  const scored = rank(asked, query.near, (l) => meant.includes(l), now);

  // Asked about by its name, and nothing else: the others are no answer.
  if (meant.length > 0 && !(kind && constrained)) {
    return { ...answer(scored.filter((s) => s.named).slice(0, ENOUGH)), query, about: "nommé", unread: [] };
  }

  if (!constrained) {
    // Only words the search does not know: a place has to hold at least half of them.
    const count = query.words.length;
    const holding = scored.filter((s) => count > 0 && s.cost < 1 && wordsIn(s.lieu, query.words) * 2 >= count);
    if (holding.length > 0 && !VAGUE.test(said)) {
      const kept = holding.sort((a, b) => b.score - a.score).slice(0, limit);
      return { ...answer(kept), query, unread: unreadOf(query.words, kept) };
    }
    // Nothing understood. "Je veux sortir ce soir" is a request for the evening all the same.
    const evening = EVENING.test(said);
    if (!evening && !when && !VAGUE.test(said)) return answer([], { unread: query.words });
    const free = scored.filter((s) => (when ? isSure(s) : s.misses.length === 0));
    const kept = evening ? free.filter((s) => s.lieu.univers === "sortir").slice(0, limit) : varied(free, limit);
    return { ...answer(kept), query, vague: true, unread: unreadOf(query.words, kept) };
  }
  // A free day out or a rainy one: not ten museums.
  const open = !asked.type && !asked.genres && !asked.cuisine && asked.themes.length === 0 && (asked.univers?.length ?? 9) > 2;
  const sure = scored.filter((s) => isSure(s) && s.state !== "closed");
  const kept = open && sure.length >= ENOUGH && meant.length === 0 ? varied(sure, limit) : keep(scored, limit);
  return { ...answer(kept), query: asked, unread: unreadOf(query.words, kept) };
}

const wordsIn = (lieu: Lieu, words: readonly string[]): number => words.filter((w) => wordScore(lieu, [{ pattern: keywordPattern(w) }]) > 0).length;

/** Words of the request that none of the places given holds */
const unreadOf = (words: readonly string[], given: readonly Ranked[]): readonly string[] =>
  words.filter((w) => !given.slice(0, ENOUGH).some((s) => wordsIn(s.lieu, [w]) > 0));

function describeCriteria({ max, cheap, free, access, happyHour, indoor, wifi, student, wishes }: PlaceQuery["criteria"]): (string | undefined | false)[] {
  return [
    max && `prix : ${euros(max.eur, "fr")} au plus ${max.pint ? "la pinte" : "par personne"}`,
    cheap && !max && "petit prix",
    free && "gratuit",
    access && "accès en fauteuil roulant",
    happyHour && "happy hour",
    indoor && "à l'abri",
    wifi && "Wi-Fi",
    student && "tarif étudiant",
    ...wishes,
  ];
}

const describeExcluded = ({ types, genres, cuisine, themes, arrondissements }: PlaceQuery["excluded"]): string[] =>
  [...new Set([...types, ...genres.map((g) => GENRES[g]), ...cuisine.map((c) => CUISINES[c] ?? c), ...themes, ...arrondissements.map(zoneName)])].map(
    (name) => `sans ${name}`
  );

/** One line telling the model which filters were read from the conversation */
export function describeQuery(query: PlaceQuery): string {
  const univers: Record<string, string> = fr.univers;
  const parts = [
    query.type && `type : ${query.type}`,
    query.genres && `type : ${query.genres.map((g) => GENRES[g]).join(" ou ")}`,
    query.univers && `rubrique : ${query.univers.map((u) => univers[u]).join(" ou ")}`,
    query.cuisine && `cuisine : ${query.cuisine.map((c) => CUISINES[c] ?? c).join(" ou ")}`,
    query.arrondissements && `secteur : ${query.arrondissements.map(zoneName).join(" ou ")}`,
    query.themes.length > 0 && `thème : ${query.themes.join(query.anyTheme ? " ou " : ", ")}`,
    query.near && `près de : ${query.near.label}${query.near.within ? ` (${query.near.within} m au plus)` : ""}`,
    ...describeCriteria(query.criteria),
    ...describeExcluded(query.excluded),
    query.when && `quand : ${describeWhen(query.when)}`,
  ].filter(Boolean);
  return parts.length > 0 ? parts.join(" ; ") : "aucun";
}

function priceText({ univers, tarif, gratuit, tarif_min, tarif_max, visite, happy_hours_osm }: Lieu): string | null {
  const happy = tarif?.happy_hours
    ?.map((h) => `happy hour de ${h.de} à ${h.a}${h.jours ? ` (${h.jours.map((d) => weekday(d - 1, "fr")).join(", ")})` : ""}${h.pinte ? `, pinte ${euros(h.pinte, "fr")}` : ""}`)
    .join(" ; ");
  if (tarif) return [tarif.pinte && `pinte ${euros(tarif.pinte, "fr")}`, happy, `relevé le ${tarif.releve_le}`].filter(Boolean).join(", ");
  if (happy_hours_osm) return `happy hour : ${happy_hours_osm}`;
  // One does not eat for nothing in a market hall that is free to enter.
  if (gratuit && univers !== "manger") return "gratuit";
  const student = visite?.tarif_etudiant_eur;
  if (visite?.tarif_plein_eur) {
    return `plein ${euros(visite.tarif_plein_eur, "fr")}${student !== null && student !== undefined ? `, étudiant ${student === 0 ? "gratuit" : euros(student, "fr")}` : ""}${visite.note_tarif ? ` (${visite.note_tarif})` : ""}`;
  }
  const fees = [tarif_min, tarif_max].filter((n): n is number => n !== null).sort((a, b) => a - b);
  return fees.length > 0 ? `${univers === "manger" ? "plats ou menus" : "tarif"} ${[...new Set(fees)].map((n) => euros(n, "fr")).join(" à ")}` : null;
}

const ranges = (hours: readonly Ouverture[]): string =>
  hours.map(([a, b]) => (b - a >= 1440 ? "toute la journée" : `${clock(a, "fr")} à ${clock(b, "fr")}`)).join(", ");

/** "lundi fermé, mardi 12 h à 14 h…" */
const weekText = (hours: readonly Ouverture[]): string =>
  [0, 1, 2, 3, 4, 5, 6].map((d) => `${weekday(d, "fr")} ${ranges(rangesOfDay(hours, d)) || "fermé"}`).join(" ; ");

/** The hours that answer the question, with a word that says open, closed or not known. */
function hoursText(lieu: Lieu, { when }: PlaceQuery, now: Now): string {
  const { ouvertures } = lieu;
  // No day named: today, and the week in case the question is about the hours themselves.
  if (!when) {
    // The whole of today: what has just closed is not "closed" for someone who names no day.
    const state = stateOn(lieu, {}, now.date, { ...now, minute: 0 });
    if (!ouvertures) return state === "closed" ? `FERMÉ ${dayName(now.date)}` : "NON CONNUS";
    const hours = ranges(rangesOfDay(ouvertures, weekdayOf(now.date)));
    const today =
      state === "closed" ? "FERMÉ" : state === "check" ? `À VÉRIFIER${doubt(lieu, now.date)}, horaires habituels ${hours}` : hours;
    return `aujourd'hui ${today} (semaine ordinaire : ${weekText(ouvertures)})`;
  }
  if (!when.dates) return ouvertures ? `${lieu.horaires_a_verifier ? `À VÉRIFIER${disputed(lieu)}, ` : ""}semaine ordinaire : ${weekText(ouvertures)}` : "NON CONNUS";
  return when.dates.map((date) => dayText(lieu, when, date, now)).join(" ; ");
}

/** Why hours have to be checked, when the name of the day does not say it */
const disputed = (lieu: Lieu): string => (lieu.horaires_site ? " (le site du lieu donne d'autres horaires)" : " (sources qui se contredisent)");
const doubt = (lieu: Lieu, date: string): string => (isHoliday(date) ? " (jour férié)" : isEve(date) ? " (veille de fête)" : disputed(lieu));

function dayText(lieu: Lieu, when: When, date: string, now: Now): string {
  const day = when.weekly ? `le ${weekday(weekdayOf(date), "fr")}` : dayName(date);
  const hours = lieu.ouvertures ? ranges(rangesOfDay(lieu.ouvertures, weekdayOf(date))) : "";
  const allDay = stateOn(lieu, { weekly: when.weekly }, date, { ...now, minute: 0 }) === "closed";
  switch (stateOn(lieu, when, date, now)) {
    case "open":
      return `OUVERT ${day}, ${hours || "depuis la veille"}`;
    case "check":
      return `À VÉRIFIER ${isHoliday(date) || isEve(date) ? day : day + doubt(lieu, date)}, horaires habituels ${hours || "depuis la veille"}`;
    case "closed":
      return `FERMÉ ${day}${hours && !allDay ? ` à ce moment-là (${hours})` : ""}`;
    case "unknown":
      return `NON CONNUS ${day}`;
  }
}

/** One place for the model: what the guide knows, on one line */
export function formatLieu(l: Lieu, query: PlaceQuery, now: Now): string {
  const price = priceText(l);
  const parts = [
    [...genreNames(l), ...cuisineNames(l)].join(", "),
    placeLine(l),
    price && `Prix : ${price}`,
    query.near && `à ${Math.round(metersTo(l.coordonnees, query.near) / 50) * 50} m à vol d'oiseau de ${query.near.label}`,
    l.visite?.reservation && `Réservation : ${l.visite.reservation}`,
    // Nobody checked it: only worth a word when the music is what they ask for.
    l.musique.length > 0 &&
      (!l.non_verifie.includes("musique") || query.themes.some((t) => THEMES[t]?.match.some((m) => l.musique.join(" ").toLowerCase().includes(m)))) &&
      `Musique : ${l.musique.join(", ")}${l.non_verifie.includes("musique") ? " (non vérifiée)" : ""}`,
    l.ambiance.length > 0 && `Ambiance : ${l.ambiance.join(", ")}`,
    [l.terrasse && "terrasse", l.wifi && "Wi-Fi", l.acces_fauteuil && "accès fauteuil"].filter(Boolean).join(", "),
    l.guides.length > 0 && `Cité par : ${l.guides.map((g) => g.nom).join(", ")}`,
    `Horaires : ${hoursText(l, query, now)}`,
    l.fermeture_signalee && `FERMETURE SIGNALÉE par le registre des entreprises le ${l.fermeture_signalee.date}, non confirmée`,
    l.visite?.pourquoi.fr ?? l.description?.slice(0, 200),
  ].filter(Boolean);
  return `• [id:${l.id}] **${l.nom}** | ${parts.join(" | ")}`;
}

/** The hours are those of the week they were read: further away, they may have changed. */
const FAR_DAYS = 30;

/** What the model must own up to: words not understood, wishes no record answers. */
export function doubtsOf({ query, unread, about }: Retrieval): string[] {
  const never = neverKnown(query.criteria);
  return [
    never.length > 0 && `⚠ Le guide ne dit rien de ceci, pour aucun lieu : ${never.join(", ")}. Dis-le en une phrase, sans rien supposer.`,
    unread.length > 0 &&
      `⚠ Mots de la demande que la recherche n'a pas utilisés : ${unread.join(", ")}. Si l'un d'eux est une condition, dis que tu ne peux pas la vérifier${about ? "" : " et que les lieux ci-dessous n'en tiennent pas compte"}.`,
  ].filter((line) => line !== false);
}

/** Context text for the LLM prompt: the date, the filters read, exact matches, then what is uncertain or misses */
export function formatRetrievalForContext(retrieval: Retrieval): string {
  const { query, results, now, about, vague } = retrieval;
  const exact = results.filter(isSure);
  const unknown = results.filter((r) => r.misses.length === 0 && !isSure(r));
  const near = results.filter((r) => r.misses.length > 0);
  const line = (r: RetrievedLieu) => formatLieu(r.lieu, query, now) + (r.unknown.length > 0 ? ` | NON PRÉCISÉ : ${r.unknown.join(", ")}` : "");
  const lines = [
    `Date et heure à Lyon : ${dayName(now.date)}, ${clock(now.minute, "fr")}`,
    `Critères compris dans la conversation : ${describeQuery(query)}`,
    ...doubtsOf(retrieval),
    query.criteria.max && !query.criteria.max.pint
      ? "Les prix connus sont ceux d'une pinte, d'un plat, d'un menu ou d'une entrée, pas le total d'une sortie : ne calcule pas de total."
      : "",
  ].filter(Boolean);
  if (query.when?.dates?.some((d) => d > addDays(now.date, FAR_DAYS)))
    lines.push("⚠ Date lointaine : les horaires connus sont ceux du moment, dis qu'ils peuvent changer d'ici là.");

  if (about) {
    lines.push(
      results.length > 1 && about === "cité"
        ? "Lieux cités dans la réponse précédente, dont parle la question. Réponds sur eux seuls ; si la question n'en vise qu'un sans dire lequel, réponds pour chacun :"
        : "Lieu dont parle la question. Réponds sur lui seul :",
      ...results.map((r) => line(r))
    );
    return lines.join("\n");
  }

  if (exact.length > 0) lines.push(vague
        ? "Idées de lieux, la demande étant ouverte :"
        : retrieval.unread.length > 0
          ? `Lieux qui respectent les critères compris, sans tenir compte de « ${retrieval.unread.join(", ")} » :`
          : "Lieux qui respectent tous les critères :", ...exact.map(line));
  if (unknown.length > 0) {
    const silent = [...new Set(unknown.flatMap((r) => r.unknown))];
    const hours = unknown.some((r) => r.state === "unknown");
    if (hours)
      lines.push("⚠ Le guide ne connaît pas les horaires des lieux suivants marqués NON CONNUS. Si tu en cites un, dis dans sa phrase que ses horaires sont à vérifier :");
    if (silent.length > 0)
      lines.push(`⚠ Les fiches suivantes ne disent rien de ceci : ${silent.join(", ")}. Si tu en cites une, dis que ce point est à vérifier sur place :`);
    lines.push(...unknown.map(line));
  }
  if (near.length > 0) {
    const fit = exact.length + unknown.length;
    lines.push(
      fit === 0
        ? "⚠ AUCUN lieu ne respecte tous les critères. Dis-le clairement, puis propose ces lieux proches en précisant le critère non respecté :"
        : fit < ENOUGH
          ? `⚠ Seulement ${fit} lieu(x) respecte(nt) tous les critères. Dis-le clairement. Lieux proches, à présenter comme tels en précisant le critère non respecté :`
          : "⚠ Lieu nommé dans la question, qui ne convient pas. Dis pourquoi :",
      ...near.map((r) => `${line(r)} | NE RESPECTE PAS : ${r.misses.join(", ")}`)
    );
  }
  return lines.join("\n");
}
