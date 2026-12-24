import { haversineDistance } from "@/lib/utils/geo";
import type { Coordonnees } from "@/types";

/** As the crow flies. */
export const metersBetween = (a: Coordonnees, b: Coordonnees) =>
  1000 * haversineDistance(a.lat, a.lng, b.lat, b.lng);

/**
 * Neighbourhoods a visitor walks in, by their centre; a place belongs to the
 * nearest. `hill` marks the two plateaux above the rivers.
 */
export const ZONES = [
  { id: "vieux-lyon", lat: 45.7625, lng: 4.8272, hill: false },
  { id: "fourviere", lat: 45.7612, lng: 4.8205, hill: true },
  { id: "terreaux", lat: 45.7676, lng: 4.8338, hill: false },
  { id: "pentes", lat: 45.7705, lng: 4.8325, hill: false },
  { id: "croix-rousse", lat: 45.776, lng: 4.831, hill: true },
  { id: "bellecour", lat: 45.7588, lng: 4.8332, hill: false },
  { id: "ainay", lat: 45.7518, lng: 4.8275, hill: false },
  { id: "confluence", lat: 45.7395, lng: 4.8175, hill: false },
  { id: "guillotiere", lat: 45.7545, lng: 4.8445, hill: false },
  { id: "part-dieu", lat: 45.7615, lng: 4.8545, hill: false },
  { id: "brotteaux", lat: 45.7685, lng: 4.8525, hill: false },
  { id: "tete-dor", lat: 45.7785, lng: 4.8535, hill: false },
  { id: "gerland", lat: 45.731, lng: 4.8315, hill: false },
  { id: "jean-mace", lat: 45.7455, lng: 4.842, hill: false },
  { id: "monplaisir", lat: 45.745, lng: 4.8705, hill: false },
  { id: "etats-unis", lat: 45.7315, lng: 4.862, hill: false },
  { id: "montchat", lat: 45.756, lng: 4.878, hill: false },
  { id: "vaise", lat: 45.776, lng: 4.806, hill: false },
  { id: "ile-barbe", lat: 45.7975, lng: 4.8315, hill: false },
  { id: "point-du-jour", lat: 45.7515, lng: 4.798, hill: true },
] as const;

export type ZoneId = (typeof ZONES)[number]["id"];

export function zoneOf(c: Coordonnees): (typeof ZONES)[number] {
  let best: (typeof ZONES)[number] = ZONES[0];
  let distance = Infinity;
  for (const z of ZONES) {
    const d = metersBetween(c, z);
    if (d < distance) [best, distance] = [z, d];
  }
  return best;
}

/** Where a day can start: main stations and metro stops. */
export const STARTS = [
  { id: "part-dieu", lat: 45.7606, lng: 4.8595 },
  { id: "perrache", lat: 45.7492, lng: 4.8262 },
  { id: "bellecour", lat: 45.7578, lng: 4.832 },
  { id: "hotel-de-ville", lat: 45.7675, lng: 4.836 },
  { id: "vieux-lyon", lat: 45.7599, lng: 4.8259 },
  { id: "croix-rousse", lat: 45.7743, lng: 4.8318 },
  { id: "guillotiere", lat: 45.7553, lng: 4.8424 },
  { id: "jean-mace", lat: 45.7459, lng: 4.8423 },
  { id: "vaise", lat: 45.7803, lng: 4.8045 },
] as const;

export type StartId = (typeof STARTS)[number]["id"];

export const startPoint = (id: string | null) => STARTS.find((s) => s.id === id) ?? null;
