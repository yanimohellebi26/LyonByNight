import { beforeEach, describe, expect, it, vi } from "vitest";
import { identityOf } from "@/hooks/useMesSorties";
import { addDays, parisToday } from "@/lib/calendar/paris";
import { toIcs } from "@/lib/calendar/ics";
import { sortieEntries } from "./calendrier";
import { CODE_PATTERN, hashKey, keyMatches, newCode, newKey } from "./cles";
import type { Erreur } from "./erreurs";
import {
  addDepense,
  answer,
  changeAnswer,
  checkOrganiser,
  createSortie,
  deleteSortie,
  manageSortie,
  readSortie,
  removeAnswer,
  removeMessage,
  renewKey,
  whoHolds,
  writeMessage,
} from "./service";
import type { SortieStore } from "./store";
import { createMemoryStore } from "./store-memoire";
import { cleanLine, cleanText, hasContact, hasLink } from "./texte";
import { LIMITS } from "./types";

const today = parisToday();
const [d1, d2, d3] = [1, 3, 5].map((n) => addDays(today, n));
const draft = {
  titre: "Un verre avant les partiels",
  prenom: "Inès",
  heure: "20:00",
  dates: [d2, d1],
  lieux: [{ ref: "l3-4" }, { nom: "Chez Karim", adresse: "12 rue de la Part-Dieu" }],
};

let store: SortieStore;
beforeEach(() => {
  store = createMemoryStore();
});

const refused = (promise: Promise<unknown>, code: Erreur) => expect(promise).rejects.toMatchObject({ code });
const create = (over: object = {}) => createSortie(store, { ...draft, ...over });

describe("codes and keys", () => {
  it("codes hold at least 60 bits, keys 192, and never repeat", () => {
    const codes = new Set(Array.from({ length: 2_000 }, newCode));
    expect(codes.size).toBe(2_000);
    for (const code of codes) expect(code).toMatch(CODE_PATTERN);
    expect(13 * Math.log2(32)).toBeGreaterThanOrEqual(60);
    expect(Buffer.from(newKey(), "base64url")).toHaveLength(24);
  });

  it("only the exact key matches its hash", () => {
    const key = newKey();
    expect(keyMatches(key, hashKey(key))).toBe(true);
    expect(keyMatches(newKey(), hashKey(key))).toBe(false);
    expect(keyMatches(null, hashKey(key))).toBe(false);
    expect(keyMatches(hashKey(key), hashKey(key))).toBe(false);
  });
});

describe("creating an outing", () => {
  it("sorts the days, knows the places of the guide, and counts the organiser in", async () => {
    const { code } = await create();
    const sortie = await readSortie(store, code);
    expect(sortie.dates).toEqual([d1, d2]);
    expect(sortie.lieux[0]).toMatchObject({ id: "l3-4", nom: "The Monkey Club", coordonnees: { lat: 45.769567 } });
    expect(sortie.lieux[1]).toMatchObject({ nom: "Chez Karim", coordonnees: null, slug: null });
    expect(sortie.participants).toHaveLength(1);
    expect(sortie.participants[0]).toMatchObject({ prenom: "Inès", reponse: "oui", votes: { dates: [d1, d2] } });
    expect(sortie.expireLe).toBe(addDays(d2, 30));
  });

  it("keeps only hashes, and shows neither keys nor hashes", async () => {
    const { code, cle } = await create();
    const tom = (await answer(store, code, { prenom: "Tom", reponse: "oui" })).participant;
    const stored = JSON.stringify(await store.get(code));
    const shown = JSON.stringify(await readSortie(store, code));
    for (const secret of [cle, tom.cle]) {
      expect(stored).not.toContain(secret);
      expect(shown).not.toContain(secret);
      expect(stored).toContain(hashKey(secret));
      expect(shown).not.toContain(hashKey(secret));
    }
    expect(shown.toLowerCase()).not.toContain("hash");
  });

  it("refuses a position or an unknown field sent by the browser", async () => {
    await refused(create({ lieux: [{ ref: "l3-4", coordonnees: { lat: 0, lng: 0 } }] }), "invalide");
    await refused(create({ code: "0000000000000" }), "invalide");
    await refused(create({ lieux: [{ ref: "n-existe-pas" }] }), "invalide");
    await refused(create({ evenement: "scraped-0" }), "invalide");
  });

  it("refuses past, impossible, far away and too many days", async () => {
    await refused(create({ dates: [addDays(today, -1)] }), "date_passee");
    await refused(create({ dates: ["2027-02-30"] }), "invalide");
    await refused(create({ dates: [addDays(today, 400)] }), "invalide");
    await refused(create({ dates: [] }), "invalide");
    await refused(create({ dates: Array.from({ length: 8 }, (_, i) => addDays(today, i)) }), "invalide");
    await refused(create({ heure: "25:00" }), "invalide");
  });

  it("refuses long texts, links and contact details", async () => {
    await refused(create({ titre: "a".repeat(LIMITS.titre + 1) }), "invalide");
    await refused(create({ titre: "   " }), "invalide");
    await refused(create({ mot: "Infos sur https://mal.test/x" }), "lien_site");
    await refused(create({ titre: "Gagnez sur promo.com" }), "lien");
    await refused(create({ lieux: [{ nom: "www.mal.test" }] }), "lien");
    await refused(create({ prenom: "ines@exemple.fr" }), "lien");
    await refused(create({ prenom: "ines@universite" }), "contact");
    await refused(create({ prenom: "06 12 34 56 78" }), "contact");
    await refused(create({ prenom: "!!!" }), "invalide");
  });
});

