import { describe, expect, it } from "vitest";
import { getGuide } from "@/lib/data/guide";
import { parseConversation } from "@/lib/rag/query";
import { formatLieu } from "@/lib/rag/retriever";
import { describeWhen, mergeWhen, readWhen, stateOf, stateOn, type Now } from "@/lib/rag/when";
import { normalizeText } from "@/lib/search/keywords";
import type { Lieu } from "@/types/guide";

/** A Wednesday, three in the afternoon */
const NOW: Now = { date: "2027-01-13", minute: 15 * 60 };
const read = (text: string, now = NOW) => readWhen(normalizeText(text), now);
/** "2027-01-18 720-840": the days, then the stretch when there is one */
const short = (text: string, now = NOW) => {
  const { dates = [], moment } = read(text, now).when;
  return [dates.join(","), moment && `${moment.from}-${moment.to}`].filter(Boolean).join(" ");
};

describe("readWhen", () => {
  it.each([
    ["un restaurant ouvert lundi midi", "2027-01-18 720-840"],
    ["a museum open on Tuesday", "2027-01-19"],
    ["ce soir", "2027-01-13 1140-1680"],
    ["tonight", "2027-01-13 1140-1680"],
    ["demain", "2027-01-14"],
    ["après-demain matin", "2027-01-15 480-720"],
    ["the day after tomorrow", "2027-01-15"],
    ["tomorrow evening", "2027-01-14 1140-1680"],
    ["cet après-midi", "2027-01-13 840-1080"],
    ["ce week-end", "2027-01-16,2027-01-17"],
    ["samedi ou dimanche", "2027-01-16,2027-01-17"],
    ["dans 3 jours", "2027-01-16"],
    ["où déjeuner dimanche ?", "2027-01-17 720-840"],
    ["dinner on Friday", "2027-01-15 1140-1680"],
    ["petit déjeuner samedi", "2027-01-16 480-720"],
    ["le 2 février", "2027-02-02"],
    ["le 1er mai", "2027-05-01"],
    ["on February 2nd", "2027-02-02"],
    ["the 3rd of March 2027", "2027-03-03"],
    ["le 10 janvier", "2028-01-10"],
    ["le 24/01", "2027-01-24"],
    ["le lundi 18 janvier", "2027-01-18"],
    ["lundi 25", "2027-01-25"],
    ["le 28", "2027-01-28"],
    ["à Noël", "2027-12-25"],
    ["on New Year's Eve", "2027-12-31"],
    ["vendredi à 22h", "2027-01-15 1320-1350"],
    ["Friday at 9pm", "2027-01-15 1260-1290"],
    ["at 9:30 pm on Friday", "2027-01-15 1290-1320"],
    ["demain à 8h", "2027-01-14 480-510"],
    ["ce soir à 8h", "2027-01-13 1200-1230"],
    ["demain jusqu'à 20h", "2027-01-14 1170-1200"],
    ["samedi de 14h à 16h", "2027-01-16 840-960"],
    ["samedi après 22h", "2027-01-16 1320-1380"],
    ["vendredi jusqu'à 2h du matin", "2027-01-15 1530-1560"],
    ["vendredi 20h30", "2027-01-15 1230-1260"],
    ["museum tomorrow 10am", "2027-01-14 600-630"],
    ["mardi 19h-22h", "2027-01-19 1140-1320"],
    ["cinema tonight at 8", "2027-01-13 1200-1230"],
    ["where to eat at midnight on Friday", "2027-01-15 1440-1470"],
    ["un café ouvert à 7h", "2027-01-14 420-450"],
    ["ouvert maintenant", "2027-01-13 900-930"],
    ["open right now", "2027-01-13 900-930"],
    ["un bar ouvert tard", "1440-1470"],
    ["a bar open late", "1440-1470"],
    ["un café ouvert le soir", "1140-1680"],
    ["un bar dans 2 heures", "2027-01-13 1020-1050"],
    ["open in an hour", "2027-01-13 960-990"],
    ["un restaurant pour la Saint-Valentin", "2027-02-14"],
    ["Valentine's day dinner", "2027-02-14 1140-1680"],
  ])("%s", (text, expected) => {
    expect(short(text)).toBe(expected);
  });

  it.each([
    "une boîte de nuit",
    "a night club",
    "une soirée entre amis",
    "un marché de Noël",
    "a Christmas market",
    "une salle ouverte 24/7",
    "une visite de 2h",
    "un escape game de 60 minutes à 10 min à pied",
    "an escape game for 2 hours",
    "un bar dans le 7e",
    "on est 12",
    "un premier verre",
    "Mardi Gras",
    "un brunch",
    "près de la place du 8 mai 1945",
  ])("no day and no time in %s", (text) => {
    expect(read(text).when).toEqual({});
  });

  it("takes the coming weekday, and the next week's once the time has passed", () => {
    expect(short("mercredi soir")).toBe("2027-01-13 1140-1680");
    expect(short("mercredi matin")).toBe("2027-01-20 480-720");
    expect(short("next Wednesday")).toBe("2027-01-20");
    expect(short("this weekend", { date: "2027-01-17", minute: 600 })).toBe("2027-01-17");
    expect(short("next weekend", { date: "2027-01-17", minute: 600 })).toBe("2027-01-23,2027-01-24");
  });

  it("counts the small hours with the night before", () => {
    const late = { date: "2027-01-16", minute: 60 };
    expect(short("ce soir", late)).toBe("2027-01-15 1140-1680");
    expect(short("ouvert maintenant", late)).toBe("2027-01-15 1500-1530");
  });

  it("tells every Sunday from the coming one", () => {
    for (const text of ["ouvert le dimanche", "les dimanches", "open on Sundays", "every Sunday"])
      expect(read(text).when, text).toMatchObject({ dates: ["2027-01-17"], weekly: true });
    for (const text of ["ouvert dimanche", "open on Sunday", "dimanche prochain"])
      expect(read(text).when.weekly, text).toBe(false);
  });

  it("gives back the text without the date", () => {
    expect(read("un bar le 2 janvier dans le 7e").rest).toBe("un bar dans le 7e");
    expect(read("a bar on January 2nd").rest).toBe("a bar on");
  });
});

