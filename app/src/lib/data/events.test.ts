import { describe, expect, it } from "vitest";
import { getEventById, getEvents, isAt } from "./events";

describe("the events of a place", () => {
  const at = (lieu_nom: string, nom: string) => isAt({ lieu_id: "", lieu_nom }, { id: "x", nom });

  it("recognises a place under the words of the agenda", () => {
    expect(at("Transbordeur, Villeurbanne", "Le Transbordeur")).toBe(true);
    expect(at("Musée des Confluences, Lyon 2e", "Musée des Confluences")).toBe(true);
    expect(at("Célestins, théâtre de Lyon, Lyon 2e", "Théâtre des Marronniers")).toBe(false);
  });

  it("does not hand over the events that only say Lyon", () => {
    expect(at("Lyon", "Bar de Lyon")).toBe(false);
    expect(at("Lyon", "Les")).toBe(false);
  });
});

it("finds an event again when the end of its id changed, never another one", async () => {
  const words = (id: string) => id.replace(/-[0-9a-f]{6}$/, "");
  const events = await getEvents();
  const count = new Map<string, number>();
  for (const { id } of events) count.set(words(id), (count.get(words(id)) ?? 0) + 1);
  const alone = events.find((e) => count.get(words(e.id)) === 1)!;
  expect(await getEventById(`${words(alone.id)}-000000`)).toEqual(alone);
  expect(await getEventById(words(alone.id))).toBeNull();
  const twice = events.find((e) => count.get(words(e.id))! > 1);
  if (twice) expect(await getEventById(`${words(twice.id)}-000000`)).toBeNull();
});
