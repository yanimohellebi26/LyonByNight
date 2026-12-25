import { readFileSync } from "fs";
import { join } from "path";
import { addDays } from "@/lib/calendar/paris";
import { getEtatAgenda } from "@/lib/data/agenda";
import { fenetre } from "@/lib/agenda/filtres";
import { metersBetween } from "@/lib/visite/zones";
import { prepare } from "@/lib/rag/assistant";
import { isSure } from "@/lib/rag/retriever";
import { clockOf, isOpenThen, isRelevant, venues, type Question } from "@/lib/rag/eval/evaluate";
import type { Now } from "@/lib/rag/when";
import type { Coordonnees, Evenement, Lieu } from "@/types";
import type { Association } from "@/types/associations";

/**
 * Requests as people type them (demandes.json), and whether what the assistant
 * gives to the model can answer them. Written without the code of the search.
 */

/** What a place must be. Every field that is present is a constraint; a record that does not say does not meet it. */
export interface Wanted extends Partial<Pick<Question, "type" | "univers" | "genres" | "cuisine" | "arrondissement" | "theme">> {
  /** Somewhere to sit and eat: not a market, not a bakery */
  readonly table?: boolean;
  readonly universIn?: readonly string[];
  readonly near?: { readonly stop?: string; readonly line?: string; readonly m: number };
  /** Euros for a dish or an entry; for a pint, happy hour included */
  readonly max?: number;
  readonly pint?: number;
  readonly happy?: boolean;
  readonly free?: boolean;
  readonly freeForStudents?: boolean;
  readonly access?: boolean;
  readonly indoor?: boolean;
  readonly terrace?: boolean;
  readonly mustSee?: boolean;
  /** Patterns on what the record says, without accents */
  readonly text?: string;
  readonly allText?: readonly string[];
  readonly notText?: string;
  readonly notCuisine?: readonly string[];
  readonly notArrondissement?: readonly string[];
  readonly open?: { readonly days: readonly string[]; readonly from: number; readonly to: number; readonly need: number };
}

export interface Expected extends Wanted {
  /** Nothing in the guide answers: no place must be given */
  readonly none?: boolean;
  /** This many parts of the guide among the first three places */
  readonly varied?: number;
  /** The place named in the request comes first */
  readonly named?: string;
  /** The place meant among those of the previous answer, or any of them */
  readonly cited?: number | "any";
  /** None of the places of the previous answer */
  readonly fresh?: boolean;
  /** What must be said to be unknown or not understood */
  readonly says?: readonly string[];
  readonly events?: {
    readonly categories?: readonly string[];
    readonly types?: readonly string[];
    readonly days: "tonight" | "saturday" | "weekend" | "week";
  };
  /** Themes of the associations given */
  readonly assos?: readonly string[];
  readonly transport?: boolean;
  /** The stops of the evening, in order */
  readonly steps?: readonly Wanted[];
}

export interface Demand {
  readonly id: string;
  readonly split: "dev" | "test";
  readonly group: string;
  readonly turns: readonly string[];
  readonly expect: Expected;
}

export interface Reply {
  /** Best first; `claimed` when it is given as meeting everything, with nothing said to be unknown */
  readonly places: readonly { readonly lieu: Lieu; readonly claimed: boolean }[];
  readonly events: readonly Evenement[];
  readonly assos: readonly Association[];
  readonly transport: boolean;
  /** Minutes from the midnight that opens the day of the evening */
  readonly steps: readonly { readonly lieu: Lieu; readonly at: number; readonly date: string }[];
  /** All the model is told */
  readonly context: string;
}

/** The assistant under test: every message with the ids of the answer given just before it. */
export type Assistant = (turns: readonly { readonly text: string; readonly cited: readonly string[] }[], now: Now) => Promise<Reply>;

/** The one of the site. A place is claimed when the model is told it meets everything, with no word left out. */
export const siteAssistant: Assistant = async (turns, now) => {
  const { places, events, assos, transport, evening, context, retrieval } = await prepare(turns, now);
  return {
    places: places.map((p) => ({ lieu: p.lieu, claimed: isSure(p) && retrieval.unread.length === 0 })),
    events,
    assos: assos.map((a) => a.asso),
    transport,
    steps: evening?.steps.map(({ found, at }) => ({ lieu: found.lieu, at, date: evening.date })) ?? [],
    context,
  };
};

export type Verdict = "juste" | "partiel" | "echec";

const file = JSON.parse(readFileSync(join(process.cwd(), "src/lib/rag/eval/demandes.json"), "utf-8")) as {
  readonly now: string;
  readonly questions: readonly Demand[];
};
export const demands = file.questions;

/** The two sets of the README: the ones the search was tuned on, and the ones kept aside. */
export const demandSets = {
  "Mise au point": demands.filter((d) => d.split === "dev"),
  "Gardées de côté": demands.filter((d) => d.split === "test"),
} as const;

