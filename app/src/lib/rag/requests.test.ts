import { describe, expect, it } from "vitest";
import { getGuide, getLieu } from "@/lib/data/guide";
import { metersTo } from "@/lib/rag/near";
import { parseConversation, type Turn } from "@/lib/rag/query";
import { formatRetrievalForContext, retrieveLieux } from "@/lib/rag/retriever";

const now = { date: "2027-01-15", minute: 18 * 60 }; // a Friday
const ask = (...turns: (string | Turn)[]) => retrieveLieux(turns, { now });
const names = async (...turns: (string | Turn)[]) => (await ask(...turns)).results.map((r) => r.lieu.nom);
const idOf = (nom: string) => getGuide().find((l) => l.nom === nom)!.id;

describe("places named in a request", () => {
  it("does not take the ordinary words of a request for the name of a place", async () => {
    // Each of these used to bring "Table de ping-pong", "Happy Gym", "La Station"… first.
    for (const [text, stray] of [
      ["on est 6, un bar où on peut avoir une grande table vendredi", /ping-pong/i],
      ["un bar avec happy hour", /gym/i],
      ["un bar près de la station Bellecour", /^La Station$/],
      ["où manger à côté ?", /Côté/],
    ] as const)
      expect((await names(text)).slice(0, 3).join(" | "), text).not.toMatch(stray);
  });

  it("answers about the place named, and about no other", async () => {
    expect(await names("tu connais le Ninkasi Gorge de Loup ?")).toEqual(["Ninkasi Gorge de Loup"]);
    expect((await ask("Le Sucre, c'est quoi ?")).about).toBe("nommé");
    expect((await names("Le Sucre, c'est quoi ?"))[0]).toBe("Le Sucre");
  });

  it("looks next to the place named when something else is asked for", async () => {
    const { results, query } = await ask("un bar près du Sucre");
    const sucre = getLieu(idOf("Le Sucre"))!;
    expect(results.length).toBeGreaterThan(0);
    expect(results.some((r) => r.lieu === sucre)).toBe(false);
    for (const { lieu, misses } of results.filter((r) => r.misses.length === 0)) {
      expect(misses).toEqual([]);
      expect(metersTo(lieu.coordonnees, { label: "", points: [sucre.coordonnees] }), lieu.nom).toBeLessThanOrEqual(700);
    }
    expect(query.near?.label).toBe("Le Sucre");
  });
});

