import type { Univers } from "@/types/guide";
import { NO_CRITERIA, mergeCriteria, readCriteria, withoutCriteria, type Criteria } from "@/lib/rag/criteria";
import { CLOSE, readNear, type Near } from "@/lib/rag/near";
import { asksForOthers, readReference } from "@/lib/rag/reference";
import { mergeWhen, nowInLyon, readWhen, type Now, type When } from "@/lib/rag/when";
import {
  BAR,
  CHEAP,
  CLUB,
  CUISINES,
  KINDS,
  NEIGHBOURHOODS,
  ORDINALS,
  PARTS,
  SPOKEN_KINDS,
  STOP_WORDS,
  THEMES,
} from "@/lib/rag/vocabulary";
import { normalizeText } from "@/lib/search/keywords";

export type NightType = "bar" | "club";

/** A message of the visitor, with the ids given in the answer just before it, in their order */
export interface Turn {
  readonly text: string;
  readonly cited?: readonly string[];
}

/** What the visitor does not want */
export interface Excluded {
  readonly types: readonly NightType[];
  readonly genres: readonly string[];
  readonly cuisine: readonly string[];
  readonly themes: readonly string[];
  readonly arrondissements: readonly string[];
}
const NOTHING: Excluded = { types: [], genres: [], cuisine: [], themes: [], arrondissements: [] };

/** What the user asked for, gathered over the whole conversation */
export interface PlaceQuery {
  readonly type?: NightType;
  /** Accepted kinds of places (any of them), as in the guide's `genres` */
  readonly genres?: readonly string[];
  /** Accepted parts of the guide, when the request is no more precise than that */
  readonly univers?: readonly Univers[];
  /** Accepted cuisines, as in the guide's `cuisine` */
  readonly cuisine?: readonly string[];
  /** Accepted zones ("1er", "2e"… or "villeurbanne") */
  readonly arrondissements?: readonly string[];
  /** Names of THEMES */
  readonly themes: readonly string[];
  /** "Jazz ou rock": one of the themes is enough */
  readonly anyTheme?: boolean;
  /** Other meaningful words, e.g. the name of a place */
  readonly words: readonly string[];
  /** Budget, access, shelter, diet, atmosphere */
  readonly criteria: Criteria;
  readonly near?: Near;
  readonly excluded: Excluded;
  /** Ids of the places the last message is about: "le deuxième", "celui-là" */
  readonly about?: readonly string[];
  /** Ids of the places to be next to: "un bar à côté" after a restaurant */
  readonly around?: readonly string[];
  /** Ids already given, when something else is asked for */
  readonly seen?: readonly string[];
  /** Day and time asked for: a place known to be closed then is a miss, one without hours is said to be so */
  readonly when?: When;
}

/** The districts written in figures or in words */
function readDistricts(text: string): readonly string[] | undefined {
  const found = new Set<string>();
  const add = (n: string) => found.add(n === "1" ? "1er" : `${n}e`);

  for (const m of text.matchAll(/\b6900([1-9])\b/g)) add(m[1]);
  for (const m of text.matchAll(
    /(?<![\d,.])([1-9]) ?(?:er|ere|e|eme|ieme|nd|nde|st|rd|th)\b(?! (?:verre|fois|rendez|rdv|date|etage))/g
  ))
    add(m[1]);
  for (const m of text.matchAll(/\blyon ([1-9])\b/g)) add(m[1]);
  const words = Object.keys(ORDINALS).join("|");
  for (const m of text.matchAll(
    new RegExp(`\\b(?:le|du|au|the) (${words})\\b(?! (?:verre|rendez|rdv|date|drink|etage|metro))`, "g")
  )) {
    found.add(ORDINALS[m[1]]);
  }
  return found.size > 0 ? [...found] : undefined;
}

/** First match only: "pentes de la Croix-Rousse" is more precise than "Croix-Rousse". */
const readArea = (text: string): readonly string[] | undefined => NEIGHBOURHOODS.find(([pattern]) => pattern.test(text))?.[1];

function readType(text: string): NightType | undefined {
  const club = CLUB.test(text.replace(/\bcomedy clubs?\b/g, " "));
  const bar = BAR.test(text);
  if (club === bar) return undefined; // neither, or "bar ou club"
  return club ? "club" : "bar";
}

/** Takes the matches of a table out of the text, and returns what they mean. */
function take<T>(text: string, table: readonly (readonly [RegExp, readonly T[]])[]) {
  const found = new Set<T>();
  let rest = text;
  for (const [ask, values] of table) {
    const next = rest.replace(ask, " ");
    if (next !== rest) values.forEach((v) => found.add(v));
    rest = next;
  }
  return { found: found.size > 0 ? [...found] : undefined, rest };
}

