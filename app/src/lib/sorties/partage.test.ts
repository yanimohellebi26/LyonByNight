import { beforeEach, describe, expect, it } from "vitest";
import { addDays, parisToday } from "@/lib/calendar/paris";
import type { Erreur } from "./erreurs";
import { euros, lireMontant, partager } from "./partage";
import {
  addApport, addDepense, answer, changeAnswer, checkBuyer, createSortie, removeAnswer, removeApport, removeDepense, takeApport,
} from "./service";
import type { SortieStore } from "./store";
import { createMemoryStore } from "./store-memoire";
import { toTicket } from "./ticket";
import { LIMITS, type Reponse } from "./types";

const person = (id: string, reponse: Reponse = "oui") => ({ id, prenom: id, reponse, votes: { dates: [], lieux: [] } });
const paid = (payeurId: string, centimes: number) => ({ id: `${payeurId}${centimes}`, payeurId, libelle: "x", centimes, articles: [] });

describe("sharing the cost", () => {
  it("divides among those who come, and leaves the others out", () => {
    const { total, remboursements } = partager({
      participants: [person("a"), person("b"), person("c"), person("d", "non"), person("e", "peut-etre")],
      depenses: [paid("a", 6000)],
    });
    expect(total).toBe(6000);
    expect(remboursements).toEqual([
      { de: "b", a: "a", centimes: 2000 },
      { de: "c", a: "a", centimes: 2000 },
    ]);
  });

  it("pays back in full a buyer who does not come", () => {
    const { remboursements } = partager({ participants: [person("a", "non"), person("b")], depenses: [paid("a", 1500)] });
    expect(remboursements).toEqual([{ de: "b", a: "a", centimes: 1500 }]);
  });

  it("never loses a cent, whatever the group and the receipts", () => {
    for (let n = 1; n <= 12; n++) {
      for (const amounts of [[1], [1000], [9999, 1], [1234, 777, 5], [10, 10, 10, 4031]]) {
        const participants = Array.from({ length: n }, (_, i) => person(`p${i}`, i % 5 === 4 ? "non" : "oui"));
        const depenses = amounts.map((c, i) => paid(`p${(i * 2) % n}`, c));
        const { total, soldes, remboursements } = partager({ participants, depenses });
        expect(soldes.reduce((s, x) => s + x.part, 0)).toBe(total);
        expect(remboursements.length).toBeLessThan(Math.max(1, soldes.length));
        for (const { id, paye, part } of soldes) {
          const out = remboursements.reduce((s, r) => s + (r.de === id ? r.centimes : 0) - (r.a === id ? r.centimes : 0), 0);
          expect(paye + out).toBe(part);
        }
      }
    }
  });

  it("asks nothing of anyone when nobody comes", () => {
    expect(partager({ participants: [person("a", "non")], depenses: [paid("a", 500)] }).remboursements).toEqual([]);
    expect(partager({ participants: [], depenses: [] })).toEqual({ total: 0, soldes: [], remboursements: [] });
  });

  it("reads and writes amounts", () => {
    expect(["12,50", "12.5 €", "12", "0,05"].map(lireMontant)).toEqual([1250, 1250, 1200, 5]);
    expect(["", "abc", "1,234", "-3", "12345"].map(lireMontant)).toEqual([null, null, null, null, null]);
    expect(euros(1250, "en")).toBe("€12.50");
  });
});

describe("a receipt", () => {
  const lu = { lisible: true, magasin: " Halle ", articles: [{ nom: "Pain", prix: 1.1 }, { nom: "Remise", prix: -0.3 }, { nom: "", prix: 2 }], total: 0.8 };
  it("becomes lines in cents, discounts included", () => {
    expect(toTicket(lu)).toEqual({ magasin: "Halle", centimes: 80, articles: [{ nom: "Pain", centimes: 110 }, { nom: "Remise", centimes: -30 }] });
  });
  it("is refused when it cannot be read or has no total", () => {
    for (const bad of [{ ...lu, lisible: false }, { ...lu, total: 0 }, { ...lu, total: 1e9 }, { ...lu, total: Number.NaN }])
      expect(() => toTicket(bad)).toThrow("ticket_illisible");
  });
});

