import { addDays } from "@/lib/calendar/paris";
import { clock, duration } from "@/lib/guide/line";
import { NO_CRITERIA, mergeCriteria } from "@/lib/rag/criteria";
import { readMessage, type Heard, type PlaceQuery } from "@/lib/rag/query";
import { CUISINES } from "@/lib/rag/vocabulary";
import { formatLieu, searchPlaces, type RetrievedLieu } from "@/lib/rag/retriever";
import { dayName, stateOn, type Now, type State } from "@/lib/rag/when";
import { STAY, orderEvening, timesOf } from "@/lib/soiree/plan";
import { legBetween } from "@/lib/visite/travel";
import type { Leg } from "@/lib/visite/types";
import type { Lieu } from "@/types/guide";

/** "Bowling puis resto puis bar": an evening of several stops, each one open when it is reached. */

export interface Step {
  readonly found: RetrievedLieu;
  /** Minutes from the midnight that opens the evening's day */
  readonly at: number;
  readonly state: State;
  /** The way from the stop before */
  readonly leg?: Leg;
}

export interface Evening {
  readonly date: string;
  readonly steps: readonly Step[];
  /** What each stop asked for, in the order of the steps */
  readonly wanted: number;
}

const PROGRAMME =
  /\b(?:programme(?! (?:du |de la |de l'|des ))|planning|itinerary|deroule|(?:organis\w*|prepar\w*|prevoi\w*|planifi\w*|plan|build|make)\b.{0,20}\b(?:soiree|sortie|evening|night)|soiree (?:complete|entiere|de a a z)|full evening|evening plan)\b/;
const NEXT = "puis|ensuite|et apres|apres ca|apres quoi|et (?:pour )?(?:finir|terminer)|then|after that|and finally|finish(?:ing)? (?:with|at|in)|->|→|>";
const IN_ORDER = new RegExp(`(?:^|\\s)(?:${NEXT})(?=\\s|$)`);
const CUT = new RegExp(`\\s*(?:[,;+]|(?:^|\\s)(?:${NEXT})(?=\\s|$)|\\b(?:et|and)(?= (?:un|une|a|an)\\b))\\s*`);
const AND = /\b(?:et|and) (?:un|une|a|an)\b/;

const DISH_ONLY = new RegExp(`^(?!.*\\b(?:rest\\w*|manger|diner|dejeuner|eat|dinner|lunch|table)\\b).*(?:${CUISINES.map(([ask]) => ask.source).join("|")})`);

/** What a part of the request asks for, or null when it names no kind of place. */
function stopOf(part: string, now: Now): Heard | null {
  const heard = readMessage(part, now);
  if (heard.type || heard.genres || heard.univers || heard.cuisine) return heard;
  if (/\b(?:verres?|drinks?|cocktails?|bieres?|beers?)\b/.test(part)) return { ...heard, type: "bar" };
  if (heard.themes.includes("danse") || /\b(?:danser|dancing|dance)\b/.test(part)) return { ...heard, type: "club", themes: [] };
  // "Un karaoké", "du jazz": somewhere to go out that has it.
  if (heard.themes.length > 0 && !["terrasse", "étudiant"].includes(heard.themes[0])) return { ...heard, univers: ["sortir"] };
  return null;
}

/** The stops asked for in one message (normalized text); null when it is not about an evening of several. */
export function readStops(text: string, now: Now): { readonly stops: readonly Heard[]; readonly inOrder: boolean } | null {
  const programme = PROGRAMME.test(text);
  const inOrder = IN_ORDER.test(text);
  const joined = AND.test(text);
  if (!programme && !inOrder && !joined) return null;
  const parts = text.split(CUT).flatMap((part) => {
    // "Un bar avec un billard et un burger" is one place: a dish makes a stop only in a list with an order.
    if (!programme && !inOrder && DISH_ONLY.test(part)) return [];
    return stopOf(part, now) ?? [];
  });
  const key = (h: Heard) => JSON.stringify([h.type, h.genres, h.univers, h.cuisine]);
  const stops = parts.filter((h, i) => i === 0 || key(h) !== key(parts[i - 1])).slice(0, 4);
  if (stops.length >= 2) return { stops, inOrder };
  if (!programme) return null;
  // A programme without its stops: a table, then a bar.
  const only = stops[0];
  const table = readMessage("restaurant", now);
  const bar = readMessage("bar", now);
  if (!only) return { stops: [table, bar], inOrder: true };
  return { stops: only.univers?.includes("manger") || only.cuisine ? [only, bar] : [table, only], inOrder: true };
}

const queryOf = (heard: Heard, whole: PlaceQuery, date: string): PlaceQuery => ({
  type: heard.type,
  genres: heard.genres,
  univers: heard.univers,
  cuisine: heard.cuisine,
  themes: heard.themes,
  anyTheme: heard.anyTheme,
  words: [],
  arrondissements: heard.districts ?? heard.area ?? whole.arrondissements,
  near: heard.near ?? whole.near,
  excluded: whole.excluded,
  // What holds for the people going out; a budget holds for each stop.
  criteria: mergeCriteria(
    { ...NO_CRITERIA, ...(whole.criteria.max && !whole.criteria.max.pint && { max: whole.criteria.max }), cheap: whole.criteria.cheap, ...(whole.criteria.access && { access: true }) },
    heard.criteria
  ),
  when: { dates: [date] },
});

const CANDIDATES = 60;
const BEAM = 40;
/** The evening starts at 19:00; earlier when a stop closes too soon for that. */
const STARTS = [19 * 60, 18 * 60, 17 * 60, 14 * 60];

interface Draft {
  readonly chosen: readonly RetrievedLieu[];
  readonly cost: number;
}

const isUnsure = (r: RetrievedLieu, date: string, now: Now) => stateOn(r.lieu, { dates: [date] }, date, now) !== "open";

/** The best places for the stops, close to one another and open on the way; null when no evening holds. */
function choose(options: readonly (readonly RetrievedLieu[])[], date: string, start: number, now: Now): Draft | null {
  let drafts: Draft[] = [{ chosen: [], cost: 0 }];
  for (const stop of options) {
    const next: Draft[] = [];
    for (const { chosen, cost } of drafts) {
      const last = chosen.at(-1)?.lieu;
      stop.forEach((r, rank) => {
        if (chosen.some((c) => c.lieu.id === r.lieu.id)) return;
        const leg = last ? legBetween(last.coordonnees, r.lieu.coordonnees).minutes / 10 : 0;
        const doubt = r.misses.length * 6 + r.unknown.length * 0.8 + (isUnsure(r, date, now) ? 2 : 0);
        next.push({ chosen: [...chosen, r], cost: cost + leg + rank * 0.06 + doubt });
      });
    }
    next.sort((a, b) => a.cost - b.cost);
    drafts = [];
    for (const d of next) {
      if (drafts.length >= BEAM) break;
      if (timesOf(d.chosen.map((c) => c.lieu), date, start).every((t) => t !== null)) drafts.push(d);
    }
    if (drafts.length === 0) return null;
  }
  return drafts[0];
}

/** A club opens late: the stops before it move towards it rather than leave two empty hours. One does not dine after 21:00. */
function closeGaps(stops: readonly Lieu[], times: readonly number[], date: string): number[] {
  const moved = [...times];
  for (let i = stops.length - 2; i >= 0; i--) {
    const latest = Math.min(moved[i + 1] - STAY, stops[i].univers === "manger" ? Math.max(21 * 60, moved[i]) : Infinity);
    for (let at = Math.floor(latest / 30) * 30; at > moved[i]; at -= 30) {
      if (timesOf([stops[i]], date, at)[0] !== at) continue;
      moved[i] = at;
      break;
    }
  }
  return moved;
}

/** An evening for the stops asked for, or null when none can be put together. */
export function planEvening(stops: readonly Heard[], inOrder: boolean, whole: PlaceQuery, now: Now): Evening | null {
  const small = now.minute < 5 * 60;
  const today = small ? addDays(now.date, -1) : now.date;
  const date = whole.when?.dates?.[0] ?? today;
  const search = (h: Heard, zone: boolean) => {
    const query = queryOf(h, whole, date);
    const found = searchPlaces(zone ? query : { ...query, arrondissements: undefined, near: undefined }, { limit: CANDIDATES, now });
    return found.filter((r) => r.state !== "closed" && r.misses.every((m) => m === "secteur"));
  };
  // A stop with nothing in the district is looked for around the others.
  const options = stops.map((h) => {
    const near = search(h, true).filter((r) => r.misses.length === 0);
    return near.length > 0 ? near : search(h, false).map((r) => ({ ...r, misses: whole.arrondissements || whole.near ? (["secteur"] as const) : r.misses }));
  });
  if (options.some((o) => o.length === 0)) return null;

  const from = whole.when?.moment?.from;
  const asked = from !== undefined && from >= 11 * 60 && from < 24 * 60 && whole.when?.moment?.name !== "soir" ? from : undefined;
  const earliest = date === now.date ? Math.ceil(now.minute / 30) * 30 : 0;
  const starts = asked !== undefined ? [Math.max(asked, earliest)] : [...new Set(STARTS.map((s) => Math.max(s, earliest)))];
  for (const start of starts) {
    const draft = choose(options, date, start, now);
    if (!draft) continue;
    const chosen = inOrder ? draft.chosen : orderEvening(draft.chosen.map((r) => ({ ...r.lieu, r })), date, start).map(({ r }) => r);
    const set = timesOf(chosen.map((r) => r.lieu), date, start);
    if (set.some((t) => t === null)) continue;
    const times = closeGaps(chosen.map((r) => r.lieu), set as number[], date);
    return {
      date,
      wanted: stops.length,
      steps: chosen.map((found, i) => ({
        found,
        at: times[i],
        state: stateOn(found.lieu, { dates: [date] }, date, now),
        ...(i > 0 && { leg: legBetween(chosen[i - 1].lieu.coordonnees, found.lieu.coordonnees) }),
      })),
    };
  }
  return null;
}

const legText = ({ meters, minutes, mode, climb }: Leg): string =>
  `${mode === "walk" ? "à pied" : "en transports"}, environ ${duration(minutes)}${mode === "walk" ? ` (${Math.round(meters / 50) * 50} m${climb ? ", ça monte" : ""})` : ""}`;

/** The evening for the model: the hour, the way there, then the place. */
export function formatEvening({ date, steps }: Evening, query: PlaceQuery, now: Now): string[] {
  const inDay: PlaceQuery = { ...query, near: undefined, when: { dates: [date] } };
  const hour = (r: RetrievedLieu, state: State) =>
    state === "open" ? "" : state === "check" ? " | HORAIRES À VÉRIFIER CE JOUR-LÀ" : " | HORAIRES NON CONNUS, à vérifier avant d'y aller";
  const doubt = (lieu: Lieu, { unknown, misses }: RetrievedLieu) =>
    [unknown.length > 0 && ` | NON PRÉCISÉ : ${unknown.join(", ")}`, misses.length > 0 && ` | NE RESPECTE PAS : ${misses.join(", ")}`].filter(Boolean).join("");
  return [
    `PROGRAMME du ${dayName(date)}, déjà mis dans l'ordre : chaque étape est ouverte à son heure d'après le guide, sauf mention contraire. Trajets et heures sont des estimations.`,
    ...steps.flatMap(({ found, at, state, leg }, i) => [
      `Étape ${i + 1}, vers ${clock(at, "fr")}${leg ? `, trajet depuis l'étape ${i} : ${legText(leg)}` : ""}`,
      formatLieu(found.lieu, inDay, now) + hour(found, state) + doubt(found.lieu, found),
    ]),
  ];
}
