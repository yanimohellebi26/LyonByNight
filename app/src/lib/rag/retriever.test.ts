import { describe, it, expect } from "vitest";
import { getGuide, getLieu } from "@/lib/data/guide";
import { GENRES } from "@/lib/guide/genres";
import { formatRetrievalForContext, retrieveLieux } from "@/lib/rag/retriever";
import { parseConversation } from "@/lib/rag/query";
import type { Lieu } from "@/types/guide";

const read = (...messages: string[]) => parseConversation(messages);

describe("parseConversation", () => {
  it.each([
    ["dans le 2ème", ["2e"]],
    ["dans le 2e arrondissement", ["2e"]],
    ["le deuxième", ["2e"]],
    ["69001", ["1er"]],
    ["1er ou 4e", ["1er", "4e"]],
    ["Lyon 7", ["7e"]],
    ["in the 3rd", ["3e"]],
    ["sur les pentes de la Croix-Rousse", ["1er"]],
    ["à Villeurbanne", ["villeurbanne"]],
    ["pour un 1er rendez-vous", undefined],
    ["un premier verre", undefined],
    ["ouvert jusqu'à 3h, on est 12", undefined],
  ])("zone of %j", (text, expected) => {
    expect(read(text).arrondissements).toEqual(expected);
  });

  it.each([
    ["un musée", { genres: ["musee"] }],
    ["a climbing gym", { genres: ["escalade"] }],
    ["une salle de sport", { genres: ["salle-de-sport"] }],
    ["un café pour travailler", { genres: ["cafe-wifi", "coworking"] }],
    ["manger dans un bouchon", { genres: ["bouchon"], univers: undefined }],
    ["restaurant italien", { univers: ["manger"], cuisine: ["italian"] }],
    ["un bar jazz", { type: "bar", genres: undefined, themes: ["jazz"] }],
    ["un bar ou un club", { type: undefined }],
  ])("kind of place in %j", (text, expected) => {
    expect(read(text)).toMatchObject(expected);
  });

  it("only reads kinds the guide has", () => {
    const known = new Set(Object.values(GENRES).flat());
    const asked = ["musée cinéma théâtre opéra galerie", "traboule église fresque monument", "piscine basket skate"];
    for (const text of asked) for (const genre of read(text).genres ?? []) expect(known).toContain(genre);
  });

  it("takes a low price as a preference, and the time as asked", () => {
    for (const text of ["bar pas cher", "un truc abordable", "a cheap bar", "petit budget"])
      expect(read(text).criteria.cheap, text).toBe(true);
    expect(read("un bar").criteria.cheap).toBe(false);
    expect(read("un club ouvert tard").when?.moment?.name).toBe("après minuit");
    expect(read("un café ouvert maintenant").when?.moment?.name).toBe("maintenant");
    expect(read("un café").when).toBeUndefined();
  });

  it("does not take a date for a district, nor a month for a name", () => {
    for (const text of ["un musée ouvert le 1er janvier", "a museum open on January 2nd", "un musée le 3 mars"])
      expect(read(text), text).toMatchObject({ genres: ["musee"], arrondissements: undefined, words: [] });
    expect(read("un bar dans le 2e le 1er février").arrondissements).toEqual(["2e"]);
  });

  it("keeps the evening they are planning when the search changes", () => {
    expect(read("un restaurant samedi soir", "puis un bar jazz").when?.moment?.name).toBe("soir");
    expect(read("un restaurant samedi midi", "et dimanche ?")).toMatchObject({ univers: ["manger"] });
  });

  it("keeps earlier constraints in a follow-up", () => {
    expect(read("un bar jazz dans le 1er", "et moins cher ?")).toMatchObject({
      type: "bar",
      arrondissements: ["1er"],
      themes: ["jazz"],
      criteria: { cheap: true },
    });
    expect(read("un musée", "et dans le 2e ?")).toMatchObject({ genres: ["musee"], arrondissements: ["2e"] });
  });

  it("replaces what a later message changes", () => {
    expect(read("bar dans le 2e", "plutôt dans le 7e").arrondissements).toEqual(["7e"]);
    expect(read("un bar jazz", "plutôt du rock").themes).toEqual(["rock"]);
    expect(read("un bar jazz", "plutôt un musée")).toMatchObject({ type: undefined, genres: ["musee"], themes: [] });
    expect(read("un restaurant", "plutôt libanais")).toMatchObject({ univers: ["manger"], cuisine: ["lebanese"] });
  });

  it("reads a meal as a time once they are choosing a table, and as a request for one otherwise", () => {
    expect(read("a vegetarian restaurant", "what about Sunday lunch?").genres).toEqual(["vegetarien"]);
    expect(read("un restaurant italien", "pour dîner samedi")).toMatchObject({ cuisine: ["italian"], univers: ["manger"] });
    expect(read("un musée", "où déjeuner dimanche ?")).toMatchObject({ genres: undefined, univers: ["manger"] });
  });

  it("starts over when a message names another kind of place and theme", () => {
    expect(read("un bar jazz pas cher dans le 1er", "un club techno")).toMatchObject({
      type: "club",
      themes: ["techno"],
      arrondissements: undefined,
      criteria: { cheap: false },
    });
  });
});