describe("bringing things and paying, by link", () => {
  let store: SortieStore;
  const refused = (promise: Promise<unknown>, code: Erreur) => expect(promise).rejects.toMatchObject({ code });
  const create = (formule: string | null = "maison") =>
    createSortie(store, { titre: "Soirée", prenom: "Inès", heure: "20:00", dates: [addDays(parisToday(), 2)], lieux: [], formule });
  const join = async (code: string, prenom: string) => (await answer(store, code, { prenom, reponse: "oui" })).participant;
  beforeEach(() => {
    store = createMemoryStore();
  });

  it("one takes a thing for oneself, and nobody else can take it or give it back", async () => {
    const { code, cle } = await create();
    const [tom, lea] = [await join(code, "Tom"), await join(code, "Léa")];
    const id = (await addApport(store, code, tom.cle, { auteur: tom.id, nom: "Glaçons" })).apports[0].id;
    await takeApport(store, code, id, lea.cle, { auteur: lea.id, jApporte: true });
    await refused(takeApport(store, code, id, tom.cle, { auteur: tom.id, jApporte: true }), "deja_pris");
    await refused(takeApport(store, code, id, tom.cle, { auteur: tom.id, jApporte: false }), "deja_pris");
    await refused(takeApport(store, code, id, tom.cle, { auteur: lea.id, jApporte: false }), "cle");
    await expect(store.setApport(code, id, tom.id)).rejects.toMatchObject({ code: "deja_pris" });
    expect((await removeAnswer(store, code, lea.id, lea.cle)).apports).toMatchObject([{ nom: "Glaçons", parId: null }]);
    const max = await join(code, "Max");
    await refused(removeApport(store, code, id, max.cle), "cle");
    expect((await removeApport(store, code, id, cle)).apports).toEqual([]);
  });

  it("one adds only what one paid; the buyer or the organiser removes it", async () => {
    const { code, cle } = await create("pique-nique");
    const [tom, lea] = [await join(code, "Tom"), await join(code, "Léa")];
    const pay = (auteur: string, key: string, over: object = {}) =>
      addDepense(store, code, key, { auteur, libelle: "Courses", centimes: 3000, ...over });
    await refused(pay(lea.id, tom.cle), "cle");
    for (const centimes of [0, -5, 1.5, LIMITS.centimes + 1]) await refused(pay(tom.id, tom.cle, { centimes }), "invalide");
    const paidOne = await pay(tom.id, tom.cle);
    expect(partager(paidOne).remboursements).toHaveLength(2);
    await refused(removeAnswer(store, code, tom.id, tom.cle), "a_paye");
    // Léa drops out: the split follows.
    const without = await changeAnswer(store, code, lea.id, lea.cle, { reponse: "non" });
    expect(partager(without).remboursements).toMatchObject([{ a: tom.id, centimes: 1500 }]);
    const id = paidOne.depenses[0].id;
    await refused(removeDepense(store, code, id, lea.cle), "cle");
    expect((await removeDepense(store, code, id, cle)).depenses).toEqual([]);
  });

  it("stays out of the other outings, and reads a receipt only for its people", async () => {
    const plain = await create(null);
    const guest = await join(plain.code, "Tom");
    await refused(addApport(store, plain.code, guest.cle, { auteur: guest.id, nom: "Pain" }), "invalide");
    await refused(checkBuyer(store, plain.code, guest.id, guest.cle), "invalide");
    const { code } = await create();
    const tom = await join(code, "Tom");
    await checkBuyer(store, code, tom.id, tom.cle);
    await refused(checkBuyer(store, code, tom.id, guest.cle), "cle");
  });

  it("stops at its limits", async () => {
    const { code } = await create();
    const tom = await join(code, "Tom");
    for (let i = 0; i < LIMITS.apports; i++) await addApport(store, code, tom.cle, { auteur: tom.id, nom: `n${i}` });
    await refused(addApport(store, code, tom.cle, { auteur: tom.id, nom: "trop" }), "liste_pleine");
  });
});