/** The agenda only holds what is to come: its questions are asked the day after it was read. */
const agendaDay = addDays(getEtatAgenda().genere_le.slice(0, 10), 1);
export const clockFor = ({ expect }: Demand): Now => clockOf(expect.events ? `${agendaDay}T18:00` : file.now);

interface Stop extends Coordonnees {
  readonly name: string;
  readonly lines: readonly string[];
}
const stops: readonly Stop[] = (
  JSON.parse(readFileSync(join(process.cwd(), "public/metro.geojson"), "utf-8")) as {
    features: { properties: { name: string; lines: string }; geometry: { type: string; coordinates: [number, number] } }[];
  }
).features
  .filter((f) => f.geometry.type === "Point")
  .map(({ properties, geometry: { coordinates } }) => ({
    name: properties.name,
    lines: properties.lines.split(" "),
    lng: coordinates[0],
    lat: coordinates[1],
  }));

const TABLES = ["restaurant", "bouchon", "restauration-rapide", "cafe", "cafe-wifi", "vegetarien"];
const INDOOR = ["musee", "cinema", "escape-game", "bowling", "salle-de-jeux", "escalade", "bibliotheque", "theatre", "galerie", "piscine"];

const plain = (text: string) =>
  text
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase();
const textOf = (l: Lieu) =>
  plain([l.nom, ...l.genres, ...l.cuisine, ...l.musique, ...l.ambiance, l.description, l.visite?.pourquoi.fr].filter(Boolean).join(" | "));

export function meets(l: Lieu, w: Wanted): boolean {
  if (!isRelevant(l, w as Question)) return false;
  const { near, open } = w;
  const says = (pattern: string) => new RegExp(pattern).test(textOf(l));
  const pints = [l.tarif?.pinte, ...(l.tarif?.happy_hours ?? []).map((h) => h.pinte)].filter((n) => n !== undefined);
  const zone = l.arrondissement ?? (l.commune === "Villeurbanne" ? "villeurbanne" : "");
  const wanted: readonly (boolean | undefined)[] = [
    w.table && (l.univers === "manger" || l.univers === "etudier") && l.genres.some((g) => TABLES.includes(g)),
    w.universIn && w.universIn.includes(l.univers),
    near &&
      stops
        .filter((s) => (near.line ? s.lines.includes(near.line) : s.name.includes(near.stop!)))
        .some((s) => metersBetween(s, l.coordonnees) <= near.m),
    w.max !== undefined && Math.min(l.tarif_min ?? Infinity, l.univers === "sortir" ? (l.tarif?.pinte ?? Infinity) : Infinity) <= w.max,
    w.pint !== undefined && pints.some((p) => p <= w.pint!),
    w.happy && Boolean(l.tarif?.happy_hours?.length || l.happy_hours_osm),
    w.free && (l.gratuit === true || l.visite?.tarif_plein_eur === 0),
    w.freeForStudents && (l.gratuit === true || l.visite?.tarif_etudiant_eur === 0),
    w.access && l.acces_fauteuil === true,
    w.indoor && (l.visite?.interieur ?? l.genres.some((g) => INDOOR.includes(g))),
    w.terrace && l.terrasse === true,
    w.mustSee && l.visite?.priorite === 1,
    w.text !== undefined && says(w.text),
    w.allText && w.allText.every(says),
    w.notText !== undefined && !says(w.notText),
    w.notCuisine && !w.notCuisine.some((c) => l.cuisine.includes(c)),
    w.notArrondissement && !w.notArrondissement.includes(zone),
    open && isOpenThen(l, { dates: open.days, from: open.from, to: open.to, need: open.need }) === true,
  ];
  const asked: readonly unknown[] = [
    w.table, w.universIn, near, w.max, w.pint, w.happy, w.free, w.freeForStudents, w.access, w.indoor, w.terrace,
    w.mustSee, w.text, w.allText, w.notText, w.notCuisine, w.notArrondissement, open,
  ];
  return wanted.every((ok, i) => asked[i] === undefined || ok === true);
}

const PLACE_FIELDS = new Set(["none", "varied", "named", "cited", "fresh", "says", "events", "assos", "transport", "steps"]);
const describesPlaces = (e: Expected) => Object.keys(e).some((k) => !PLACE_FIELDS.has(k));

function rightDays(days: NonNullable<Expected["events"]>["days"], today: string): { du: string; au: string } {
  if (days === "tonight") return fenetre("ce-soir", today);
  if (days === "week") return fenetre("7-jours", today);
  const { au } = fenetre("week-end", today);
  return days === "saturday" ? { du: addDays(au, -1), au: addDays(au, -1) } : { du: addDays(au, -1), au };
}

export interface Judged {
  readonly id: string;
  readonly group: string;
  readonly verdict: Verdict;
  /** Share of the first three that are right, of the most there could be */
  readonly score: number;
  /** Among the first three, places given as meeting everything that do not */
  readonly wronglyClaimed: number;
}

