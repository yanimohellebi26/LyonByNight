import { describe, expect, it } from "vitest";
import { hasAddress, messageOf, publicTitle } from "./apercu";
import messages from "../../../messages/fr.json";
import type { SortieLieu, SortiePublique } from "./types";

const typed = (nom: string): SortieLieu => ({ id: "x-1", nom, adresse: null, coordonnees: null, slug: null });
const venue: SortieLieu = { ...typed("Le Sucre"), id: "l1", slug: "le-sucre" };
const home = "Chez Inès, 12 rue Mercière, code 4B12";

describe("what leaves the page with its link", () => {
  it("never holds an address or a door code, even in the name of the outing", () => {
    for (const titre of [home, `Soirée ${home}`, "Soirée 3 bis, rue Paul Bert", "Apéro, code 4B12", "Apéro digicode : 1789A"]) {
      expect(publicTitle({ titre, lieux: [] }), titre).toBeNull();
      expect(publicTitle({ titre, lieux: [typed(home)] }), titre).toBeNull();
    }
    expect(publicTitle({ titre: "Résidence Allix", lieux: [typed("Résidence Allix")] })).toBeNull();
    expect(publicTitle({ titre: "Fête résidence Allix, bât. C", lieux: [typed("Résidence Allix, bât. C")] })).toBeNull();
  });

  it("keeps the ordinary names", () => {
    for (const titre of ["Pique-nique", "Verre chez Karim", "Dress code : noir", "Soirée années 2000", "Les 30 ans de Léa", "Quiz à 20 h place Sathonay"]) {
      expect(publicTitle({ titre, lieux: [typed("Chez Karim")] }), titre).toBe(titre);
      expect(hasAddress(titre), titre).toBe(false);
    }
    expect(publicTitle({ titre: "Le Sucre", lieux: [venue] })).toBe("Le Sucre");
  });
});

describe("the message sent with the link", () => {
  const t = (key: string, values: Record<string, string> = {}) =>
    (messages.sortie as unknown as Record<string, string>)[key].replace(/\{(\w+)\}/g, (_, name) => values[name]);
  const outing = (over: Partial<SortiePublique>) =>
    ({ organisateur: "Inès", titre: "Pique-nique", dates: ["2027-01-02", "2027-01-03"], dateRetenue: null, lieux: [venue], lieuRetenu: null, passee: false, ...over }) as SortiePublique;
  const say = (over: Partial<SortiePublique>) => messageOf(outing(over), { title: over.titre ?? "Pique-nique", when: "dimanche 3 janvier à 20 h" }, t);

  it("asks, then tells the decision, then calls for the accounts", () => {
    const dateRetenue = "2027-01-03";
    expect(say({})).toBe("Inès propose : Pique-nique, dimanche 3 janvier à 20 h. Vous venez ?");
    expect(say({ dateRetenue })).toBe("C'est décidé : Pique-nique, dimanche 3 janvier à 20 h, Le Sucre.");
    expect(say({ dateRetenue, titre: "Le Sucre" })).toBe("C'est décidé : Le Sucre, dimanche 3 janvier à 20 h.");
    expect(say({ dateRetenue, lieux: [venue, typed("Ailleurs")] })).toMatch(/Le lieu reste à choisir\.$/);
    expect(say({ dateRetenue, passee: true })).toBe("Pique-nique : les comptes sont sur la page.");
  });

  it("leaves a typed address on the page", () => {
    const text = say({ dateRetenue: "2027-01-03", lieux: [typed(home)] });
    expect(text).toBe("C'est décidé : Pique-nique, dimanche 3 janvier à 20 h. L'adresse est sur la page.");
  });
});
