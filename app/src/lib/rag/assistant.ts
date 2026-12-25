import { getEvents } from "@/lib/data/events";
import { getAssociations } from "@/lib/data/agenda";
import { asksForOthers } from "@/lib/rag/reference";
import { formatEvening, planEvening, readStops, type Evening } from "@/lib/rag/evening";
import {
  agendaReadOn,
  findAssos,
  findEvents,
  formatAsso,
  formatEvent,
  formatTransport,
  readWants,
  type FoundAsso,
  type FoundEvents,
  type Wants,
} from "@/lib/rag/extras";
import { parseConversation, readMessage, type Turn } from "@/lib/rag/query";
import { doubtsOf, formatRetrievalForContext, isSure, retrieveLieux, type RetrievedLieu, type Retrieval } from "@/lib/rag/retriever";
import { dayName, nowInLyon, type Now } from "@/lib/rag/when";
import { clock } from "@/lib/guide/line";
import { normalizeText } from "@/lib/search/keywords";
import type { Evenement } from "@/types";

/** What the model is given to answer one message: places, events, associations, the way home or a whole evening. */
export interface Prepared {
  readonly retrieval: Retrieval;
  readonly places: readonly RetrievedLieu[];
  readonly events: readonly Evenement[];
  readonly assos: readonly FoundAsso[];
  readonly transport: boolean;
  readonly evening: Evening | null;
  readonly context: string;
}

/** "[id:x]", "[event:x]", "[asso:x]": how an answer names what it recommends */
export const MARK = /\[(id|event|asso):([^\]\n]+)\]/g;

/** What an answer cited, in its order: a place by its id, the rest with its kind ("event:x"). */
export const citedIn = (answer: string): string[] => [
  ...new Set([...answer.matchAll(MARK)].map(([, kind, id]) => (kind === "id" ? id.trim() : `${kind}:${id.trim()}`))),
];

/** Places given next to events or associations: a complement, not the answer. */
const FEW = 4;

const NONE: Wants = { transport: false, only: false, rest: "" };

export async function prepare(turns: readonly Turn[], now: Now = nowInLyon()): Promise<Prepared> {
  const query = parseConversation(turns, now);
  const text = normalizeText(turns.at(-1)?.text ?? "").replace(/\s+/g, " ");
  const heard = readMessage(text, now);
  const hasKind = Boolean(heard.type || heard.genres || heard.univers || heard.cuisine);

  const about = query.about ?? [];
  const meantEvents = await eventsOf(about, now);
  const meantAssos = getAssociations().filter((a) => about.includes(`asso:${a.id}`)).map((asso) => ({ asso }));
  if (about.length > 0 && about.every((id) => /^(?:event|asso):/.test(id)) && meantEvents.length + meantAssos.length > 0) {
    const retrieval: Retrieval = { query, now, results: [], unread: [], about: "cité" };
    return build({ retrieval, places: [], events: meantEvents, assos: meantAssos, transport: false, evening: null }, null, now);
  }

  // "Et dimanche ?" after a concert is still about concerts.
  const wants = about.length > 0 ? NONE : wantsOf(turns, text, hasKind, now);

  const plan = about.length > 0 ? null : stopsOf(turns, now);
  const evening = plan && planEvening(plan.stops, plan.inOrder, query, now);
  if (evening) {
    const retrieval: Retrieval = { query, now, results: evening.steps.map((s) => s.found), unread: [] };
    return build({ retrieval, places: retrieval.results, events: [], assos: [], transport: wants.transport, evening }, null, now);
  }

  const found = await retrieveLieux(turns, { now });
  const words = readMessage(wants.rest, now).words;
  const events = wants.events
    ? await findEvents(wants.events.kinds, query, [...words, ...heard.themes.filter((t) => t !== "musique live")], now)
    : // "Que faire ce week-end ?": what is on these days belongs to the answer.
      found.vague && query.when?.dates && !wants.only
      ? await findEvents([], query, [], now)
      : null;
  const assos = wants.assos ? findAssos(wants.assos, words, now) : [];

  const elsewhere = Boolean(events?.events.length || assos.length || wants.transport);
  const precise = hasKind || (heard.themes.length > 0 && Boolean(wants.events)) || found.about !== undefined;
  const places = !wants.only || (!elsewhere && !wants.events) ? found.results : precise && !wants.transport ? found.results.filter(isSure).slice(0, FEW) : [];
  // A word that brought events or associations was understood.
  const unread = found.unread.filter((w) => new RegExp(`(?<![a-z0-9])${escape(w)}`).test(wants.rest || text) && !(events && events.unread.length === 0));
  const retrieval: Retrieval = { ...found, results: places, unread: elsewhere && places.length === 0 ? [] : unread };
  return build({ retrieval, places, events: events?.events ?? [], assos, transport: wants.transport, evening: null }, wants.events || events?.events.length ? events : null, now);
}