/** The first three count: the model names three at most. */
const FIRST = 3;

export function judge(d: Demand, reply: Reply, cited: readonly string[], now: Now): Judged {
  const e = d.expect;
  const first = reply.places.slice(0, FIRST);
  const parts: number[] = [];
  let wronglyClaimed = 0;

  if (e.none) parts.push(reply.places.length + reply.events.length === 0 ? 1 : 0);
  if (e.varied) parts.push(Math.min(1, new Set(first.map((p) => p.lieu.univers)).size / e.varied));
  if (e.named) parts.push(first[0]?.lieu.nom === e.named ? 1 : 0);
  if (e.cited === "any") parts.push(first.length > 0 && first.every((p) => cited.includes(p.lieu.id)) ? 1 : 0);
  else if (e.cited !== undefined) parts.push(first[0]?.lieu.id === cited[e.cited] ? 1 : 0);
  if (e.transport) parts.push(reply.transport ? 1 : 0);
  if (e.assos) {
    const given = reply.assos.slice(0, FIRST);
    parts.push(given.filter((a) => e.assos!.includes(a.theme)).length / FIRST);
  }
  if (e.events) {
    const { du, au } = rightDays(e.events.days, now.date);
    const ok = (ev: Evenement) =>
      ev.date >= du &&
      ev.date <= au &&
      (!e.events!.categories || e.events!.categories.some((c) => (ev.categories as readonly string[] | undefined)?.includes(c))) &&
      (!e.events!.types || e.events!.types.includes(ev.type));
    const given = reply.events.slice(0, FIRST);
    parts.push(given.length === 0 ? 0 : given.filter(ok).length / given.length);
  }
  if (e.steps) {
    const right = e.steps.filter((want, i) => {
      const step = reply.steps[i];
      if (!step || !meets(step.lieu, want)) return false;
      return isOpenThen(step.lieu, { dates: [step.date], from: step.at, to: step.at + 60, need: 60 }) !== false;
    });
    parts.push(reply.steps.length === e.steps.length ? right.length / e.steps.length : right.length / (e.steps.length + 1));
  }
  if (e.fresh || describesPlaces(e)) {
    const ok = (l: Lieu) => meets(l, e) && !(e.fresh && cited.includes(l.id));
    const best = Math.min(FIRST, venues.filter(ok).length);
    const good = first.filter((p) => ok(p.lieu)).length;
    wronglyClaimed = first.filter((p) => p.claimed && !ok(p.lieu)).length;
    parts.push(best === 0 ? (wronglyClaimed === 0 ? 1 : 0) : good / best);
  }

  // What is said apart from the places themselves
  const told = plain(reply.context.split("\n").filter((line) => !line.startsWith("•")).join("\n"));
  const silent = (e.says ?? []).some((pattern) => !new RegExp(plain(pattern)).test(told));
  const score = parts.length > 0 ? parts.reduce((a, b) => a + b, 0) / parts.length : silent ? 0 : 1;
  const verdict = score === 1 && !silent && wronglyClaimed === 0 ? "juste" : score > 0 ? "partiel" : "echec";
  return { id: d.id, group: d.group, verdict, score, wronglyClaimed };
}

/** Ids an answer would show: the first three of what it was given. */
const shown = (r: Reply): readonly string[] =>
  r.steps.length > 0 ? r.steps.map((s) => s.lieu.id) : r.places.slice(0, FIRST).map((p) => p.lieu.id);

/** Plays the conversation, each answer citing the first three places it was given. */
export async function play(d: Demand, ask: Assistant): Promise<{ reply: Reply; cited: readonly string[]; now: Now }> {
  const now = clockFor(d);
  const turns: { text: string; cited: readonly string[] }[] = [];
  let reply: Reply | null = null;
  let cited: readonly string[] = [];
  for (const text of d.turns) {
    cited = reply ? shown(reply) : [];
    turns.push({ text, cited });
    reply = await ask(turns, now);
  }
  return { reply: reply!, cited, now };
}

export interface DemandScores {
  readonly juste: number;
  readonly partiel: number;
  readonly echec: number;
  readonly wronglyClaimed: number;
  readonly each: readonly Judged[];
}

export async function evaluateDemands(ask: Assistant, set: readonly Demand[]): Promise<DemandScores> {
  const each: Judged[] = [];
  for (const d of set) {
    const { reply, cited, now } = await play(d, ask);
    each.push(judge(d, reply, cited, now));
  }
  const count = (v: Verdict) => each.filter((j) => j.verdict === v).length;
  return {
    juste: count("juste"),
    partiel: count("partiel"),
    echec: count("echec"),
    wronglyClaimed: each.reduce((n, j) => n + j.wronglyClaimed, 0),
    each,
  };
}
