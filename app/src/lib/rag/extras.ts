import fr from "../../../messages/fr.json";
import { pourEnfants, seancesDe } from "@/lib/agenda/filtres";
import { prochains, type FiltresGroupes } from "@/lib/agenda/rendez-vous";
import { addDays } from "@/lib/calendar/paris";
import { getAssociations, getEtatAgenda } from "@/lib/data/agenda";
import { getEvents } from "@/lib/data/events";
import { DAY } from "@/lib/guide/hours";
import { clock, weekday, zoneName } from "@/lib/guide/line";
import { metersTo } from "@/lib/rag/near";
import type { PlaceQuery } from "@/lib/rag/query";
import { dayName, longDate, type Now } from "@/lib/rag/when";
import { DEPARTS, LIGNES, TCL, retour } from "@/lib/soir/transport";
import { soireeDouteuse } from "@/lib/soir/soiree";
import { keywordPattern, normalizeText } from "@/lib/search/keywords";
import { compareEvents } from "@/lib/utils/event-time";
import type { CategorieEvenement, Evenement, EventType } from "@/types";
import type { Association, Theme } from "@/types/associations";

/**
 * What a request asks for that is no place of the guide: an event of the agenda,
 * an association, the way home at night. Each answer carries the day it was read.
 */

interface EventKind {
  readonly name: string;
  readonly ask: RegExp;
  readonly categories?: readonly CategorieEvenement[];
  readonly types?: readonly EventType[];
  /** Left out although the category says otherwise: a play is not a party */
  readonly not?: readonly EventType[];
}

const EVENT_KINDS: readonly EventKind[] = [
  { name: "concerts", ask: /\b(?:concerts?|gigs?|live music|musique live|live bands?|showcases?)\b/g, categories: ["concert"] },
  {
    name: "soirées",
    ask: /\bsoirees? (?:etudiantes?|erasmus|a theme|salsa|bachata|techno|electro|latino|dansantes?)\b|\b(?:student|erasmus|techno|house|themed) (?:part(?:y|ies)|nights?)\b|\b(?:part(?:y|ies)|teufs?|raves?|dj sets?)\b/g,
    categories: ["soiree"],
    not: ["theater"],
  },
  { name: "expositions", ask: /\b(?:expos?|expositions?|exhibitions?|exhibits?|vernissages?)\b/g, types: ["expo"] },
  {
    name: "spectacles",
    ask: /\b(?:pieces? de theatre|spectacles?|stand.?up|one.(?:wo)?man.show|comedy (?:shows?|nights?)|humoristes?|ballets?|theat(?:re|er) (?:plays?|shows?)|impro(?:visation)?)\b/g,
    types: ["theater"],
  },
  { name: "festivals", ask: /\bfestivals?\b/g, types: ["festival"] },
  { name: "quiz", ask: /\b(?:quiz+|blind ?tests?|trivia|pub quiz)\b/g, types: ["quiz"] },
  { name: "ateliers", ask: /\b(?:ateliers?|workshops?)\b/g, types: ["workshop"] },
  { name: "rencontres tech et conférences", ask: /\b(?:meet ?ups?|hackathons?|conferences?|networking|tech events?)\b/g, categories: ["tech"], types: ["scientific"] },
];
const ANY_EVENT =
  /\b(?:evenements?|events?|agenda|what'?s (?:on|happening)|happening|(?:que|qu'est.ce qui|ce qui) se passe|quoi de prevu|(?:y a|y a.t.il) quoi|trucs? prevus?)\b/g;

