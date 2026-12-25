import type { createTranslator } from "next-intl";
import type fr from "../../../messages/fr.json";
import type { Lieu, Ouverture } from "@/types/guide";
import { formatDay } from "@/lib/calendar/paris";
import { plages } from "@/lib/soir/soiree";
import { haversineDistance } from "@/lib/utils/geo";
import { DAY, lyonDate } from "./hours";
import { clock, euros, weekday } from "./line";
import { FUNICULAR, STATIONS } from "./stations";
import { estRecent } from "./tarifs";

export type PhraseTranslator = ReturnType<typeof createTranslator<typeof fr, "phrase">>;

/** Genres that have a noun of their own in the sentence; the others are said by the line under it. */
const NOUNS = [
  "pub",
  "club",
  "strip-club",
  "bouchon",
  "cafe",
  "cafe-wifi",
  "restauration-rapide",
  "boulangerie",
  "marche",
  "chocolatier",
  "glacier",
] as const;
/** What a bar is before being a bar. */
const BARS = ["cocktails", "vins", "bieres", "karaoke", "jeux", "lgbt", "etudiant"] as const;
const SETTINGS = ["peniche", "rooftop"] as const;
/** Cuisines said by an adjective: "Restaurant italien", "Italian restaurant". */
const CUISINES =
  /^(french|italian|lebanese|asian|japanese|indian|vietnamese|mexican|chinese|thai|mediterranean|turkish|korean|american|irish|oriental|middle_eastern|argentinian|greek|german|african|armenian|georgian|syrian|brazilian|portuguese|latin_american|afghan|nepalese|venezuelan|russian|ukrainian|guinean|algerian|malaysian)$/;

const METRO_MAX = 0.6;
const GUIDES_NAMED = 2;
/** Monday 4 January 2027: any ordinary week will do. */
const WEEK_DATES = Array.from({ length: 7 }, (_, d) => `2027-01-0${4 + d}`);

/** The days (0 = Monday) on which one of the ranges meets the condition, with that range. */
function daysWith(hours: readonly Ouverture[], test: (range: Ouverture) => boolean): Map<number, Ouverture> {
  return new Map(
    WEEK_DATES.flatMap((date, d) => {
      const range = plages(hours, date).find(test);
      return range ? [[d, range] as const] : [];
    }),
  );
}

const covers =
  (minute: number) =>
  ([start, end]: Ouverture) =>
    start <= minute && end > minute;
/** Open at half past eight, or opening later the same night. */
const inEvening = ([start, end]: Ouverture) => end > 20.5 * 60 && start < DAY + 120 && end - start < DAY;

/** The day each run of days starts on: "du jeudi au lundi" crosses the week and is one run. */
const runs = (days: readonly number[]) => days.filter((d) => !days.includes((d + 6) % 7));
/** Three days or more, that only a list of names can say. */
const scattered = (days: readonly number[]) => days.length > 2 && days.length < 6 && runs(days).length > 1;

/** "tous les jours sauf le lundi", "du mardi au samedi", "le jeudi et le samedi". */
function daysText(days: readonly number[], t: PhraseTranslator, locale: string): string {
  const name = (d: number) => weekday(d, locale);
  const on = (d: number) => t("on_day", { day: name(d) });
  if (days.length === 7) return t("every_day");
  if (days.length === 6) return t("every_day_but", { day: name([0, 1, 2, 3, 4, 5, 6].find((d) => !days.includes(d))!) });
  const starts = runs(days);
  if (starts.length === 1 && days.length > 2)
    return t("from_day_to_day", { from: name(starts[0]), to: name((starts[0] + days.length - 1) % 7) });
  return new Intl.ListFormat(locale).format(days.map(on));
}

