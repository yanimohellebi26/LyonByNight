import { expect, it } from "vitest";
import { getGuide } from "@/lib/data/guide";
import { offlinePlace } from "./offline";

const any = getGuide()[0];

it("puts the days that share their hours together", () => {
  const day = (n: number, from: number, to: number) => [n * 1440 + from, n * 1440 + to] as const;
  const lieu = {
    ...any,
    ouvertures: [day(1, 600, 1140), day(2, 600, 1140), day(3, 600, 1140), day(5, 1080, 1560)],
  };
  const { horaires } = offlinePlace(lieu, "fr");
  expect(horaires!.map((h) => ({ ...h, heures: h.heures.replace(/\s/g, " ") }))).toEqual([
    { jours: "lundi", heures: "fermé" },
    { jours: "mardi – jeudi", heures: "10 h à 19 h" },
    { jours: "vendredi", heures: "fermé" },
    { jours: "samedi", heures: "18 h à 2 h" },
    { jours: "dimanche", heures: "fermé" },
  ]);
});

it("says nothing of hours no source gives", () => {
  expect(offlinePlace({ ...any, ouvertures: null }, "en").horaires).toBeNull();
});