const escape = (word: string) => word.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

async function eventsOf(cited: readonly string[], now: Now): Promise<readonly Evenement[]> {
  const ids = cited.filter((id) => id.startsWith("event:")).map((id) => id.slice(6));
  if (ids.length === 0) return [];
  try {
    const all = await getEvents({ from: now.date });
    return ids.flatMap((id) => all.find((e) => e.id === id) ?? []);
  } catch (err) {
    console.error("[chat] agenda not read:", err);
    return [];
  }
}

/** What the last message asks for, or what an earlier one did when the last only changes the day or the district. */
function wantsOf(turns: readonly Turn[], text: string, hasKind: boolean, now: Now): Wants {
  const wants = readWants(text, hasKind);
  if (wants.events || wants.assos || wants.transport || hasKind || turns.length < 2) return wants;
  const { words, themes } = readMessage(text, now);
  if (words.length > 0 || (themes.length > 0 && !/^(?:et|plutot|and|avec|with)\b/.test(text))) return wants;
  const before = normalizeText(turns.at(-2)!.text).replace(/\s+/g, " ");
  const heard = readMessage(before, now);
  const earlier = wantsOf(turns.slice(0, -1), before, Boolean(heard.type || heard.genres || heard.univers || heard.cuisine), now);
  return earlier.events || earlier.assos ? { ...earlier, rest: `${earlier.rest} ${wants.rest}` } : wants;
}

/** The stops of the evening asked for, now or just before when the last message only moves it. */
function stopsOf(turns: readonly Turn[], now: Now): ReturnType<typeof readStops> {
  const text = normalizeText(turns.at(-1)?.text ?? "").replace(/\s+/g, " ");
  const stops = readStops(text, now);
  if (stops || turns.length < 2 || asksForOthers(text)) return stops;
  const { type, genres, univers, cuisine, themes, words, when, districts, area, near, criteria } = readMessage(text, now);
  const moves = Boolean(when.dates || when.moment || districts || area || near || criteria.cheap || criteria.max);
  return moves && !type && !genres && !univers && !cuisine && themes.length === 0 && words.length === 0 ? stopsOf(turns.slice(0, -1), now) : null;
}

function build(found: Omit<Prepared, "context">, search: FoundEvents | null, now: Now): Prepared {
  const { retrieval, places, events, assos, transport, evening } = found;
  const blocks: string[][] = [];
  if (transport) blocks.push(formatTransport(retrieval.query, now));
  if (evening) blocks.push(formatEvening(evening, retrieval.query, now));
  if (search || events.length > 0) blocks.push(formatEvents(events, search));
  if (assos.length > 0)
    blocks.push([
      "Associations et groupes, d'après leurs propres pages. Dis à quelle date l'information a été vérifiée si tu donnes un rendez-vous :",
      ...assos.map(formatAsso),
    ]);

  const head = `Date et heure à Lyon : ${dayName(now.date)}, ${clock(now.minute, "fr")}`;
  const other = blocks.length > 0;
  const context =
    evening || (other && places.length === 0 && retrieval.unread.length === 0)
      ? [head, ...blocks.flat(), ...(evening ? doubtsOf(retrieval) : [])].join("\n")
      : [
          ...(other ? [head, ...blocks.flat()] : []),
          ...(other && places.length > 0 ? ["Lieux du guide, en complément de ce qui précède :"] : []),
          // Its first line is the date, already said above the rest
          ...formatRetrievalForContext(retrieval).split("\n").slice(other ? 1 : 0),
          ...(places.length === 0 && !other ? ["(Aucun lieu trouvé pour cette demande)"] : []),
        ].join("\n");
  return { ...found, context };
}

function formatEvents(events: readonly Evenement[], search: FoundEvents | null): string[] {
  const read = `agenda relevé le ${agendaReadOn()}`;
  if (events.length === 0) return [`⚠ L'agenda ne contient aucun événement de ce genre (${search?.names}) pour les jours demandés (${read}). Dis-le.`];
  return [
    `Événements (${read}). Donne le jour et l'heure de chacun, et dis une fois que l'agenda a été relevé à cette date :`,
    ...(search && search.unread.length > 0 ? [`⚠ Aucun ne mentionne : ${search.unread.join(", ")}. Dis-le.`] : []),
    ...events.map(formatEvent),
  ];
}