const NO =
  "(?<!\\b(?:pourquoi|why) )\\b(?:sauf|sans|hors|excepte|hormis|a part|pas|ni|except(?: for)?|but not|not|no|without|but|other than)";
/** Small words between the refusal and what is refused: "pas dans le", "sans musique" */
const BETWEEN = "(?: (?:de|du|des|un|une|la|le|les|l'|d'|a|an|the|any|dans|in|on|musique|music|trop|en|cuisine)){0,4} ?(?:d'|l')?";
/** "Tout sauf", "anything but": "but" alone only refuses after these. */
const ANYTHING_BUT = /\b(?:anything|everything|anywhere|tout) (?=(?:but|sauf)\b)/;

/** Takes out what is refused: "sauf italien", "pas de techno ni d'électro", "not in the 2nd". */
function readExcluded(text: string): { readonly excluded: Excluded; readonly rest: string } {
  const no = ANYTHING_BUT.test(text) ? NO : NO.replace("|but|", "|");
  let rest = text;
  const refused = (ask: RegExp): boolean => {
    let found = false;
    // What was refused leaves a mark, so that "pas de techno ou d'électro" refuses both.
    rest = rest.replace(new RegExp(`(?:${no}|§ *(?:ou|or|ni|nor)\\b)${BETWEEN}\\s*(?:${ask.source})`, "g"), () => {
      found = true;
      return " § ";
    });
    return found;
  };
  const both = (read: () => Excluded): Excluded => {
    // Twice: in "ni techno ni jazz", the order of the tables is not that of the words.
    const [a, b] = [read(), read()];
    return {
      types: [...a.types, ...b.types],
      genres: [...a.genres, ...b.genres],
      cuisine: [...a.cuisine, ...b.cuisine],
      themes: [...a.themes, ...b.themes],
      arrondissements: [...a.arrondissements, ...b.arrondissements],
    };
  };
  const excluded = both(() => ({
    genres: SPOKEN_KINDS.filter(([ask]) => refused(ask)).flatMap(([, genres]) => genres),
    cuisine: CUISINES.filter(([ask]) => refused(ask)).flatMap(([, cuisine]) => cuisine),
    themes: Object.keys(THEMES).filter((name) => refused(THEMES[name].ask)),
    types: ([["club", CLUB], ["bar", BAR]] as const).filter(([, ask]) => refused(ask)).map(([type]) => type),
    arrondissements: [
      ...NEIGHBOURHOODS.filter(([ask]) => refused(ask)).flatMap(([, zones]) => zones),
      ..."123456789".split("").filter((n) => refused(new RegExp(`${n} ?(?:er|e|eme|nd|st|rd|th)\\b(?: arrondissement| district)?`))).map((n) => (n === "1" ? "1er" : `${n}e`)),
    ],
  }));
  return { excluded, rest: rest.replace(/§/g, " ").replace(/\s+/g, " ").trim() };
}

/** The text without the words for a kind of place: what is left can be a name. */
export const withoutKinds = (text: string): string => take(text.replace(CHEAP, " "), KINDS).rest;

