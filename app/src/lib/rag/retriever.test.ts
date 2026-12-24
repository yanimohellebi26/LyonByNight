import { describe, it, expect } from "vitest";
import { getGuide, getLieu } from "@/lib/data/guide";
import { GENRES } from "@/lib/guide/genres";
import { formatRetrievalForContext, retrieveLieux } from "@/lib/rag/retriever";
import { parseConversation } from "@/lib/rag/query";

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

  it("takes a low price and the hour as preferences", () => {
    for (const text of ["bar pas cher", "un truc abordable", "a cheap bar", "petit budget"])
      expect(read(text).cheap, text).toBe(true);
    expect(read("un bar").cheap).toBe(false);
    expect(read("un club ouvert tard").open).toBe("tard");
    expect(read("un café ouvert maintenant").open).toBe("maintenant");
  });

  it("keeps earlier constraints in a follow-up", () => {
    expect(read("un bar jazz dans le 1er", "et moins cher ?")).toMatchObject({
      type: "bar",
      arrondissements: ["1er"],
      themes: ["jazz"],
      cheap: true,
    });
    expect(read("un musée", "et dans le 2e ?")).toMatchObject({ genres: ["musee"], arrondissements: ["2e"] });
  });

  it("replaces what a later message changes", () => {
    expect(read("bar dans le 2e", "plutôt dans le 7e").arrondissements).toEqual(["7e"]);
    expect(read("un bar jazz", "plutôt du rock").themes).toEqual(["rock"]);
    expect(read("un bar jazz", "plutôt un musée")).toMatchObject({ type: undefined, genres: ["musee"], themes: [] });
    expect(read("un restaurant", "plutôt libanais")).toMatchObject({ univers: ["manger"], cuisine: ["lebanese"] });
  });

  it("starts over when a message names another kind of place and theme", () => {
    expect(read("un bar jazz pas cher dans le 1er", "un club techno")).toMatchObject({
      type: "club",
      themes: ["techno"],
      arrondissements: undefined,
      cheap: false,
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
    const { results } = await retrieveLieux(["un musée ouvert maintenant"], { minute });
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

  it("gives the model no rating, and says what is only indicative", async () => {
    const context = formatRetrievalForContext(await retrieveLieux(["un bar à cocktails"]));
    expect(context).not.toMatch(/★|€€|note|undefined|null|NaN/i);
    const unchecked = getLieu("les-muses-de-l-opera")!;
    expect(unchecked.non_verifie).toContain("prix");
    expect(formatRetrievalForContext(await retrieveLieux(["Les Muses de l'Opéra"]))).toMatch(/\(indicatif\)/);
  });
});