describe("answering", () => {
  it("adds a person with their votes, dropping those for unknown options", async () => {
    const { code } = await create();
    const { sortie } = await answer(store, code, { prenom: "Tom", reponse: "peut-etre", dates: [d1, d3], lieux: ["l3-4", "zzz"] });
    expect(sortie.participants[1]).toMatchObject({ prenom: "Tom", reponse: "peut-etre", votes: { dates: [d1], lieux: ["l3-4"] } });
  });

  it("lets only the same device change an answer", async () => {
    const { code, cle } = await create();
    const tom = (await answer(store, code, { prenom: "Tom", reponse: "oui" })).participant;
    const lea = (await answer(store, code, { prenom: "Léa", reponse: "oui" })).participant;

    await refused(changeAnswer(store, code, tom.id, lea.cle, { reponse: "non" }), "cle");
    await refused(changeAnswer(store, code, tom.id, null, { reponse: "non" }), "cle");
    await refused(changeAnswer(store, code, tom.id, cle, { reponse: "non" }), "cle"); // not even the organiser
    await refused(removeAnswer(store, code, tom.id, lea.cle), "cle");

    const sortie = await changeAnswer(store, code, tom.id, tom.cle, { reponse: "non" });
    expect(sortie.participants.map((p) => p.reponse)).toEqual(["oui", "non", "oui"]);
  });

  it("a key of one outing opens nothing in another", async () => {
    const first = await create();
    const second = await create();
    const tom = (await answer(store, first.code, { prenom: "Tom", reponse: "oui" })).participant;
    await refused(manageSortie(store, second.code, first.cle, { close: true }), "cle");
    await refused(changeAnswer(store, second.code, tom.id, tom.cle, { reponse: "non" }), "introuvable");
  });

  it("refuses a name already there, whatever its case", async () => {
    const { code } = await create();
    await refused(answer(store, code, { prenom: "INÈS", reponse: "oui" }), "prenom_pris");
    const tom = (await answer(store, code, { prenom: "Tom", reponse: "oui" })).participant;
    await refused(changeAnswer(store, code, tom.id, tom.cle, { prenom: "inès" }), "prenom_pris");
    await expect(changeAnswer(store, code, tom.id, tom.cle, { prenom: "TOM" })).resolves.toBeTruthy();
  });

  it("stops at the limit of people", async () => {
    const { code } = await create();
    for (let i = 1; i < LIMITS.participants; i++) await answer(store, code, { prenom: `P${i}`, reponse: "oui" });
    await refused(answer(store, code, { prenom: "De trop", reponse: "oui" }), "complet");
  });

  it("the organiser or the person can take an answer away, never the organiser's own", async () => {
    const { code, cle } = await create();
    const { organisateurId } = await readSortie(store, code);
    const tom = (await answer(store, code, { prenom: "Tom", reponse: "oui" })).participant;
    const lea = (await answer(store, code, { prenom: "Léa", reponse: "oui" })).participant;
    await removeAnswer(store, code, tom.id, tom.cle);
    await removeAnswer(store, code, lea.id, cle);
    await refused(removeAnswer(store, code, organisateurId, cle), "invalide");
    expect((await readSortie(store, code)).participants).toHaveLength(1);
  });
});