const MEET =
  /\b(?:rencontrer|(?:se )?faire (?:des |de nouveaux )?(?:amis|potes|copains|connaissances|rencontres)|meet(?:ing)?(?: (?:new|other|some|local|international))* (?:people|students?|friends?|locals?|internationals?)|make (?:some |new )?friends|connais (?:personne|pas grand monde)|don't know (?:anyone|anybody)|know nobody)\b/g;
const LANGUAGES =
  /\b(?:echanges? (?:de langues?|linguistiques?)|language (?:exchanges?|cafes?|partners?)|tandems?(?: linguistiques?)?|cafes? (?:des )?(?:langues?|polyglottes?)|polyglot\w*|(?:pratiquer|parler|ameliorer|apprendre) (?:l'|mon |le |du |un peu )?(?:anglais|francais|espagnol|italien|allemand|portugais|langues?)|(?:practi[cs]e|improve|learn|speak)(?: (?:my|some|your))? (?:french|english|spanish|italian|german|languages?))\b/g;
const ABROAD = /\b(?:erasmus|esn|international students?|etudiants? (?:internationaux|etrangers)|exchange students?)\b/g;
const GROUP =
  /\b(?:asso(?:ciation|s|ciations)?|(?:student |running |hiking |book |chess |sports? )(?:clubs?|societ(?:y|ies)|groups?|crews?)|clubs? (?:de |d')(?!nuit|1|2|3)\w+|groupes? (?:de |d')(?:course|rando\w*|running|lecture|discussion|parole)|rejoindre (?:un|une|des) (?:club|groupe|asso\w*|equipe)|join (?:a|an|some) (?:clubs?|groups?|teams?|societ\w+)|chorales?|choirs?|benevol\w*|volunteer\w*|maraudes?)\b/g;
/** What a club is about, when it is not said to be for foreigners or languages */
const GROUP_THEMES: readonly (readonly [RegExp, Theme])[] = [
  [/\b(?:sports?|course|running|run|courir|rando\w*|hiking|foot\w*|volley\w*|basket\w*|rugby|escalade|climbing|yoga|velo|cycling|danse|natation|tennis|badminton)\b/, "sport"],
  [/\b(?:benevol\w*|volunteer\w*|maraudes?|solidar\w*|charity)\b/, "benevolat"],
  [/\b(?:lgbt\w*|queer|gay|lesbien\w*|trans)\b/, "lgbt"],
  [/\b(?:jeux?|games?|gaming|echecs|chess|jdr)\b/, "jeux"],
  [/\b(?:tech|code|coding|informatique|dev\w*|hackers?|startups?)\b/, "tech"],
  [/\b(?:theatre|chorales?|choirs?|musique|orchestre|lecture|book|cine\w*|photo\w*|culture\w*|art\w*|impro)\b/, "culture"],
];

const HOME =
  /\b(?:(?:comment|pour) (?:rentrer|revenir)(?! (?:en boite|dans|au club))|rentrer (?:chez|a \d|a la maison|en (?:metro|bus|transports?)|la nuit|tard|apres)|derniers? (?:metros?|trams?|bus|trains?)|last (?:metro|subway|tram|bus|train)|night bus(?:es)?|bus de nuit|pleine lune|(?:metros?|trams?|bus|subway|tcl|transports?)\b.{0,25}\b(?:la nuit|de nuit|at night|jusqu'a quelle heure|how late|until when|ferme\w*|s'arrete\w*|stop|run)|(?:how late|until when|quelle heure).{0,25}\b(?:metro|subway|tram|bus)|get (?:back )?home|get back(?: to| after)?|noctambus)\b/g;

const strip = (text: string, patterns: readonly RegExp[]) => patterns.reduce((left, p) => left.replace(p, " "), text);
const asks = (pattern: RegExp, text: string) => new RegExp(pattern.source).test(text);

export interface Wants {
  readonly events?: { readonly kinds: readonly EventKind[] };
  readonly assos?: readonly Theme[];
  readonly transport: boolean;
  /** Whether what is asked for is not a place at all */
  readonly only: boolean;
  /** The message once these requests are taken out */
  readonly rest: string;
}

/** Reads what one message asks of the agenda, the associations and the night buses (normalized text). */
export function readWants(text: string, hasKind: boolean): Wants {
  const kinds = EVENT_KINDS.filter((k) => asks(k.ask, text));
  const events = kinds.length > 0 || asks(ANY_EVENT, text) ? { kinds } : undefined;

  const languages = asks(LANGUAGES, text);
  // "Un bar erasmus" is a bar; "où rencontrer des étudiants Erasmus" is not.
  const abroad = asks(ABROAD, text) && !hasKind && !events;
  const meet = asks(MEET, text);
  const group = asks(GROUP, text);
  const about = group || meet ? GROUP_THEMES.filter(([ask]) => ask.test(text)).map(([, theme]) => theme) : [];
  const assos: readonly Theme[] | undefined = languages
    ? ["langues", "international"]
    : about.length > 0
      ? about
      : abroad || meet
        ? ["international", "langues"]
        : group
          ? ["international", "culture", "sport", "jeux", "benevolat"]
          : undefined;

  const transport = asks(HOME, text);
  return {
    events,
    assos,
    transport,
    only: Boolean((events && !hasKind) || languages || (assos && !hasKind) || (transport && !hasKind)),
    rest: strip(text, [...kinds.map((k) => k.ask), ANY_EVENT, LANGUAGES, ABROAD, MEET, GROUP, HOME]),
  };
}

const MAX = 6;
const minutes = (hour: string) => Number(hour.slice(0, 2)) * 60 + Number(hour.slice(3, 5));
const hourOf = (time: string) => clock(minutes(time), "fr");
/** One can still walk in so long after the start. */
const LATE = 30;

/** The day an event is on among those asked for, with its session; null when it is on none of them. */
function onDays(e: Evenement, days: readonly string[], from: number, now: Now): Evenement | null {
  if (e.du && e.au) {
    const day = days.find((d) => d >= e.du! && d <= e.au!);
    return day ? { ...e, date: day, heure_debut: "", heure_fin: undefined } : null;
  }
  const session = seancesDe(e).find((s) => {
    if (!days.includes(s.date)) return false;
    if (!s.heure_debut) return true;
    const start = minutes(s.heure_debut);
    if (s.date === now.date && start + LATE < now.minute) return false;
    return start >= from || start < 5 * 60;
  });
  return session ? { ...e, date: session.date, heure_debut: session.heure_debut, heure_fin: session.heure_fin } : null;
}

export interface FoundEvents {
  readonly events: readonly Evenement[];
  /** Words of the request that no event given holds */
  readonly unread: readonly string[];
  readonly days: readonly string[];
  readonly names: string;
}

/** Events for the days asked for, or for the next seven. */
export async function findEvents(kinds: readonly EventKind[], query: PlaceQuery, words: readonly string[], now: Now): Promise<FoundEvents> {
  const days = query.when?.dates ?? Array.from({ length: 7 }, (_, i) => addDays(now.date, i));
  // An hour asked for is the earliest one wants to go; "ce soir" starts at 17:00 as on the agenda.
  const moment = query.when?.moment;
  const from = moment ? Math.min(moment.from, moment.from >= 18 * 60 ? 17 * 60 : moment.from) : 0;
  const { free, wishes } = query.criteria;
  const children = wishes.includes("adapté aux enfants");
  const names = kinds.map((k) => k.name).join(", ") || "événements";

  let all: readonly Evenement[] = [];
  try {
    all = await getEvents({ from: addDays(now.date, now.minute < 5 * 60 ? -1 : 0) });
  } catch (err) {
    console.error("[chat] agenda not read:", err);
  }
  const fitting = all
    .filter(
      (e) =>
        (kinds.length === 0 ||
          kinds.some((k) => !k.not?.includes(e.type) && (k.types?.includes(e.type) || k.categories?.some((c) => e.categories?.includes(c))))) &&
        pourEnfants(e) === children &&
        (!free || e.gratuit === true || (query.criteria.student && e.gratuit_etudiants === true)) &&
        (!query.arrondissements || query.arrondissements.includes(e.zone ?? "")) &&
        (!query.near?.within || (e.coordonnees && metersTo(e.coordonnees, query.near) <= query.near.within))
    )
    .flatMap((e) => onDays(e, days, from, now) ?? []);

  const patterns = words.map((word) => ({ word, pattern: keywordPattern(word) }));
  const holds = (e: Evenement) => {
    const text = normalizeText([e.titre, e.description, e.artiste, e.lieu_nom, ...(e.categories ?? [])].filter(Boolean).join(" "));
    return patterns.filter(({ pattern }) => pattern.test(text)).length;
  };
  const scored = fitting.map((e) => ({ e, score: holds(e), lasting: e.du ? 1 : 0 }));
  const best = scored.sort((a, b) => b.score - a.score || a.lasting - b.lasting || compareEvents(a.e, b.e));
  const exact = best.filter((s) => patterns.length > 0 && s.score > 0);
  const kept = spread((exact.length > 0 ? exact : best).map((s) => s.e), days).slice(0, MAX);
  return { events: kept, unread: exact.length > 0 ? [] : words, days, names };
}

/** Over several days, not only the first one: the first events of each in turn, then in order. */
function spread(events: readonly Evenement[], days: readonly string[]): readonly Evenement[] {
  if (days.length < 2 || events.length <= MAX) return events;
  const per = Math.max(2, Math.ceil(MAX / days.length));
  const chosen = days.flatMap((d) => events.filter((e) => e.date === d).slice(0, per)).slice(0, MAX);
  return chosen.length > 0 ? chosen : events;
}

const NO_FILTER: FiltresGroupes = { theme: null, ouvert: false, gratuit: false, sansFrancais: false, jour: null };

export interface FoundAsso {
  readonly asso: Association;
  /** The next meeting its source lets one work out */
  readonly next?: { readonly date: string; readonly text: string };
}

export function findAssos(themes: readonly Theme[], words: readonly string[], now: Now): readonly FoundAsso[] {
  const all = getAssociations();
  const clockNow = { date: now.date, heure: `${String(Math.floor(now.minute / 60)).padStart(2, "0")}:${String(now.minute % 60).padStart(2, "0")}` };
  const next = new Map<string, FoundAsso["next"]>();
  for (const { date, rendezVous: r, association } of prochains(all, NO_FILTER, clockNow)) {
    if (next.has(association.id)) continue;
    const hours = [r.heure_debut && hourOf(r.heure_debut), r.heure_fin && hourOf(r.heure_fin)].filter(Boolean).join(" à ");
    next.set(association.id, { date, text: [longDate(date), hours, r.quoi.fr, r.lieu, r.note?.fr].filter(Boolean).join(", ") });
  }
  const patterns = words.map(keywordPattern);
  return all
    .filter((a) => themes.includes(a.theme))
    .map((asso) => {
      const text = normalizeText([asso.nom, asso.description.fr, asso.description.en, ...asso.rendez_vous.map((r) => r.quoi.fr)].join(" "));
      const said = patterns.filter((p) => p.test(text)).length;
      const score = said * 4 + (asso.ouvert_a_tous ? 2 : 0) + (next.has(asso.id) ? 2 : 0) + (asso.sans_francais ? 1 : 0) - themes.indexOf(asso.theme);
      return { asso, next: next.get(asso.id), score };
    })
    .sort((a, b) => b.score - a.score || (a.next?.date ?? "9").localeCompare(b.next?.date ?? "9"))
    .slice(0, MAX)
    .map(({ asso, next: meeting }) => ({ asso, ...(meeting && { next: meeting }) }));
}

const EVENT_TYPES: Partial<Record<EventType, string>> = {
  concert: "concert", dj_set: "DJ set", soiree_theme: "soirée", quiz: "quiz", cultural: "culture", student: "étudiant", erasmus: "Erasmus",
  scientific: "sciences", theater: "spectacle", expo: "exposition", festival: "festival", workshop: "atelier", sport: "sport",
};

export function formatEvent(e: Evenement): string {
  const zone = e.zone === "metropole" ? "métropole de Lyon" : e.zone && zoneName(e.zone);
  const hours = [e.heure_debut && hourOf(e.heure_debut), e.heure_fin && hourOf(e.heure_fin)].filter(Boolean).join(" à ");
  const price = e.gratuit ? "gratuit" : [e.prix_entree, e.gratuit_etudiants && "gratuit pour les étudiants"].filter(Boolean).join(", ");
  return [
    `• [event:${e.id}] **${e.titre.replaceAll("*", "")}**`,
    EVENT_TYPES[e.type],
    e.du && e.au ? `du ${longDate(e.du)} au ${longDate(e.au)}, jours et heures d'ouverture à vérifier` : `${longDate(e.date)}, ${hours || "heure non indiquée"}`,
    [e.lieu_nom, zone].filter(Boolean).join(", "),
    price ? `Prix : ${price}` : "Prix non indiqué",
    e.description && e.description.replace(/\s+/g, " ").slice(0, 180),
  ]
    .filter(Boolean)
    .join(" | ");
}

const WEEKLY = (days: readonly number[]) => days.map((d) => weekday(d - 1, "fr")).join(", ");

export function formatAsso({ asso: a, next }: FoundAsso): string {
  const undated = !next && a.rendez_vous[0];
  return [
    `• [asso:${a.id}] **${a.nom}**`,
    fr.student_life.themes[a.theme],
    a.description.fr,
    a.ouvert_a_tous === true ? "ouvert à tous" : a.reserve ? `réservé : ${a.reserve.fr}` : a.ouvert_a_tous === null && "ouverture à tous non précisée",
    a.sans_francais && `Sans parler français : ${a.sans_francais.fr}`,
    next && `Prochain rendez-vous : ${next.text}`,
    undated && `Rendez-vous : ${[undated.quoi.fr, undated.jours && WEEKLY(undated.jours), undated.note?.fr].filter(Boolean).join(", ")} (date à vérifier auprès de l'association)`,
    a.gratuit ? "gratuit" : a.adhesion_eur !== undefined && `adhésion ${a.adhesion_eur} € par an`,
    `vérifié le ${a.verifie_le}`,
  ]
    .filter(Boolean)
    .join(" | ");
}

/** The way home of a night: what TCL writes on its pages, and the day it was read. */
export function formatTransport(query: PlaceQuery, now: Now): string[] {
  const moment = query.when?.moment;
  // "À 3 h", asked in the evening, is dated of the day after: it is still the night of today.
  const small = moment !== undefined && moment.from < 6 * 60;
  const asked = query.when?.dates?.[0];
  const past = now.minute < 6 * 60;
  const date = asked ? (small ? addDays(asked, -1) : asked) : past ? addDays(now.date, -1) : now.date;
  const minute = small ? moment.from + DAY : moment && moment.from >= DAY ? moment.from : !asked && past ? now.minute + DAY : 0;
  const { metroTard, departs } = retour({ date, minute });
  const doubt = soireeDouteuse(date);
  return [
    `Rentrer de nuit en transports, nuit du ${dayName(date)}, d'après les pages de TCL lues le ${longDate(TCL.lu_le)} (${TCL.url}) :`,
    metroTard
      ? "- Métro : les quatre lignes circulent jusqu'à 2 h."
      : "- Métro : TCL annonce 2 h le vendredi et le samedi seulement. Pour cette nuit, l'heure du dernier métro n'est pas connue ici : à regarder à la station ou sur tcl.fr.",
    departs.length > 0
      ? `- Bus de nuit Pleine Lune : ${minute > DEPARTS[0] ? "départs qui restent" : "départs"} de Cordeliers à ${departs.map((d) => clock(d, "fr")).join(", ")}. Quatre lignes : ${LIGNES.join(" ; ")}.`
      : "- Bus de nuit Pleine Lune : pas de départ connu pour cette nuit ou après cette heure. Ils roulent les nuits du jeudi au dimanche, de septembre à juin.",
    ...(doubt ? ["- ⚠ Nuit de fête : le service peut changer, dis-le."] : []),
    "- Le guide n'a rien sur les taxis, les VTC ni les vélos : ne donne ni prix ni durée.",
    "Donne ces horaires, dis qu'ils viennent de TCL et à quelle date ils ont été relevés, et renvoie vers tcl.fr pour vérifier.",
  ];
}

/** The day the agenda was collected, said with every event */
export const agendaReadOn = (): string => longDate(getEtatAgenda().genere_le.slice(0, 10));
