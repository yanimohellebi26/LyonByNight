import { createTranslator } from "next-intl";
import { describe, expect, it } from "vitest";
import en from "../../../messages/en.json";
import fr from "../../../messages/fr.json";
import { getGuide } from "@/lib/data/guide";
import type { Lieu } from "@/types/guide";
import { DAY } from "./hours";
import { placePhrase, type PhraseTranslator } from "./phrase";

const TODAY = "2026-12-25";
const t: Record<"fr" | "en", PhraseTranslator> = {
  fr: createTranslator({ locale: "fr", messages: fr, namespace: "phrase" }),
  // The two files have the same keys; only the words differ.
  en: createTranslator({ locale: "en", messages: en as unknown as typeof fr, namespace: "phrase" }),
};
const say = (lieu: Lieu, lang: "fr" | "en" = "fr") =>
  placePhrase(lieu, t[lang], (c) => ({ fr, en })[lang].cuisine[c as "french"], lang, TODAY)?.replaceAll("\u00a0", " ");

const night = (d: number, from: number, to: number) => [d * DAY + from * 60, d * DAY + to * 60] as const;
/** 150 m from the station Guillotière */
const bar: Lieu = {
  ...getGuide().find((l) => l.univers === "sortir")!,
  nom: "Le Test",
  genres: ["bar", "cocktails"],
  cuisine: [],
  coordonnees: { lat: 45.75534, lng: 4.8445 },
  ouvertures: null,
  horaires_a_verifier: false,
  terrasse: null,
  guides: [],
  tarif: undefined,
};

describe("the sentence under the name", () => {
  it("says the kind, the station, the evenings, the pint and who names the place", () => {
    const full: Lieu = {
      ...bar,
      ouvertures: [0, 1, 2, 3, 4, 5, 6].map((d) => night(d, 18, 25)),
      tarif: { releve_le: "2026-12-24", sources: [], pinte: 6 },
      guides: [
        { nom: "Le Bonbon Lyon", url: "https://a", date: null },
        { nom: "Paris Zigzag", url: "https://b", date: null },
      ],
    };
    expect(say(full)).toBe(
      "Bar à cocktails à environ 150 m du métro Guillotière - Gabriel Péri, ouvert tous les soirs, jusqu'à 1 h. Pinte à 6 €, relevée en décembre 2026. Adresse citée par Le Bonbon Lyon et Paris Zigzag.",
    );
    expect(say(full, "en")).toBe(
      "Cocktail bar about 150 m from Guillotière - Gabriel Péri metro station, open every evening, until 01:00. Pint at €6, read in December 2026. Named by Le Bonbon Lyon and Paris Zigzag.",
    );
  });

  it("is not written when there is only a kind and a place to say", () => {
    expect(say(bar)).toBeUndefined();
    expect(say({ ...bar, terrasse: true })).toBeUndefined();
  });

  it("leaves out hours that are to be checked, and prices that are old", () => {
    const doubtful: Lieu = { ...bar, ouvertures: [night(3, 18, 25)], horaires_a_verifier: true };
    expect(say(doubtful)).toBeUndefined();
    expect(say({ ...bar, tarif: { releve_le: "2023-01-01", sources: [], pinte: 4 } })).toBeUndefined();
  });

  it("tells the days apart", () => {
    const hours = (...ouvertures: (readonly [number, number])[]) => say({ ...bar, ouvertures })!.split("Péri, ")[1];
    expect(hours(...[1, 2, 3, 4, 5].map((d) => night(d, 18, 23 + 59 / 60)))).toBe("ouvert le soir du mardi au samedi, jusqu'à minuit.");
    expect(hours(...[1, 2, 3, 4, 5, 6].map((d) => night(d, 18, d > 3 ? 27 : 25)))).toBe(
      "ouvert tous les soirs sauf le lundi, jusqu'à 1 h ou 3 h selon le jour.",
    );
    // A club that opens at midnight on Friday belongs to Friday night; a bar shut at six has no evening.
    expect(hours(night(5, 0, 5))).toBe("ouvert le vendredi soir, jusqu'à 5 h.");
    expect(say({ ...bar, ouvertures: [night(2, 9, 18)] })).toBeUndefined();
  });

  it("holds for the whole guide, in both languages, and names no guide the record does not have", () => {
    const written = getGuide().filter((l) => say(l));
    expect(written.length).toBeGreaterThan(1000);
    for (const lieu of written) {
      expect(["sortir", "manger"]).toContain(lieu.univers);
      for (const lang of ["fr", "en"] as const) expect(say(lieu, lang), lieu.slug).not.toMatch(/undefined|null|NaN|\bphrase\.|\{|\s,|,,|\.\./);
      if (/citée par/.test(say(lieu)!)) expect(lieu.guides.length).toBeGreaterThan(0);
      if (/Pinte/.test(say(lieu)!)) expect(lieu.tarif?.pinte).toBeDefined();
    }
  });
});