describe("finding one's answer again on another device", () => {
  it("takes the personal key; a first name opens nothing", async () => {
    const { code, cle } = await create();
    const tom = (await answer(store, code, { prenom: "Tom", reponse: "oui" })).participant;
    expect((await whoHolds(store, code, tom.cle)).id).toBe(tom.id);
    expect((await whoHolds(store, code, cle)).id).toBe((await readSortie(store, code)).organisateurId);
    for (const key of [null, "Tom", newKey()]) await refused(whoHolds(store, code, key), "cle");
    await refused(answer(store, code, { prenom: "tom", reponse: "non" }), "prenom_pris");
  });

  it("only the organiser makes a new key, and the old one stops", async () => {
    const { code, cle } = await create();
    const tom = (await answer(store, code, { prenom: "Tom", reponse: "oui" })).participant;
    const lea = (await answer(store, code, { prenom: "Léa", reponse: "oui" })).participant;
    for (const key of [null, tom.cle, lea.cle]) await refused(renewKey(store, code, tom.id, key), "cle");
    const { organisateurId } = await readSortie(store, code);
    await refused(renewKey(store, code, organisateurId, cle), "invalide");
    const fresh = await renewKey(store, code, tom.id, cle);
    await refused(changeAnswer(store, code, tom.id, tom.cle, { reponse: "non" }), "cle");
    const sortie = await changeAnswer(store, code, tom.id, fresh.cle, { reponse: "non" });
    expect(sortie.participants.map((p) => p.prenom)).toEqual(["Inès", "Tom", "Léa"]);
  });

  it("whoever manages by a link keeps their own name", () => {
    const base = { code: "x", titre: "", organisateur: "", date: null, heure: null, premiere: "", expireLe: "" };
    const participant = { id: "lea", cle: "k" };
    expect(identityOf({ ...base, cle: "c" }, "ines")).toEqual({ id: "ines", cle: "c" });
    expect(identityOf({ ...base, cle: "c", participant }, "ines")).toEqual(participant);
    expect(identityOf({ ...base, cle: "c", parLien: true }, "ines")).toBeNull();
    expect(identityOf({ ...base, cle: "c", parLien: true, participant }, "ines")).toEqual(participant);
  });
});

describe("managing", () => {
  it("needs the organiser's key: a participant's does not do", async () => {
    const { code, cle } = await create();
    const tom = (await answer(store, code, { prenom: "Tom", reponse: "oui" })).participant;
    for (const key of [null, "", newKey(), tom.cle]) {
      await refused(manageSortie(store, code, key, { titre: "Piraté" }), "cle");
      await refused(deleteSortie(store, code, key), "cle");
      await refused(checkOrganiser(store, code, key), "cle");
    }
    await expect(checkOrganiser(store, code, cle)).resolves.toBeUndefined();
  });

  it("picks a day and a place among those proposed", async () => {
    const { code, cle } = await create();
    const sortie = await manageSortie(store, code, cle, { dateRetenue: d1, lieuRetenu: "l3-4" });
    expect(sortie).toMatchObject({ dateRetenue: d1, lieuRetenu: "l3-4", revision: 1, expireLe: addDays(d1, 30) });
    await refused(manageSortie(store, code, cle, { dateRetenue: d3 }), "invalide");
    await refused(manageSortie(store, code, cle, { lieuRetenu: "autre" }), "invalide");
  });

  it("forgets the choice and the votes of an option taken away", async () => {
    const { code, cle } = await create();
    await answer(store, code, { prenom: "Tom", reponse: "oui", dates: [d1, d2] });
    await manageSortie(store, code, cle, { dateRetenue: d1 });
    const sortie = await manageSortie(store, code, cle, { dates: [d2, d3] });
    expect(sortie.dateRetenue).toBeNull();
    expect(sortie.participants[1].votes.dates).toEqual([d2]);
    // The organiser's own: what they propose suits them.
    expect(sortie.participants[0].votes.dates).toEqual([d2, d3]);
  });

  it("keeps a place typed by hand, with its votes, through a change", async () => {
    const { code, cle } = await create();
    const typed = (await readSortie(store, code)).lieux[1];
    const sortie = await manageSortie(store, code, cle, { lieux: [{ ref: typed.id }] });
    expect(sortie.lieux).toEqual([typed]);
    expect(sortie.participants[0].votes.lieux).toEqual([typed.id]);
  });

  it("closed, refuses answers until it opens again", async () => {
    const { code, cle } = await create();
    const { organisateurId } = await readSortie(store, code);
    await expect(changeAnswer(store, code, organisateurId, cle, { reponse: "peut-etre" })).resolves.toBeTruthy();
    await manageSortie(store, code, cle, { close: true });
    await refused(answer(store, code, { prenom: "Tom", reponse: "oui" }), "close");
    await refused(changeAnswer(store, code, organisateurId, cle, { reponse: "non" }), "close");
    await manageSortie(store, code, cle, { close: false });
    await expect(answer(store, code, { prenom: "Tom", reponse: "oui" })).resolves.toBeTruthy();
  });

  it("deleted, is gone for everyone", async () => {
    const { code, cle } = await create();
    await deleteSortie(store, code, cle);
    await refused(readSortie(store, code), "introuvable");
  });
});

