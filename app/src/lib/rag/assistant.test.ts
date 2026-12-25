import { describe, expect, it } from "vitest";
import { seancesDe } from "@/lib/agenda/filtres";
import { addDays } from "@/lib/calendar/paris";
import { getEtatAgenda } from "@/lib/data/agenda";
import { getEvents } from "@/lib/data/events";
import { citedIn, prepare } from "@/lib/rag/assistant";
import { rangesOfDay } from "@/lib/guide/hours";
import { weekdayOf } from "@/lib/visite/calendar";
import type { Turn } from "@/lib/rag/query";

const friday = { date: "2027-01-15", minute: 18 * 60 };
const ask = (now: { date: string; minute: number }, ...turns: (string | Turn)[]) =>
  prepare(turns.map((t) => (typeof t === "string" ? { text: t } : t)), now);

describe("events", () => {
  // The agenda only holds what is to come: asked the day after it was collected.
  const now = { date: addDays(getEtatAgenda().genere_le.slice(0, 10), 1), minute: 10 * 60 };

  it("gives concerts of the days asked for, with the day the agenda was read", async () => {
    const { events, context } = await ask(now, "un concert cette semaine");
    expect(events.length).toBeGreaterThan(0);
    for (const e of events) {
      expect(e.categories, e.titre).toContain("concert");
      expect(e.date >= now.date && e.date <= addDays(now.date, 7), e.date).toBe(true);
      expect(context).toContain(`[event:${e.id}]`);
    }
    expect(context).toMatch(/agenda relevé le \S+ \d+ \S+ 20\d\d/);
  });

  it("gives the session of the day asked for, not the next one", async () => {
    const all = await getEvents({ from: now.date });
    const again = all.find((e) => !e.du && e.categories?.includes("concert") && seancesDe(e).length > 1);
    if (!again) return; // the agenda of the week may have none
    const second = seancesDe(again)[1].date;
    const [, month, day] = second.split("-").map(Number);
    const { events } = await ask(now, `un concert le ${day}/${month}`);
    expect(events.every((e) => e.date === second)).toBe(true);
  });

  it("says so when the agenda has nothing of the kind", async () => {
    const { events, context } = await ask({ date: "2030-01-15", minute: 600 }, "un concert demain");
    expect(events).toEqual([]);
    expect(context).toContain("L'agenda ne contient aucun événement de ce genre (concerts)");
  });

  it("keeps to events when only the day changes", async () => {
    const { events } = await ask(now, "un concert demain", { text: "et après-demain ?", cited: [] });
    expect(events.every((e) => e.date === addDays(now.date, 2) && e.categories?.includes("concert"))).toBe(true);
  });

  it("answers about an event just cited", async () => {
    const { events } = await ask(now, "un concert cette semaine");
    const cited = events.map((e) => `event:${e.id}`);
    const next = await ask(now, "un concert cette semaine", { text: "le deuxième est à quelle heure ?", cited });
    expect(next.events.map((e) => e.id)).toEqual([events[1].id]);
    expect(next.places).toEqual([]);
  });
});

describe("the way home at night", () => {
  it("gives the night buses still to come, their source and the day it was read", async () => {
    const { transport, context, places } = await ask(friday, "comment rentrer à 3h du matin ?");
    expect(transport).toBe(true);
    expect(places).toEqual([]);
    expect(context).toContain("vendredi 15 janvier 2027");
    expect(context).toMatch(/départs qui restent de Cordeliers à 3\u00a0h\u00a040, 4\u00a0h\u00a050\./);
    expect(context).toContain("tcl.fr");
    expect(context).toContain("24 décembre 2026");
  });

  it("does not make up a last metro on a weekday", async () => {
    const { context } = await ask({ date: "2027-01-12", minute: 1200 }, "what time is the last metro?");
    expect(context).toContain("l'heure du dernier métro n'est pas connue");
    expect(context).toContain("pas de départ connu");
  });

  it("still looks for a place when one is asked for", async () => {
    expect((await ask(friday, "un bar pour rencontrer du monde")).places.length).toBeGreaterThan(0);
  });
});

describe("associations", () => {
  it("answers those who want to meet people, or to speak a language", async () => {
    for (const text of ["où rencontrer d'autres étudiants Erasmus ?", "language exchange", "un bar pour pratiquer l'anglais"]) {
      const { assos, context } = await ask(friday, text);
      expect(assos.length, text).toBeGreaterThan(0);
      expect(assos.every(({ asso }) => ["international", "langues"].includes(asso.theme)), text).toBe(true);
      expect(context).toContain(`vérifié le ${assos[0].asso.verifie_le}`);
    }
  });

  it("does not take a running club for a night club", async () => {
    const { assos, places } = await ask(friday, "un club de course à pied");
    expect(assos[0].asso.theme).toBe("sport");
    expect(places.some((p) => p.lieu.genres.includes("club"))).toBe(false);
  });

  it("does not take a group of friends for an association", async () => {
    expect((await ask(friday, "un bar pour un groupe de 12 personnes")).assos).toEqual([]);
  });
});

describe("an evening of several stops", () => {
  const openAt = (hours: readonly (readonly [number, number])[] | null, date: string, at: number) =>
    hours === null || rangesOfDay(hours as never, weekdayOf(date)).some(([a, b]) => a <= at && at < b);

  it.each([
    ["on est 5, bowling puis resto puis bar, tu nous fais un programme ?", ["loisirs", "manger", "sortir"]],
    ["un resto puis un bar puis un club samedi", ["manger", "sortir", "sortir"]],
    ["resto italien et ensuite un karaoké samedi soir", ["manger", "sortir"]],
    ["plan my evening in Croix-Rousse", ["manger", "sortir"]],
  ])("%s", async (text, parts) => {
    const { evening, context } = await ask(friday, text);
    expect(evening!.steps.map((s) => s.found.lieu.univers)).toEqual(parts);
    let last = 0;
    for (const { found, at, leg } of evening!.steps) {
      expect(at).toBeGreaterThan(last);
      expect(openAt(found.lieu.ouvertures, evening!.date, at), `${found.lieu.nom} at ${at}`).toBe(true);
      if (last > 0) expect(leg!.minutes).toBeGreaterThan(0);
      last = at;
    }
    expect(context.match(/^Étape \d, vers/gm)).toHaveLength(parts.length);
    expect(context).toMatch(/trajet depuis l'étape 1 : (?:à pied|en transports), environ/);
  });

  it("is moved to another day by a later message", async () => {
    const { evening } = await ask(friday, "un resto puis un bar samedi", "et dimanche ?");
    expect(evening!.date).toBe("2027-01-17");
    expect(evening!.steps).toHaveLength(2);
  });

  it("is not read where one place is asked for", async () => {
    for (const text of ["un bar avec un billard et un burger", "un resto avant d'aller en boîte", "a bar after dinner", "un restaurant ou un bar"])
      expect((await ask(friday, text)).evening, text).toBeNull();
    expect((await ask(friday, "un resto avant d'aller en boîte")).places.every((p) => p.lieu.univers === "manger")).toBe(true);
  });
});

describe("citedIn", () => {
  it("reads the marks of an answer in order, once each", () => {
    expect(citedIn("[id:a] **A** : x\n\n[event:b] **B** : y\n\n[id:a] **A**, [asso:c] **C**")).toEqual(["a", "event:b", "asso:c"]);
  });
});