/** Words left once the themes, places, prices and kinds are taken out */
export function readWords(message: string): string[] {
  let rest = withoutCriteria(normalizeText(message));
  for (const table of [SPOKEN_KINDS, PARTS, CUISINES]) rest = take<string>(rest, table).rest;
  for (const { ask } of Object.values(THEMES)) rest = rest.replace(new RegExp(ask, "g"), " ");
  for (const [pattern] of NEIGHBOURHOODS) rest = rest.replace(new RegExp(pattern, "g"), " ");
  for (const pattern of [CLUB, BAR]) rest = rest.replace(new RegExp(pattern, "g"), " ");
  return rest
    .split(/[^a-z0-9'&-]+/)
    .map((w) => w.replace(/^(?:[ldjmtsnc]|qu)'/, "").replace(/^['-]+|['-]+$/g, ""))
    .filter((w) => w.length > 1 && !STOP_WORDS.has(w) && !(w in ORDINALS) && !/^\d+\w{0,4}$/.test(w));
}

/** The words for a kind of place, as said: in "un bar avec un jardin", the garden is worth looking up. */
const kindWords = (text: string): string[] =>
  [...KINDS, ...CUISINES].flatMap(([ask]) => text.match(ask) ?? []).flatMap((m) =>
    m.split(/[^a-z0-9]+/).filter((w) => w.length > 3 && !STOP_WORDS.has(w))
  );

/** "What about Sunday lunch?" after a vegetarian restaurant: a time for the same table, not a new kind of place. */
const MEALS = /\b(?:dejeuner|lunch|diner|dinner)\b/g;
const TABLES = new Set(["bouchon", "vegetarien", "restauration-rapide"]);
const isAboutEating = ({ univers, cuisine, genres }: PlaceQuery): boolean =>
  Boolean(univers?.includes("manger") || cuisine || genres?.some((g) => TABLES.has(g)));

/** Watching a match is done in a bar, not in a gym. */
const WATCHING = /\b(?:regarder|voir|mater|suivre|watch\w*|diffus\w*|retransm\w*)\b.{0,30}\b(?:matchs?|match(?:es)?|foot\w*|rugby|sports?|coupe|games?|euro)\b/;

/** One message, read on its own */
export interface Heard {
  readonly when: When;
  /** The message without the day, the hour and what is refused */
  readonly text: string;
  readonly type?: NightType;
  readonly genres?: readonly string[];
  readonly univers?: readonly Univers[];
  readonly cuisine?: readonly string[];
  readonly themes: readonly string[];
  readonly anyTheme: boolean;
  readonly districts?: readonly string[];
  readonly area?: readonly string[];
  readonly near?: Near;
  readonly criteria: Criteria;
  readonly excluded: Excluded;
  readonly words: readonly string[];
}

const namesKind = (text: string): boolean =>
  readType(text) !== undefined || [...SPOKEN_KINDS, ...PARTS, ...CUISINES].some(([ask]) => new RegExp(ask.source).test(text));

/** "Un resto avant d'aller en boîte", "a bar after dinner": only the first is asked for. */
function withoutOuting(text: string): string {
  const [, head, tail] = /^(.+?)\b(?:avant|before|apres|after) (?=(?:d'|de|le|la|l'|un|une|the|a|an|going|we|on|dinner|diner|manger)\b)(.+)$/.exec(text) ?? [];
  return head && namesKind(head) && namesKind(tail) ? head : text;
}

export function readMessage(message: string, now: Now, eating = false): Heard {
  const { when, rest: untimed } = readWhen(withoutOuting(normalizeText(message).replace(/\s+/g, " ")), now);
  const { excluded, rest: text } = readExcluded(untimed);
  const { near, rest: placed } = readNear(text, readArea(text) !== undefined);
  const { criteria: asks, rest: plain } = readCriteria(placed);
  const type = readType(plain);

  // In "un bar à pétanque", the bar is the kind of place and the rest describes it.
  const kinds = type ? { found: undefined, rest: plain } : take(plain, SPOKEN_KINDS);
  const dishes = type ? { found: undefined, rest: kinds.rest } : take(kinds.rest, CUISINES);
  const askable = eating ? dishes.rest.replace(MEALS, " ") : dishes.rest;
  const parts = type || kinds.found ? { found: undefined, rest: dishes.rest } : take(askable, PARTS);
  // A pint at a price: the bars that say it, whether or not they are known for their beers.
  const pint = asks.max?.pint;
  // "Un musée pour étudiants" asks for the reduced fee; only a bar can be a student place.
  const visit = !type && Boolean(kinds.found || parts.found || dishes.found);
  const student = THEMES.étudiant.ask.test(plain);
  const criteria: Criteria = { ...asks, ...(student && visit && { student }) };
  const asked = Object.keys(THEMES).filter((name) => !(pint && name === "bière") && !(visit && name === "étudiant")).filter((name) => THEMES[name].ask.test(parts.rest));
  return {
    when,
    text,
    type: type ?? (pint && !kinds.found && !parts.found ? "bar" : undefined),
    genres: kinds.found,
    univers: parts.found ?? (!type && !kinds.found && WATCHING.test(plain) ? (["sortir"] as const) : undefined) ?? (dishes.found && !kinds.found ? (["manger"] as const) : undefined),
    cuisine: dishes.found,
    // "Où danser la salsa ?" is about salsa: any club would do for the rest.
    themes: asked.length > 1 ? asked.filter((name) => name !== "danse") : asked,
    anyTheme: /\b(?:ou|or)\b/.test(parts.rest),
    districts: readDistricts(plain),
    // A stop of the metro with its own circle does not need the district around it.
    area: near?.within ? undefined : readArea(plain),
    near,
    criteria,
    excluded,
    words: [...readWords(plain), ...(type ? kindWords(plain.replace(/\bbeer ?gardens?\b/g, " ")) : [])],
  };
}

/** Starts like a reply to the previous answer: "et…", "plutôt…", "avec…" */
const FOLLOW_UP = /^(et|avec|plutot|non|mais|aussi|sinon|ou alors|and|with|but|also|instead)\b/;
const REPLACES_THEME = /\b(plutot|sinon|instead)\b/;
/** Music one goes out for: "something calmer" gives it up. */
const LOUD = new Set(["techno", "electro", "rock", "hip-hop", "latino", "danse", "karaoké", "musique live"]);

/**
 * Reads the user's messages, oldest first. A later message overrides what it
 * mentions and keeps the rest, so "et dans le 7e ?" still means the same kind
 * of place. A message naming both a kind of place and a theme starts a new
 * search, unless it reads like a reply. Unknown words alone ("lequel est le
 * plus calme ?") do not drop the theme. A message about a place already given
 * ("le deuxième est ouvert ?") leaves the search as it was.
 */
export function parseConversation(messages: readonly (string | Turn)[], now: Now = nowInLyon()): PlaceQuery {
  const blank: PlaceQuery = { themes: [], words: [], criteria: NO_CRITERIA, excluded: NOTHING };
  let query = blank;
  const given: string[] = [];

  for (const message of messages) {
    const { text: said, cited = [] } = typeof message === "string" ? { text: message } : message;
    given.push(...cited);
    const { when: before, about: last } = query;
    query = { ...query, about: undefined, seen: undefined };

    const heard = readMessage(said, now, isAboutEating(query));
    const others = asksForOthers(heard.text);
    const reference = readReference(heard.text, cited.length);
    const kind = Boolean(heard.type || heard.genres || heard.univers);
    const place = Boolean(heard.districts || heard.area || heard.near);
    const meant = reference?.ranks.map((r) => cited[r]) ?? [];

    // "Un bar près du deuxième" looks for a bar; "ce bar est ouvert ?" does not.
    const nextTo = kind && CLOSE.test(heard.text) && !place;
    if (reference && !nextTo && (reference.exact || !place)) {
      query = { ...query, about: meant, when: mergeWhen(before, heard.when) };
      continue;
    }
    // "Et dimanche ?", still about the place of the question before
    const onlyWhen = !kind && !place && !others && heard.when.dates && heard.words.length === 0 && heard.themes.length === 0;
    if (last && onlyWhen) {
      query = { ...query, about: last, when: mergeWhen(before, heard.when) };
      continue;
    }

    const followUp = FOLLOW_UP.test(heard.text) || others;
    const { themes, words } = heard;
    // A new search, but still for the evening they are planning.
    if (kind && themes.length > 0 && !followUp) query = { ...blank, when: query.when };

    const addsTheme = followUp && !REPLACES_THEME.test(heard.text);
    // "Plutôt du jazz" after a museum: the museum does not hold any more.
    const keepsKind = !kind && (themes.length === 0 || query.type !== undefined || addsTheme);
    const calmer = heard.criteria.wishes.includes("calme") && themes.length === 0;
    const around = nextTo ? (meant.length > 0 ? meant : cited) : [];
    query = {
      type: keepsKind ? query.type : heard.type,
      genres: keepsKind ? query.genres : heard.genres,
      univers: keepsKind ? query.univers : heard.univers,
      cuisine: heard.cuisine ?? (keepsKind ? query.cuisine : undefined),
      arrondissements: heard.districts ?? heard.area ?? (heard.near || around.length > 0 ? undefined : query.arrondissements),
      near: heard.near ?? (heard.districts || heard.area || around.length > 0 ? undefined : query.near),
      ...(around.length > 0 && { around }),
      themes:
        themes.length > 0
          ? addsTheme
            ? [...new Set([...query.themes, ...themes])]
            : themes
          : heard.genres || heard.univers
            ? []
            : calmer
              ? query.themes.filter((name) => !LOUD.has(name))
              : query.themes,
      anyTheme: themes.length > 0 ? heard.anyTheme : query.anyTheme,
      words: kind || themes.length > 0 || words.length > 0 ? words : query.words,
      // Another kind of place is another search: the free museum does not make the bar free.
      criteria: mergeCriteria(keepsKind || followUp ? query.criteria : lasting(query.criteria), heard.criteria),
      excluded: mergeExcluded(keepsKind ? query.excluded : NOTHING, heard.excluded),
      when: mergeWhen(query.when, heard.when),
      ...(others && given.length > 0 && { seen: [...given] }),
    };
  }
  return query;
}

/** What holds for the people going out, whatever they look for next */
const lasting = ({ access, cheap, wishes }: Criteria): Criteria => ({ cheap, wishes, ...(access && { access }) });

const mergeExcluded = (a: Excluded, b: Excluded): Excluded => ({
  types: [...a.types, ...b.types],
  genres: [...a.genres, ...b.genres],
  cuisine: [...a.cuisine, ...b.cuisine],
  themes: [...a.themes, ...b.themes],
  arrondissements: [...a.arrondissements, ...b.arrondissements],
});