describe("once the day has passed", () => {
  it("answers stop at six the next morning, except those the organiser adds; the accounts stay open", async () => {
    const { code, cle } = await create({ dates: [d1, d2] });
    const tom = (await answer(store, code, { prenom: "Tom", reponse: "oui", dates: [d1] })).participant;
    await manageSortie(store, code, cle, { dateRetenue: d1 });
    vi.useFakeTimers({ now: new Date(`${addDays(d1, 1)}T02:00:00+01:00`) });
    try {
      expect((await answer(store, code, { prenom: "Tard", reponse: "oui" })).sortie.passee).toBe(false);
      vi.setSystemTime(new Date(`${addDays(d1, 1)}T07:30:00+01:00`));
      expect((await readSortie(store, code)).passee).toBe(true);
      await refused(answer(store, code, { prenom: "Léa", reponse: "oui" }), "passee");
      await refused(changeAnswer(store, code, tom.id, tom.cle, { reponse: "non" }), "passee");
      await refused(answer(store, code, { prenom: "Léa", reponse: "oui" }, tom.cle), "cle");
      const { sortie } = await answer(store, code, { prenom: "Léa", reponse: "oui" }, cle);
      expect(sortie.participants.at(-1)).toMatchObject({ prenom: "Léa", aReconfirmer: false });
      await addDepense(store, code, tom.cle, { auteur: tom.id, libelle: "Taxi", centimes: 1200 });
      await writeMessage(store, code, tom.cle, { auteur: tom.id, texte: "Merci !" });
      // Put off to another day, it opens again.
      expect((await manageSortie(store, code, cle, { dateRetenue: d2 })).passee).toBe(false);
    } finally {
      vi.useRealTimers();
    }
  });
});

describe("keeping for 30 days", () => {
  it("is unreadable after the last day, then purged", async () => {
    const { code } = await create({ dates: [d1] });
    vi.useFakeTimers({ now: new Date(`${addDays(d1, 30)}T12:00:00Z`) });
    try {
      await expect(readSortie(store, code)).resolves.toBeTruthy();
      expect(await store.purge(parisToday())).toBe(0);
      vi.setSystemTime(new Date(`${addDays(d1, 31)}T12:00:00Z`));
      await refused(readSortie(store, code), "introuvable");
      expect(await store.purge(parisToday())).toBe(1);
      expect(await store.get(code)).toBeNull();
    } finally {
      vi.useRealTimers();
    }
  });
});

describe("the outing in a calendar", () => {
  const url = "https://exemple.test/sortie/abc";

  it("is one tentative entry per day, then one settled entry whose UID stays", async () => {
    const { code, cle } = await create();
    const open = sortieEntries(await readSortie(store, code), url, "fr");
    expect(open.map((e) => [e.date, e.tentative])).toEqual([[d1, true], [d2, true]]);

    const first = sortieEntries(await manageSortie(store, code, cle, { dateRetenue: d1 }), url, "fr");
    const second = sortieEntries(await manageSortie(store, code, cle, { dateRetenue: d2, heure: "21:30" }), url, "fr");
    expect(first).toHaveLength(1);
    expect(second).toHaveLength(1);
    expect(second[0].uid).toBe(first[0].uid);
    expect(second[0].sequence).toBeGreaterThan(first[0].sequence!);
    expect(second[0]).toMatchObject({ date: d2, hour: "21:30" });
    // A reminder three hours before, once the day is settled and has a time.
    const file = (entries: ReturnType<typeof sortieEntries>) => toIcs(entries);
    expect(file(second)).toMatch(/BEGIN:VALARM\r\n[\s\S]*TRIGGER:-PT3H\r\nEND:VALARM\r\nEND:VEVENT/);
    expect(file(open)).not.toContain("VALARM");
    expect(file([{ ...second[0], hour: null }])).not.toContain("VALARM");
  });

  it("never holds the names of the people", async () => {
    const { code } = await create();
    await answer(store, code, { prenom: "Barnabé", reponse: "oui" });
    const ics = toIcs(sortieEntries(await readSortie(store, code), url, "fr"), { feed: "x" });
    expect(ics).not.toMatch(/Barnab|Inès/);
  });
});

