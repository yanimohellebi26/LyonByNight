import en from "../../../messages/en.json";
import fr from "../../../messages/fr.json";
import { getAssociations } from "@/lib/data/agenda";
import { EMPTY, words } from "@/lib/guide/search";
import { normalizeText } from "@/lib/search/keywords";
import { loadPractical } from "@/lib/visite/load";

/** What the search finds beside places and events: associations, tickets, rules of the city. */

export interface PageResult {
  readonly id: string;
  readonly href: string;
  readonly title: string;
  readonly detail: string;
}

export interface PageResults {
  readonly groups: readonly PageResult[];
  readonly practical: readonly PageResult[];
  /** The words name one of these pages: it answers before any place. */
  readonly sure: boolean;
}

type Lang = "fr" | "en";
const MESSAGES = { fr, en };
const MAX = 4;

/** Parts of the site by the words people use for them; tested without accents. */
const MEET: readonly (readonly [ask: RegExp, href: string, title: (m: typeof fr) => string])[] = [
  [
    /\b(?:language (?:exchanges?|cafes?|partners?)|(?:echanges?|cafes?) (?:de |des )?(?:langues?|linguistiques?)|tandems?|(?:practi[cs]e|learn|parler|pratiquer|apprendre) (?:l'|le )?(?:french|english|francais|anglais|espagnol|spanish))\b/,
    "/rencontrer#langues",
    (m) => m.meet.section.langues,
  ],
  [/\b(?:erasmus|international students?|etudiants? (?:etrangers?|internationaux))\b/, "/rencontrer#international", (m) => m.meet.section.international],
  [
    /\b(?:rencontrer (?:du monde|des gens)|(?:se )?faire des amis|meet(?:ing)? people|mak(?:e|ing) friends)\b/,
    "/rencontrer",
    (m) => m.meet.title,
  ],
  [/\b(?:associations?|student (?:groups?|clubs?|societ(?:y|ies)))\b/, "/vie-etudiante", (m) => m.student_life.title],
];

const PRACTICAL: readonly (readonly [ask: RegExp, id: string])[] = [
  [
    /\b(?:(?:transport|metro|bus|tram|subway) (?:cards?|pass(?:es)?|tickets?)|(?:cartes?|tickets?|titres?|pass) (?:de )?(?:transports?|metro|bus|tram|tcl)|abonnements?|tcl|public transport|transports? en commun)\b/,
    "tcl-tickets",
  ],
  [/\b(?:rhonexpress|(?:aeroport|airport)\w*)\b/, "rhonexpress"],
  [/\b(?:velo'?v|velos? en libre.service|(?:bike|velo) (?:sharing|rental|partage)|shared bikes?|louer un velo)\b/, "velov"],
  [/\b(?:navigone|navette fluviale|river shuttle)\b/, "navigone"],
  [/\blyon city card\b/, "lyon-city-card"],
];
const NIGHT_HOME = /\b(?:derniers? metros?|last metro|bus de nuit|night bus(?:es)?|pleine lune|rentrer la nuit|metro de nuit)\b/;

/** Every word typed starts a word of the text. */
function holds(text: string, query: string): boolean {
  const typed = words(query).trim().split(" ").filter((w) => w.length > 1 && !EMPTY.test(w));
  const all = words(text);
  return typed.length > 0 && typed.every((w) => all.includes(` ${w}`));
}

const short = (text: string, max = 90) => (text.length <= max ? text : `${text.slice(0, max).replace(/\s+\S*$/, "")}…`);

export function searchPages(query: string, lang: Lang): PageResults {
  const text = normalizeText(query);
  if (text.length < 2) return { groups: [], practical: [], sure: false };
  const m = MESSAGES[lang];

  const topic = MEET.find(([ask]) => ask.test(text));
  const groups: PageResult[] = topic
    ? [{ id: topic[1], href: topic[1], title: topic[2](m), detail: lang === "fr" ? fr.meet.meta_title : en.meet.meta_title }]
    : [];
  for (const a of getAssociations()) {
    const said = [a.nom, a.description.fr, a.description.en, ...a.rendez_vous.flatMap((r) => [r.quoi.fr, r.quoi.en])];
    if (!holds(said.join(" "), query)) continue;
    groups.push({
      id: a.id,
      href: `/vie-etudiante?theme=${a.theme}#${a.id}`,
      title: a.nom,
      detail: short(a.description[lang]),
    });
  }

  const wanted = PRACTICAL.flatMap(([ask, id]) => (ask.test(text) ? [id] : []));
  const practical: PageResult[] = NIGHT_HOME.test(text)
    ? [{ id: "rentrer", href: "/ce-soir#rentrer", title: m.tonight.home_title, detail: m.tonight.night_bus }]
    : [];
  const entries = loadPractical();
  const named = entries.filter((p) => !wanted.includes(p.id) && holds(`${p.titre_fr} ${p.titre_en}`, query));
  for (const p of [...wanted.flatMap((id) => entries.find((e) => e.id === id) ?? []), ...named]) {
    practical.push({
      id: p.id,
      href: `/visiter#${p.id}`,
      title: p[`titre_${lang}`],
      detail: short(p[`description_${lang}`]),
    });
  }

  return {
    groups: groups.slice(0, MAX),
    practical: practical.slice(0, MAX),
    sure: Boolean(topic) || wanted.length > 0 || NIGHT_HOME.test(text),
  };
}
