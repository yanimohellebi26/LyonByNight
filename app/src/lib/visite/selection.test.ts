import { describe, expect, it } from "vitest";
import { getLieu } from "@/lib/data/guide";
import { decodeTrip, encodeTrip } from "./address";
import { loadCodes, loadPlaces, withChosen } from "./load";
import { readSelection, tripOf } from "./selection";

const idOf = (slug: string) => getLieu(slug)!.id;
/** A hall, a bar and a bakery: not all of them are places the generator uses. */
const slugs = ["le-sucre-club", "bourse-du-travail", "the-monkey-club"];

describe("a selection from the map", () => {
  it("reads the address: eight at most, none twice", () => {
    expect(readSelection("a,b,a,,c")).toEqual(["a", "b", "c"]);
    expect(readSelection("1,2,3,4,5,6,7,8,9")).toHaveLength(8);
    expect(readSelection(null)).toEqual([]);
  });

  it("makes a trip of these places and no others, all kept", () => {
    const ids = slugs.map(idOf);
    const { days } = tripOf(withChosen(loadPlaces("fr"), ids, "fr"), ids);
    expect(days).toHaveLength(1);
    expect(days[0].map((s) => s.id).sort()).toEqual([...ids].sort());
    expect(days[0].every((s) => s.locked)).toBe(true);
  });

  it("ends with the club, never starts with it", () => {
    const ids = ["le-sucre-club", "the-monkey-club", "les-subs", "parc-blandan"].map(idOf);
    const { days } = tripOf(withChosen(loadPlaces("fr"), ids, "fr"), ids);
    expect(days[0].at(-1)?.id).toBe(idOf("le-sucre-club"));
  });

  it("shares eight places over two days", () => {
    const ids = loadPlaces("fr")
      .slice(0, 8)
      .map((p) => p.id);
    const { days } = tripOf(loadPlaces("fr"), ids);
    expect(days.map((d) => d.length)).toEqual([4, 4]);
  });

  it("can be sent as an address, even with a place the generator does not use", () => {
    const ids = slugs.map(idOf);
    const trip = tripOf(withChosen(loadPlaces("fr"), ids, "fr"), ids);
    const read = decodeTrip(new URLSearchParams(encodeTrip(trip)), loadCodes());
    expect(read.missing).toBe(0);
    expect(read.days).toEqual(trip.days);
  });
});