describe("free text", () => {
  it("spots addresses, not ordinary punctuation", () => {
    for (const text of ["https://a.b", "HTTP://X", "www.site", "viens sur promo.com !", "bit.ly/abc", "javascript:alert(1)", "t.me/x"]) {
      expect(hasLink(text), text).toBe(true);
    }
    for (const text of ["Rendez-vous à 20h.On y va", "RDV: 19h30/20h", "Bar à vins, 2.50 €", "M. Dupont", "etc...", "Dress code : noir"]) {
      expect(hasLink(text), text).toBe(false);
    }
    expect(hasContact("Léa 2")).toBe(false);
    expect(hasContact("0612345678")).toBe(true);
  });

  it("drops the characters that hide or turn a text around", () => {
    expect(cleanLine("  Inès\u202e\u200b \n  B. ")).toBe("Inès B.");
    expect(cleanLine(`a${"\u0301".repeat(40)}`).length).toBeLessThan(6);
    expect(cleanLine("👩‍🎓")).toBe("👩‍🎓");
    expect(cleanText("a\r\n\r\nb\nc\nd\ne\nf")).toBe("a\nb\nc\nd e f");
  });
});

describe("the discussion", () => {
  const guest = async (code: string, prenom: string) =>
    (await answer(store, code, { prenom, reponse: "oui" })).participant;

  it("takes messages from whoever answered, with their own key, even once answers are closed", async () => {
    const { code, cle } = await create();
    const tom = await guest(code, "Tom");
    const lea = await guest(code, "Léa");
    await manageSortie(store, code, cle, { close: true });
    const { messages } = await writeMessage(store, code, tom.cle, { auteur: tom.id, texte: "  J'arrive à 21 h  " });
    expect(messages).toMatchObject([{ auteurId: tom.id, texte: "J'arrive à 21 h" }]);
    await refused(writeMessage(store, code, lea.cle, { auteur: tom.id, texte: "Faux" }), "cle");
    await refused(writeMessage(store, code, null, { auteur: tom.id, texte: "Faux" }), "cle");
    await refused(writeMessage(store, code, tom.cle, { auteur: tom.id, texte: " " }), "invalide");
    await refused(writeMessage(store, code, tom.cle, { auteur: tom.id, texte: "voir https://x.example" }), "lien_site");
  });

  it("lets the author and the organiser delete, nobody else", async () => {
    const { code, cle } = await create();
    const tom = await guest(code, "Tom");
    const lea = await guest(code, "Léa");
    const write = async (texte: string) =>
      (await writeMessage(store, code, tom.cle, { auteur: tom.id, texte })).messages.at(-1)!.id;
    const [a, b] = [await write("un"), await write("deux")];
    await refused(removeMessage(store, code, a, lea.cle), "cle");
    await removeMessage(store, code, a, tom.cle);
    expect((await removeMessage(store, code, b, cle)).messages).toEqual([]);
  });

  it("forgets the messages of someone who leaves", async () => {
    const { code } = await create();
    const tom = await guest(code, "Tom");
    await writeMessage(store, code, tom.cle, { auteur: tom.id, texte: "Finalement non" });
    expect((await removeAnswer(store, code, tom.id, tom.cle)).messages).toEqual([]);
  });

  it("stops at its limit", async () => {
    const { code } = await create();
    const tom = await guest(code, "Tom");
    const send = () => writeMessage(store, code, tom.cle, { auteur: tom.id, texte: "ok" });
    for (let i = 0; i < LIMITS.messages; i++) await send();
    await refused(send(), "discussion_pleine");
  });
});