describe("retrieveLieux", () => {
  const placesFor = async (...messages: string[]) => (await retrieveLieux(messages)).results;

  it("only returns places of the zone asked for", async () => {
    const results = await placesFor("bar dans le 2ème arrondissement");
    expect(results).toHaveLength(10);
    expect(results.every((r) => r.lieu.arrondissement === "2e" && r.lieu.univers === "sortir")).toBe(true);
  });

  it("searches the day as well as the evening", async () => {
    for (const [text, genre] of [
      ["une piscine", "piscine"],
      ["une librairie", "librairie"],
      ["un musée", "musee"],
    ]) {
      const results = await placesFor(text);
      expect(results).toHaveLength(10);
      expect(results.every((r) => r.lieu.genres.includes(genre))).toBe(true);
    }
  });

  it("puts what the city is known for first", async () => {
    const [first] = await placesFor("que visiter à Lyon ?");
    expect(first.lieu.visite?.priorite).toBe(1);
  });

  it("finds a place by its name, whatever was filtered before", async () => {
    expect((await placesFor("tu connais Le Petit Salon ?"))[0].lieu.nom).toBe("Le Petit Salon");
    const results = await placesFor("un bar jazz dans le 1er", "et Le Petit Salon ?");
    expect(results[0]).toMatchObject({ lieu: { nom: "Le Petit Salon" }, misses: [] });
  });

  it("puts what is known to be open first when asked", async () => {
    const minute = 5 * 1440 + 14 * 60; // Saturday, 2 pm
    const now = { date: "2027-01-16", minute: 14 * 60 };
    const { results } = await retrieveLieux(["un musée ouvert maintenant"], { now });
    const [first] = results;
    expect(first.lieu.ouvertures?.some(([a, b]) => a <= minute && minute < b)).toBe(true);
  });

  it("keeps the theme when a later message adds none", async () => {
    const messages = ["un bar jazz", "merci, lequel est le plus calme ?"];
    expect((await placesFor(...messages)).every((r) => r.misses.length === 0)).toBe(true);
    expect(read(...messages).themes).toEqual(["jazz"]);
  });

  it("returns nothing when no word means anything here", async () => {
    expect(await placesFor("xyzzzqqq")).toEqual([]);
    expect(await placesFor("bonjour")).toEqual([]);
  });

  it("completes a short list with labelled near misses", async () => {
    const zone = "9e";
    const known = getGuide().filter((l) => l.genres.includes("club") && l.arrondissement === zone).length;
    expect(known).toBeLessThan(3);
    const retrieval = await retrieveLieux(["une boîte de nuit dans le 9e"]);
    const exact = retrieval.results.filter((r) => r.misses.length === 0);
    expect(exact).toHaveLength(known);
    expect(retrieval.results).toHaveLength(3);
    const context = formatRetrievalForContext(retrieval);
    expect(context).toContain(`Seulement ${known} lieu(x)`);
    expect(context).toContain("NE RESPECTE PAS : secteur");
  });

  it("says so when no place meets every constraint", async () => {
    const retrieval = await retrieveLieux(["un skatepark dans le 1er sur une péniche"]);
    expect(retrieval.results.length === 0 || formatRetrievalForContext(retrieval).includes("AUCUN lieu")).toBe(true);
  });

  it("gives the model no rating, and unchecked music only when asked for, as such", async () => {
    const context = formatRetrievalForContext(await retrieveLieux(["un bar à cocktails"]));
    expect(context).not.toMatch(/★|€€|note|undefined|null|NaN/i);
    expect(getLieu("les-muses-de-l-opera")!.non_verifie).toContain("musique");
    expect(formatRetrievalForContext(await retrieveLieux(["Les Muses de l'Opéra"]))).not.toMatch(/Musique/);
    expect(formatRetrievalForContext(await retrieveLieux(["un bar techno"]))).toMatch(/Musique : [^|]*techno[^|]*\(non vérifiée\)/i);
  });

  it("does not look for a park when asked whether a street is safe", async () => {
    const found = await retrieveLieux(["is it safe to walk in Guillotière at night?"]);
    expect(found.results).toEqual([]);
    expect(formatRetrievalForContext(found)).not.toMatch(/Nature/);
  });

  it("does not take boredom for a wish", async () => {
    expect((await retrieveLieux(["je m'ennuie"])).unread).toEqual([]);
  });

  describe("on a given day", () => {
    const now = { date: "2027-01-13", minute: 15 * 60 }; // a Wednesday
    const ask = (...messages: string[]) => retrieveLieux(messages, { now });
    /** Open that day, unless the week's collection found that the hours of the place are disputed. */
    const fits = ({ lieu, state }: { lieu: Lieu; state?: string }) => state === (lieu.horaires_a_verifier ? "check" : "open");
    const opensOn = (hours: Lieu["ouvertures"], day: number) =>
      hours!.some(([a, b]) => a < (day + 1) * 1440 && b > day * 1440);

    it("leaves out the places closed that day", async () => {
      for (const [text, day] of [
        ["un restaurant ouvert lundi midi", 0],
        ["a museum open on Tuesday", 1],
        ["un bouchon dimanche soir", 6],
      ] as const) {
        const { results } = await ask(text);
        expect(results.length, text).toBeGreaterThanOrEqual(3);
        expect(results.filter((r) => !fits(r)).map((r) => r.lieu.nom), text).toEqual([]);
        for (const { lieu } of results) {
          expect(opensOn(lieu.ouvertures, day), `${text}: ${lieu.nom}`).toBe(true);
        }
      }
    });

    it("gives the hours of that day with its date, not today's", async () => {
      const context = formatRetrievalForContext(await ask("un restaurant ouvert lundi midi"));
      expect(context).toContain("Date et heure à Lyon : mercredi 13 janvier 2027, 15\u00a0h");
      expect(context).toContain("quand : lundi 18 janvier 2027, midi");
      expect(context).toContain("Horaires : OUVERT lundi 18 janvier 2027");
      expect(context).not.toMatch(/aujourd'hui|FERMÉ/);
    });

    it("sets apart the places whose hours are not known", async () => {
      const retrieval = await ask("un club dans le 1er lundi soir");
      expect(retrieval.results.some((r) => r.state === "unknown")).toBe(true);
      expect(retrieval.results.filter((r) => r.state === "unknown").every((r) => r.lieu.ouvertures === null)).toBe(true);
      const context = formatRetrievalForContext(retrieval);
      const [fit, unknown] = context.split("Le guide ne connaît pas les horaires");
      expect(unknown).toContain("NON CONNUS lundi 18 janvier 2027");
      expect(fit).not.toContain("NON CONNUS");
    });

    it("says that a place asked about by name is closed", async () => {
      const closed = getGuide().find((l) => l.nom === "Musée des Confluences")!;
      expect(opensOn(closed.ouvertures, 0)).toBe(false);
      const retrieval = await ask("le Musée des Confluences est ouvert lundi ?");
      expect(retrieval.results[0]).toMatchObject({ lieu: { nom: closed.nom }, misses: ["horaire"], state: "closed" });
      expect(formatRetrievalForContext(retrieval)).toContain("Horaires : FERMÉ lundi 18 janvier 2027");
    });

    it("warns on a public holiday, and about a day far away", async () => {
      const context = formatRetrievalForContext(await ask("un restaurant ouvert le 14 juillet"));
      expect(context).toContain("À VÉRIFIER mercredi 14 juillet 2027 (jour férié)");
      expect(context).toContain("Date lointaine");
    });

    it("answers a request that only gives the time", async () => {
      const out = (await ask("je veux sortir ce soir")).results;
      expect(out).toHaveLength(10);
      expect(out.every((r) => r.lieu.univers === "sortir" && fits(r))).toBe(true);
      expect((await ask("que faire dimanche ?")).results.every(fits)).toBe(true);
      expect((await ask("que faire dimanche ?")).results.length).toBeGreaterThan(0);
    });

    it("does not say open today on a public holiday, when no day is named either", async () => {
      const christmas = { date: "2026-12-25", minute: 11 * 60 };
      const context = formatRetrievalForContext(await retrieveLieux(["un restaurant italien dans le 2e"], { now: christmas }));
      expect(context).toContain("aujourd'hui À VÉRIFIER (jour férié), horaires habituels");
      expect(context).not.toMatch(/aujourd'hui \d/);
    });

    const shut = getGuide().filter((l) => /^Fermé temporairement(?!.*ouverture)/.test(l.horaires_texte ?? "") && l.genres.includes("musee"));
    it.skipIf(shut.length === 0)("does not offer a place closed for works", async () => {
      const { results } = await ask("un musée");
      expect(results.some((r) => r.state === "closed")).toBe(false);
      const named = await ask(shut[0].nom);
      expect(named.results[0]).toMatchObject({ lieu: { id: shut[0].id }, state: "closed" });
      expect(formatRetrievalForContext(named)).toContain("Horaires : FERMÉ");
    });

    it("gives the whole week when no day is named", async () => {
      const context = formatRetrievalForContext(await ask("quels sont les horaires du Musée des Confluences ?"));
      expect(context).toMatch(/aujourd'hui .*10.*semaine ordinaire : lundi fermé ; mardi/);
    });
  });
});
