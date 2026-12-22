import { describe, it, expect } from "vitest";
import { formatRetrievalForContext, retrieveLieux } from "@/lib/rag/retriever";
import { parseConversation } from "@/lib/rag/query";

describe("parseConversation", () => {
  it.each([
    ["bar pas cher", ["€"]],
    ["un truc abordable", ["€", "€€"]],
    ["bar pas trop cher", ["€", "€€"]],
    ["un club haut de gamme", ["€€€"]],
    ["un bar", undefined],
  ])("price of %j", (text, expected) => {
    expect(parseConversation([text]).prix).toEqual(expected);
  });

  it.each([
    ["dans le 2ème", ["2e"]],
    ["dans le 2e arrondissement", ["2e"]],
    ["le deuxième", ["2e"]],
    ["69001", ["1er"]],
    ["1er ou 4e", ["1er", "4e"]],
    ["Lyon 7", ["7e"]],
    ["in the 3rd", ["3e"]],
    ["sur les pentes de la Croix-Rousse", ["1er"]],
    ["pour un 1er rendez-vous", undefined],
    ["un premier verre", undefined],
    ["ouvert jusqu'à 3h, on est 12", undefined],
  ])("arrondissement of %j", (text, expected) => {
    expect(parseConversation([text]).arrondissements).toEqual(expected);
  });

  it("keeps earlier constraints in a follow-up", () => {
    const query = parseConversation(["un bar jazz chic dans le 1er", "et moins cher ?"]);
    expect(query).toMatchObject({ type: "bar", arrondissements: ["1er"], themes: ["jazz"], prix: ["€", "€€"] });
  });

  it("replaces what a later message changes", () => {
    expect(parseConversation(["bar dans le 2e", "plutôt dans le 7e"]).arrondissements).toEqual(["7e"]);
    expect(parseConversation(["un bar jazz", "plutôt du rock"]).themes).toEqual(["rock"]);
  });

  it("starts over when a message names another kind of venue and theme", () => {
    expect(parseConversation(["un bar jazz pas cher dans le 1er", "un club techno"])).toMatchObject({
      type: "club",
      themes: ["techno"],
      arrondissements: undefined,
      prix: undefined,
    });
  });

  it("does not take 'bar ou club' for one of the two", () => {
    expect(parseConversation(["un bar ou un club"]).type).toBeUndefined();
  });
});

describe("retrieveLieux", () => {
  const venuesFor = async (...messages: string[]) => (await retrieveLieux(messages)).results;

  it("'bar pas cher' only returns € bars", async () => {
    const results = await venuesFor("bar pas cher");
    expect(results).toHaveLength(10);
    expect(results.every((r) => r.lieu.type === "bar" && r.lieu.prix.fourchette === "€")).toBe(true);
  });

  it("'2ème arrondissement' only returns venues of the 2e", async () => {
    const results = await venuesFor("bar dans le 2ème arrondissement");
    expect(results).toHaveLength(10);
    expect(results.every((r) => r.lieu.arrondissement === "2e")).toBe(true);
  });

  it("finds a venue by its name", async () => {
    expect((await venuesFor("tu connais Le Petit Salon ?"))[0].lieu.nom).toBe("Le Petit Salon");
    expect((await venuesFor("Yakapiocher"))[0].lieu.nom).toBe("Yakapiocher");
  });

  it("a venue asked for by name comes first, whatever was filtered before", async () => {
    const results = await venuesFor("un bar jazz dans le 1er", "et Le Petit Salon ?");
    expect(results[0]).toMatchObject({ lieu: { nom: "Le Petit Salon" }, misses: [] });
  });

  it("keeps the theme when a later message adds none", async () => {
    const results = await venuesFor("un bar jazz", "merci, lequel est le plus calme ?");
    expect(results.every((r) => r.misses.length === 0)).toBe(true);
    expect(parseConversation(["un bar jazz", "merci, lequel est le plus calme ?"]).themes).toEqual(["jazz"]);
  });

  it("returns nothing when no word means anything here", async () => {
    expect(await venuesFor("xyzzzqqq")).toEqual([]);
  });

  it("completes a short list with labelled near misses", async () => {
    const retrieval = await retrieveLieux(["karaoké pas cher dans le 7e"]);
    const exact = retrieval.results.filter((r) => r.misses.length === 0);
    expect(exact.map((r) => r.lieu.nom)).toEqual(["Livestation DIY"]);
    expect(retrieval.results).toHaveLength(3);
    expect(retrieval.results.slice(1).every((r) => r.misses.length > 0)).toBe(true);

    const context = formatRetrievalForContext(retrieval);
    expect(context).toContain("Seulement 1 lieu(x)");
    expect(context).toContain("NE RESPECTE PAS : prix");
  });

  it("says so when no venue meets every constraint", async () => {
    const retrieval = await retrieveLieux(["une péniche dans le 9e"]);
    expect(formatRetrievalForContext(retrieval)).toContain("AUCUN lieu ne respecte tous les critères");
  });
});
