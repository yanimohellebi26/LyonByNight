import { expect, it } from "vitest";
import { getGuide, getLieu } from "@/lib/data/guide";
import { placeTitle } from "./title";

it("tells a place from the others of the same name", () => {
  expect(placeTitle(getLieu("le-sucre-club")!, "Club")).toBe("Le Sucre, club, Lyon 2e");
  const gym = getGuide().find((l) => l.nom === "Basic-Fit" && l.adresse && l.arrondissement)!;
  expect(placeTitle(gym, "Salle de sport")).toMatch(/^Basic-Fit, salle de sport, .+, Lyon \de$/);
  expect(placeTitle({ ...getLieu("le-sucre-club")!, nom: "Café X" }, "Café")).toBe("Café X, Lyon 2e");
});