describe("criteria", () => {
  const criteria = (text: string) => parseConversation([text], now).criteria;

  it.each([
    ["un resto à moins de 15 euros", { max: { eur: 15, pint: false } }],
    ["une pinte à 5€ max", { max: { eur: 5, pint: true } }],
    ["dinner under €20 per person", { max: { eur: 20, pint: false } }],
    ["un resto à 30 euros pour deux", { max: { eur: 15, pint: false } }],
    ["un musée gratuit", { free: true }],
    ["un bar accessible en fauteuil roulant", { access: true }],
    ["que faire quand il pleut", { indoor: true }],
    ["un resto sans gluten", { wishes: ["sans gluten"] }],
    ["gluten free restaurant", { wishes: ["sans gluten"] }],
  ])("reads %j", (text, expected) => {
    expect(criteria(text)).toMatchObject(expected);
  });

  it("does not read a price, an entry fee or access where there is none", () => {
    expect(criteria("gluten free restaurant").free).toBeUndefined();
    expect(criteria("we are free on Saturday").free).toBeUndefined();
    expect(criteria("un café avec wifi gratuit").free).toBeUndefined();
    expect(criteria("un bar accessible en métro").access).toBeUndefined();
    expect(criteria("un bar ouvert jusqu'à 3h").max).toBeUndefined();
  });

  it("only gives as right the places that say they meet them", async () => {
    const right = async (text: string) => {
      const { results } = await ask(text);
      const sure = results.filter((r) => r.misses.length === 0 && r.unknown.length === 0);
      expect(sure.length, text).toBeGreaterThan(0);
      return sure.map((r) => r.lieu);
    };
    for (const l of await right("un musée accessible en fauteuil roulant")) expect(l.acces_fauteuil, l.nom).toBe(true);
    for (const l of await right("un resto à moins de 15 euros")) expect(l.tarif_min!, l.nom).toBeLessThanOrEqual(15);
    for (const l of await right("un musée gratuit")) expect(l.gratuit || l.visite?.tarif_plein_eur === 0, l.nom).toBe(true);
    for (const l of await right("un bar pas cher")) expect(l.univers, l.nom).toBe("sortir");
    for (const l of await right("que faire quand il pleut ?")) expect(["culture", "loisirs", "sport"], l.nom).toContain(l.univers);
  });

  it("says which record is silent, and which wish the guide never answers", async () => {
    const context = formatRetrievalForContext(await ask("un club pas cher"));
    expect(context).toContain("NON PRÉCISÉ : prix");
    expect(formatRetrievalForContext(await ask("un bar où aller avec mon chien"))).toContain(
      "Le guide ne dit rien de ceci, pour aucun lieu : chiens acceptés"
    );
  });

  it("keeps to the surroundings of a metro stop", async () => {
    const { results, query } = await ask("un bar près du métro Saxe-Gambetta");
    expect(query.near?.label).toBe("métro Saxe - Gambetta");
    const close = results.filter((r) => r.misses.length === 0);
    expect(close.length).toBeGreaterThan(0);
    for (const { lieu } of close) expect(metersTo(lieu.coordonnees, query.near!), lieu.nom).toBeLessThanOrEqual(700);
  });

  it("leaves out what is refused, as said", async () => {
    expect(parseConversation(["un club sans techno ni electro"], now).excluded.themes).toEqual(["techno", "electro"]);
    expect(parseConversation(["un bar sans terrasse dans le 7e"], now)).toMatchObject({ arrondissements: ["7e"] });
    const { results } = await ask("restaurant italien sauf pizza");
    expect(results.some((r) => r.lieu.cuisine.includes("pizza"))).toBe(false);
  });

  it("owns up to the words it has not understood", async () => {
    const retrieval = await ask("un bar avec un aquarium géant");
    expect(retrieval.unread).toContain("aquarium");
    expect(formatRetrievalForContext(retrieval)).toMatch(/pas utilisés : .*aquarium/);
  });

  it("does not take a market for a restaurant", async () => {
    const { results } = await ask("un restaurant");
    expect(results.every((r) => !r.lieu.genres.every((g) => g === "marche"))).toBe(true);
  });
});

describe("places of the previous answer", () => {
  const cited = ["Le Sucre", "Le Petit Salon", "Le Transbordeur"].map(idOf);
  const after = (text: string) => ask("un club", { text, cited });
  const found = async (text: string) => (await after(text)).results.map((r) => r.lieu.id);

  it.each([
    ["le deuxième est ouvert ce soir ?", [1]],
    ["le 2e est ouvert demain ?", [1]],
    ["and the third one?", [2]],
    ["c'est quoi l'adresse du premier ?", [0]],
    ["le dernier a une terrasse ?", [2]],
    ["celui-là est accessible ?", [0, 1, 2]],
    ["lequel est le plus calme ?", [0, 1, 2]],
    ["et celui du milieu ?", [1]],
  ])("%s", async (text, ranks) => {
    expect(await found(text)).toEqual(ranks.map((r) => cited[r]));
  });

  it.each(["et dans le 2e ?", "plutôt dans le deuxième", "in the 2nd?"])("still reads the district in %j", async (text) => {
    const { query, about } = await after(text);
    expect(about).toBeUndefined();
    expect(query.arrondissements).toEqual(["2e"]);
  });

  it("reads the district when nothing was cited", () => {
    expect(parseConversation(["un club", "le deuxième"], now).arrondissements).toEqual(["2e"]);
  });

  it("gives other places when asked for others", async () => {
    const others = await found("autre chose ?");
    expect(others.length).toBeGreaterThan(0);
    expect(others.some((id) => cited.includes(id))).toBe(false);
  });

  it("searches again when the question is about others of the kind", async () => {
    const { about, query } = await after("il y en a un gratuit ?");
    expect(about).toBeUndefined();
    expect(query.criteria.free).toBe(true);
  });

  it("ignores an id that is not in the guide", async () => {
    const { results } = await ask("un club", { text: "le premier est ouvert ?", cited: ["made-up"] });
    expect(results.every((r) => getLieu(r.lieu.id))).toBe(true);
  });
});