function hoursText(lieu: Lieu, t: PhraseTranslator, locale: string): string | null {
  const { ouvertures } = lieu;
  if (!ouvertures?.length || lieu.horaires_a_verifier || ouvertures.some(([a, b]) => b - a >= DAY)) return null;
  const say = (days: Map<number, Ouverture>) => daysText([...days.keys()], t, locale);

  if (lieu.univers === "sortir") {
    const nights = daysWith(ouvertures, inEvening);
    if (nights.size === 0) return null;
    // "23:59" is how some sources write midnight.
    const ends = [...new Set([...nights.values()].map(([, end]) => (end % DAY === DAY - 1 ? end + 1 : end)))].sort((a, b) => a - b);
    const off = [0, 1, 2, 3, 4, 5, 6].filter((d) => !nights.has(d));
    const days =
      off.length === 0
        ? t("every_evening")
        : off.length === 1
          ? t("every_evening_but", { day: weekday(off[0], locale) })
          : t(nights.size < 3 || scattered([...nights.keys()]) ? "evenings_list" : "evenings", { days: say(nights) });
    const [first, last] = [clock(ends[0], locale), clock(ends.at(-1)!, locale)];
    return ends.length === 1
      ? t("until", { days, time: first })
      : t("until_varies", { days, first, last, two: ends.length === 2 ? "yes" : "no" });
  }
  if (lieu.genres[0] === "restaurant" || lieu.genres[0] === "bouchon") {
    const noon = daysWith(ouvertures, covers(12.75 * 60));
    const evening = daysWith(ouvertures, covers(20.25 * 60));
    if (noon.size === 0 && evening.size === 0) return null;
    if (evening.size === 0) return t("lunch", { days: say(noon) });
    if (noon.size === 0) return t("dinner", { days: say(evening) });
    if ([...noon.keys()].join() === [...evening.keys()].join()) return t("lunch_and_dinner", { days: say(noon) });
    if (scattered([...noon.keys()])) return t("some_lunches", { days: say(evening) });
    return t("lunch_then_dinner", { noon: say(noon), evening: say(evening) });
  }
  const open = daysWith(ouvertures, ([start, end]) => start >= 0 && start < DAY && end > start);
  return open.size ? t("open_days", { days: say(open) }) : null;
}

function kindText({ genres, cuisine, univers }: Lieu, t: PhraseTranslator, cuisineName: (id: string) => string) {
  const noun = NOUNS.find((g) => genres.includes(g));
  if (noun) return t(`noun_${noun}`);
  if (genres.includes("restaurant") && univers === "manger") {
    const known = cuisine.find((c) => CUISINES.test(c));
    return known ? t("restaurant_of", { cuisine: cuisineName(known) }) : t("noun_restaurant");
  }
  if (!genres.includes("bar")) return null;
  const bar = BARS.find((g) => genres.includes(g));
  return bar ? t(`bar_${bar}`) : t("noun_bar");
}

/** Metro only: the two funiculars are another way to travel. */
function metroText({ coordonnees: { lat, lng } }: Lieu, t: PhraseTranslator): string | null {
  const near = STATIONS.filter((s) => !FUNICULAR.includes(s.nom))
    .map((s) => ({ nom: s.nom, km: haversineDistance(lat, lng, s.lat, s.lng) }))
    .sort((a, b) => a.km - b.km)[0];
  return near.km <= METRO_MAX
    ? t("metro", { meters: Math.max(50, Math.round(near.km * 20) * 50), station: near.nom })
    : null;
}

/**
 * What a place is, when it opens, what it costs and who names it, in one or two
 * sentences made of the fields of its record, nothing else. Null for the places
 * a kind and an address would only repeat, and outside bars and restaurants.
 */
export function placePhrase(
  lieu: Lieu,
  t: PhraseTranslator,
  cuisineName: (id: string) => string,
  locale: string,
  today = lyonDate(),
): string | null {
  const kind = kindText(lieu, t, cuisineName);
  if (!kind || (lieu.univers !== "sortir" && lieu.univers !== "manger")) return null;
  const hours = hoursText(lieu, t, locale);
  const { tarif } = lieu;
  const pint =
    tarif?.pinte !== undefined && estRecent(tarif, today)
      ? t("pint", {
          price: euros(tarif.pinte, locale),
          date: formatDay(tarif.releve_le, locale, { month: "long", year: "numeric" }),
        })
      : null;
  const guides = [...new Set(lieu.guides.map((g) => g.nom))];
  const named = guides.length > GUIDES_NAMED + 1 ? guides.slice(0, GUIDES_NAMED) : guides;
  const others = guides.length - named.length;
  const cited = guides.length
    ? t("cited", {
        guides: new Intl.ListFormat(locale).format([...named, ...(others ? [t("others", { count: others })] : [])]),
      })
    : null;
  // A kind and a place, that the lines around already give, do not make a sentence.
  if (!hours && !pint && !cited) return null;

  const setting = SETTINGS.find((g) => lieu.genres.includes(g));
  const concerts = lieu.genres.includes("concert");
  const terrace = lieu.terrasse && setting !== "rooftop";
  const extras = [
    setting && t(`setting_${setting}`),
    terrace && concerts ? t("with_both") : terrace ? t("with_terrace") : concerts && t("with_concerts"),
  ].filter(Boolean);
  const what = [kind, ...extras].join(" ");
  const first = [[what, metroText(lieu, t)].filter(Boolean).join(" "), hours].filter(Boolean).join(", ");
  return [first, pint, cited].filter(Boolean).map((s) => `${s}.`).join(" ");
}
