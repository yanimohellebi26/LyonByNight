import { codeOf } from "./address";
import { NO_CLOSURES } from "./closures";
import { closedDays } from "./hours";
import type { Place, Theme } from "./types";

/**
 * Places made up for the tests: a small city with every kind of opening hours.
 * They are never shown; the site reads data/*.json.
 */

const daily = (from: number, to: number, days = [0, 1, 2, 3, 4, 5, 6]): [number, number][] =>
  days.map((d) => [d * 1440 + from * 60, d * 1440 + to * 60]);

export function place(id: string, over: Partial<Place> = {}): Place {
  const hours = over.hours === undefined ? daily(9, 19) : over.hours;
  return {
    id,
    code: codeOf(id),
    nom: `Essai ${id}`,
    slug: id,
    roles: ["visit"],
    themes: ["culture"],
    genre: "",
    coordonnees: { lat: 45.7625, lng: 4.8272 },
    adresse: null,
    arrondissement: "5e",
    priority: 2,
    minutes: 60,
    minutesKnown: true,
    moments: [],
    interior: true,
    hours,
    hoursText: null,
    closed: { ...NO_CLOSURES, weekdays: hours ? closedDays(hours) : [] },
    closures: null,
    season: null,
    months: null,
    free: null,
    price: null,
    studentPrice: null,
    priceNote: null,
    priceRange: null,
    booking: null,
    transport: null,
    why: null,
    tip: null,
    website: null,
    funicular: [],
    auto: true,
    sources: [],
    ...over,
  };
}

const AREAS = [
  { lat: 45.7625, lng: 4.8272 },
  { lat: 45.7676, lng: 4.8338 },
  { lat: 45.7395, lng: 4.8175 },
  { lat: 45.7615, lng: 4.8545 },
  { lat: 45.776, lng: 4.831 },
  { lat: 45.7785, lng: 4.8535 },
  { lat: 45.7455, lng: 4.842 },
];
const VISITS: Theme[] = ["culture", "patrimoine", "vues", "sport", "manger"];

/** Seven neighbourhoods, each with ten visits, four tables and three bars. */
export function city(): Place[] {
  return AREAS.flatMap((area, a) => {
    const near = (i: number) => ({
      lat: area.lat + 0.0012 * Math.sin(i * 2.4) * (1 + i / 8),
      lng: area.lng + 0.0016 * Math.cos(i * 2.4) * (1 + i / 8),
    });
    const visits = Array.from({ length: 10 }, (_, i) => {
      const theme = VISITS[i % 5];
      const interior = i % 2 === 0;
      return place(`v${a}-${i}`, {
        themes: [theme],
        coordonnees: near(i),
        priority: ((i % 3) + 1) as 1 | 2 | 3,
        minutes: [45, 60, 90, 30][i % 4],
        interior,
        free: i % 3 === 0 ? true : null,
        price: i % 3 === 0 ? null : 6 + i,
        studentPrice: i % 3 === 1 ? 0 : null,
        hours: !interior ? null : i === 4 ? daily(10, 18, [2, 3, 4, 5, 6]) : i === 6 ? null : daily(9, 19),
      });
    });
    const meals = Array.from({ length: 4 }, (_, i) =>
      place(`r${a}-${i}`, {
        roles: ["meal"],
        themes: ["manger"],
        genre: i % 2 ? "bouchon" : "restaurant",
        coordonnees: near(i + 11),
        priority: 4,
        interior: null,
        priceRange: i === 3 ? [48, 70] : [12 + 4 * i, 30],
        hours: [...daily(12, 14, i ? [1, 2, 3, 4, 5, 6] : undefined), ...daily(19, 22, i ? [0, 1, 2, 3, 4, 5] : undefined)],
      })
    );
    const bars = Array.from({ length: 3 }, (_, i) =>
      place(`b${a}-${i}`, {
        roles: ["bar"],
        themes: ["fetes"],
        genre: i === 2 ? "club" : "bieres",
        coordonnees: near(i + 16),
        priority: 3,
        interior: null,
        minutes: i === 2 ? 120 : 60,
        hours: i === 2 ? daily(23, 29, [3, 4, 5]) : daily(17, 25, [1, 2, 3, 4, 5]),
      })
    );
    return [...visits, ...meals, ...bars];
  });
}
