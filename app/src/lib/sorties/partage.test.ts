import { beforeEach, describe, expect, it } from "vitest";
import { addDays, parisToday } from "@/lib/calendar/paris";
import type { Erreur } from "./erreurs";
import { packExpense, unpackExpense } from "./depense-json";
import { ecarts, euros, lireMontant, partager, refaire } from "./partage";
import { presents } from "./presence";
import {
  addApport, addDepense, answer, changeAnswer, checkBuyer, createSortie, manageSortie, payBack, readSortie, removeAnswer,
  removeApport, removeDepense, shareDepense, takeApport,
} from "./service";
import type { SortieStore } from "./store";
import { createMemoryStore } from "./store-memoire";
import { toTicket } from "./ticket";
import { LIMITS, type Reponse } from "./types";

const person = (id: string, reponse: Reponse = "oui") => ({ id, prenom: id, reponse, votes: { dates: [], lieux: [] }, aReconfirmer: false });
const paid = (payeurId: string, centimes: number) => ({
  id: `${payeurId}${centimes}`, payeurId, libelle: "x", centimes, articles: [], pour: null as string[] | null, hors: [], remboursement: false,
});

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
    const id = paidOne.depenses[0].id;
    await refused(removeDepense(store, code, id, lea.cle), "cle");
    expect((await removeDepense(store, code, id, cle)).depenses).toEqual([]);
  });

  it("only a gathering has its list of things, any outing has its expenses, and reads a receipt only for its people", async () => {
    const plain = await create(null);
    const guest = await join(plain.code, "Tom");
    await refused(addApport(store, plain.code, guest.cle, { auteur: guest.id, nom: "Pain" }), "invalide");
    await checkBuyer(store, plain.code, guest.id, guest.cle);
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

describe("who comes and who pays", () => {
  let store: SortieStore;
  const [d1, d2] = [2, 3].map((n) => addDays(parisToday(), n));
  const refused = (promise: Promise<unknown>, code: Erreur) => expect(promise).rejects.toMatchObject({ code });
  const create = (dates: string[]) =>
    createSortie(store, { titre: "Pique-nique", prenom: "Inès", heure: null, dates, lieux: [], formule: "pique-nique" });
  const join = async (code: string, prenom: string, dates: string[] = [], reponse: Reponse = "oui") =>
    (await answer(store, code, { prenom, reponse, dates })).participant;
  const part = (sortie: Awaited<ReturnType<typeof readSortie>>, id: string) =>
    partager(sortie).soldes.find((s) => s.id === id)?.part ?? 0;
  const names = (sortie: Awaited<ReturnType<typeof readSortie>>) => presents(sortie.participants).map((p) => p.prenom);
  beforeEach(() => {
    store = createMemoryStore();
  });

  it("someone who had not picked the settled day neither counts nor pays, until they say so", async () => {
    const { code, cle } = await create([d1, d2]);
    const { organisateurId } = await readSortie(store, code);
    const tom = await join(code, "Tom", [d1, d2]);
    const zoe = await join(code, "Zoé", [d2]);
    const max = await join(code, "Max");
    await addDepense(store, code, tom.cle, { auteur: tom.id, libelle: "Courses", centimes: 6000 });
    expect(part(await readSortie(store, code), zoe.id)).toBe(1500);

    let sortie = await manageSortie(store, code, cle, { dateRetenue: d1 });
    expect(names(sortie)).toEqual(["Inès", "Tom"]);
    expect(sortie.participants.filter((p) => p.aReconfirmer).map((p) => p.id)).toEqual([zoe.id, max.id]);
    expect([organisateurId, tom.id, zoe.id, max.id].map((id) => part(sortie, id))).toEqual([3000, 3000, 0, 0]);

    // A name or a place vote is not an answer about the day.
    sortie = await changeAnswer(store, code, zoe.id, zoe.cle, { prenom: "Zoé B.", lieux: [] });
    expect(names(sortie)).toHaveLength(2);
    sortie = await changeAnswer(store, code, zoe.id, zoe.cle, { reponse: "oui" });
    expect(names(sortie)).toEqual(["Inès", "Tom", "Zoé B."]);
    // An answer after the choice is for that day.
    await join(code, "Hugo");
    expect(names(await readSortie(store, code))).toContain("Hugo");
  });

  it("another day asks everyone who had not picked it, the only day included", async () => {
    const { code, cle } = await create([d1]);
    const tom = await join(code, "Tom");
    expect(names(await readSortie(store, code))).toEqual(["Inès", "Tom"]);
    let sortie = await manageSortie(store, code, cle, { dates: [d2] });
    expect(names(sortie)).toEqual(["Inès"]);
    sortie = await changeAnswer(store, code, tom.id, tom.cle, { lieux: [] });
    expect(names(sortie)).toEqual(["Inès"]);
    sortie = await manageSortie(store, code, cle, { dates: [d1] });
    expect(names(sortie)).toEqual(["Inès", "Tom"]);
  });

  it("a late answer moves no share; the buyer or the organiser redoes the split", async () => {
    const { code, cle } = await create([d1]);
    const [tom, hugo, lea] = [await join(code, "Tom"), await join(code, "Hugo"), await join(code, "Léa")];
    const before = await addDepense(store, code, tom.cle, { auteur: tom.id, libelle: "Courses", centimes: 7200 });
    await changeAnswer(store, code, hugo.id, hugo.cle, { reponse: "non" });
    const paul = await join(code, "Paul");
    const after = await readSortie(store, code);
    expect(partager(after)).toEqual(partager(before));
    expect(part(after, paul.id)).toBe(0);
    await refused(removeAnswer(store, code, hugo.id, hugo.cle), "partage_depense");

    const [depense] = after.depenses;
    const { manquent, partis } = ecarts(depense, after.participants);
    expect([manquent, partis].map((l) => l.map((p) => p.prenom))).toEqual([["Paul"], ["Hugo"]]);
    const pour = refaire(depense, after.participants);
    for (const key of [hugo.cle, lea.cle, null]) await refused(shareDepense(store, code, depense.id, key, { pour }), "cle");
    const redone = await shareDepense(store, code, depense.id, cle, { pour });
    expect([hugo.id, paul.id, lea.id, tom.id].map((id) => part(redone, id))).toEqual([0, 1800, 1800, 1800]);
    expect(ecarts(redone.depenses[0], redone.participants)).toEqual({ manquent: [], partis: [] });
  });

  it("the buyer can leave someone out, never bill someone who said no", async () => {
    const { code } = await create([d1]);
    const [tom, lea, sam] = [await join(code, "Tom"), await join(code, "Léa"), await join(code, "Sam", [], "non")];
    const wine = { auteur: tom.id, libelle: "Vin", centimes: 1000 };
    await refused(addDepense(store, code, tom.cle, { ...wine, pour: [tom.id, sam.id] }), "comptes_changes");
    const sortie = await addDepense(store, code, tom.cle, { ...wine, pour: [tom.id] });
    expect(part(sortie, lea.id)).toBe(0);
    expect(partager(sortie).remboursements).toEqual([]);
    expect(ecarts(sortie.depenses[0], sortie.participants).manquent).toEqual([]);
  });

  it("a refund is noted once, by one of the two, and stays when the accounts grow", async () => {
    const { code, cle } = await create([d1]);
    const [tom, lea] = [await join(code, "Tom"), await join(code, "Léa")];
    const { organisateurId } = await readSortie(store, code);
    await addDepense(store, code, tom.cle, { auteur: tom.id, libelle: "Courses", centimes: 3000 });
    const due = { de: lea.id, a: tom.id, centimes: 1000 };
    const max = await join(code, "Max");
    await refused(payBack(store, code, max.cle, due), "cle");
    await refused(payBack(store, code, lea.cle, { ...due, centimes: 900 }), "comptes_changes");
    let sortie = await payBack(store, code, lea.cle, due);
    await refused(payBack(store, code, tom.cle, due), "comptes_changes");
    expect(partager(sortie)).toMatchObject({ total: 3000, remboursements: [{ de: organisateurId, a: tom.id, centimes: 1000 }] });

    sortie = await addDepense(store, code, tom.cle, { auteur: tom.id, libelle: "Glace", centimes: 400 });
    expect(partager(sortie).remboursements).toEqual([
      { de: organisateurId, a: tom.id, centimes: 1100 },
      { de: lea.id, a: tom.id, centimes: 100 },
      { de: max.id, a: tom.id, centimes: 100 },
    ]);
    await refused(removeAnswer(store, code, lea.id, cle), "a_paye");
    const refund = sortie.depenses.find((d) => d.remboursement)!;
    await refused(removeDepense(store, code, refund.id, max.cle), "cle");
    sortie = await removeDepense(store, code, refund.id, tom.cle);
    expect(part(sortie, lea.id)).toBe(1100);
    expect(partager(sortie).remboursements).toContainEqual({ de: lea.id, a: tom.id, centimes: 1100 });
  });

  it("fits in the tables of migration 012, and reads the expenses saved before", () => {
    const people = Array.from({ length: LIMITS.participants }, () => crypto.randomUUID());
    const articles = Array.from({ length: LIMITS.articles }, () => ({ nom: "é".repeat(LIMITS.article), centimes: -LIMITS.centimes }));
    const kept = { articles, pour: people.slice(0, 40), hors: people.slice(40), remboursement: false };
    const json = packExpense(kept);
    expect(json.length).toBeLessThanOrEqual(60);
    // Postgres writes a space after each comma and colon.
    expect(JSON.stringify(json).replace(/([,:])/g, "$1 ").length).toBeLessThanOrEqual(8000);
    expect(unpackExpense(JSON.parse(JSON.stringify(json)), people)).toEqual(kept);
    const refund = { articles: [], pour: [people[3]], hors: [], remboursement: true };
    expect(unpackExpense(packExpense(refund), people)).toEqual(refund);
    expect(unpackExpense([articles[0]], people)).toEqual({ articles: [articles[0]], pour: null, hors: [], remboursement: false });
  });
});