it("a later message changes the day or the time, and keeps the other", () => {
  const after = (...texts: string[]) =>
    texts.map((t) => read(t).when).reduce<ReturnType<typeof mergeWhen>>((before, next) => mergeWhen(before, next), undefined);
  expect(describeWhen(after("lundi midi", "et mardi ?")!)).toBe("mardi 19 janvier 2027, midi");
  expect(describeWhen(after("lundi midi", "plutôt le soir")!)).toBe("lundi 18 janvier 2027, soir");
  expect(describeWhen(after("lundi midi", "dans le 7e")!)).toBe("lundi 18 janvier 2027, midi");
  expect(describeWhen(after("ouvert maintenant", "et demain ?")!)).toBe("jeudi 14 janvier 2027");
  expect(after("un bar", "dans le 7e")).toBeUndefined();
});

describe("state of a place", () => {
  const D = 1440;
  const place = (more: Partial<Lieu>): Lieu => ({ ...getGuide()[0], visite: null, horaires_osm: null, horaires_a_verifier: false, ...more });
  /** Tuesday to Saturday, 12:00 to 14:00 and 19:00 to 23:00 */
  const table = place({
    ouvertures: [1, 2, 3, 4, 5].flatMap((d) => [[d * D + 720, d * D + 840] as const, [d * D + 1140, d * D + 1380] as const]),
  });
  const state = (lieu: Lieu, text: string, now = NOW) => stateOf(lieu, read(text, now).when, now);

  it("reads the hours of the day and time asked for, not today's", () => {
    expect(state(table, "lundi midi")).toBe("closed");
    expect(state(table, "mardi midi")).toBe("open");
    expect(state(table, "mardi après-midi")).toBe("closed");
    expect(state(table, "vendredi à 22h")).toBe("open");
    expect(state(table, "vendredi à 23h")).toBe("closed");
    expect(state(table, "maintenant")).toBe("closed");
    expect(state(table, "dimanche ou mardi")).toBe("open");
  });

  it("never guesses the hours it does not have", () => {
    expect(state(place({ ouvertures: null }), "lundi midi")).toBe("unknown");
    expect(state(place({ ouvertures: null }), "tard")).toBe("unknown");
  });

  it("follows a night past midnight, and past the end of the week", () => {
    const club = place({ ouvertures: [[5 * D + 1380, 6 * D + 300], [6 * D + 1380, 7 * D + 300]] });
    expect(state(club, "samedi soir")).toBe("open");
    expect(state(club, "tard samedi")).toBe("open");
    expect(state(club, "tard dimanche")).toBe("open");
    expect(state(club, "vendredi soir")).toBe("closed");
    expect(state(club, "ouvert maintenant", { date: "2027-01-18", minute: 120 })).toBe("open");
  });

  it("does not count what is already over today", () => {
    expect(state(table, "aujourd'hui")).toBe("open");
    expect(state(table, "aujourd'hui", { date: "2027-01-13", minute: 23 * 60 + 5 })).toBe("closed");
  });

  it("asks to check on public holidays, and says closed when the record does", () => {
    const everyDay = [0, 1, 2, 3, 4, 5, 6].map((d) => [d * D + 600, d * D + 1080] as const);
    const now = { date: "2026-12-20", minute: 600 };
    expect(state(place({ ouvertures: everyDay }), "le 25 décembre", now)).toBe("check");
    expect(state(place({ ouvertures: everyDay }), "le 24 décembre", now)).toBe("check");
    expect(state(place({ ouvertures: everyDay, horaires_osm: "Mo-Su 10:00-18:00; PH off" }), "le 25 décembre", now)).toBe("closed");
    const museum = getGuide().find((l) => /25 décembre/.test(l.visite?.fermetures ?? "") && l.ouvertures)!;
    expect(stateOn(museum, {}, "2026-12-25", now)).toBe("closed");
  });

  it("asks to check when the hours are disputed, whether a day is named or not, and says why", () => {
    const site = { url: "https://ex.fr", lu_le: "2026-12-25" };
    const doubtful = { ...table, horaires_a_verifier: true, horaires_site: site };
    for (const text of ["mardi midi", "le mardi midi", "tard"]) expect([text, state({ ...table, ouvertures: [[0, 7 * D]] }, text)]).toEqual([text, "open"]);
    for (const text of ["mardi midi", "le mardi midi", "tard"]) expect([text, state({ ...doubtful, ouvertures: [[0, 7 * D]] }, text)]).toEqual([text, "check"]);
    expect(state(doubtful, "lundi midi")).toBe("closed");

    const line = (lieu: Lieu, text: string) => formatLieu(lieu, parseConversation([text], NOW), NOW);
    expect(line(doubtful, "mardi midi")).toContain("À VÉRIFIER mardi 19 janvier 2027 (le site du lieu donne d'autres horaires)");
    expect(line({ ...doubtful, horaires_site: undefined }, "tard")).toContain("À VÉRIFIER (sources qui se contredisent), semaine ordinaire");
    expect(line({ ...table, fermeture_signalee: { date: "2026-10-01", url: site.url } }, "mardi midi")).toContain("FERMETURE SIGNALÉE par le registre des entreprises le 2026-10-01, non confirmée");
    expect(line(table, "mardi midi")).not.toMatch(/VÉRIFIER|FERMETURE/);
  });

  it("says closed for the days its own hours leave out: holidays, season, works", () => {
    const everyDay = [0, 1, 2, 3, 4, 5, 6].map((d) => [d * D + 600, d * D + 1080] as const);
    const now = { date: "2026-12-25", minute: 900 };
    const osm = place({ ouvertures: everyDay, horaires_osm: "Mo-Su 10:00-18:00; 2026 Dec 21-2026 Dec 30 off" });
    expect(state(osm, "lundi", now)).toBe("closed");
    expect(state(osm, "le 4 janvier", now)).toBe("open");
    // Every Monday is another question than this one.
    expect(state(osm, "le lundi", now)).toBe("open");

    const text = place({ ouvertures: everyDay, horaires_osm: "Mo-Su 10:00-18:00", horaires_texte: "Tous les jours de 10h à 18h. Fermé du 21/12/26 AU 10/03/27." });
    expect(state(text, "le 15 février", now)).toBe("closed");
    expect(state(text, "le lundi", now)).toBe("closed");
    expect(state(text, "le 11 mars", now)).toBe("open");

    const works = place({ ouvertures: null, horaires_texte: "Fermé temporairement. Réouverture en 2028" });
    expect(state(works, "demain", now)).toBe("closed");
    expect(state(works, "tard", now)).toBe("closed");
    expect(state(works, "le 3 mars 2028", now)).toBe("unknown");
  });
});
