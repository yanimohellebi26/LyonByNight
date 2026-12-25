import type { Coordonnees } from "@/types";
import { normalizeText } from "@/lib/search/keywords";

export interface Station extends Coordonnees {
  readonly nom: string;
  /** Shorter names people type */
  readonly aussi?: readonly string[];
  /** Names of a quarter or of something else too: the station only when "métro" is said. */
  readonly metro?: readonly string[];
}

/** The stops of public/metro.geojson, that the map draws. */
export const STATIONS: readonly Station[] = [
  { nom: "Ampère - Victor Hugo", lat: 45.75305, lng: 4.82918, aussi: ["ampere"] },
  { nom: "Bellecour", lat: 45.75732, lng: 4.83323, metro: ["bellecour"] },
  { nom: "Brotteaux", lat: 45.76712, lng: 4.85936, metro: ["brotteaux"] },
  { nom: "Charpennes - Charles Hernu", lat: 45.77052, lng: 4.86398, metro: ["charpennes"] },
  { nom: "Cordeliers", lat: 45.76331, lng: 4.83581, metro: ["cordeliers"] },
  { nom: "Croix-Paquet", lat: 45.77101, lng: 4.8362 },
  { nom: "Croix-Rousse", lat: 45.77453, lng: 4.83186, metro: ["croix rousse"] },
  { nom: "Cuire", lat: 45.78532, lng: 4.83263, metro: ["cuire"] },
  { nom: "Cusset", lat: 45.76563, lng: 4.90084 },
  { nom: "Debourg", lat: 45.73107, lng: 4.83346 },
  { nom: "Flachet - Alain Gilles", lat: 45.76776, lng: 4.88928, aussi: ["flachet"] },
  { nom: "Foch", lat: 45.76875, lng: 4.84439 },
  { nom: "Fourvière", lat: 45.76238, lng: 4.82148, metro: ["fourviere"] },
  { nom: "Gare Part-Dieu - Vivier Merle", lat: 45.76163, lng: 4.85744, aussi: ["gare part dieu", "gare de la part dieu", "gare de lyon part dieu", "vivier merle"] },
  { nom: "Gare d'Oullins", lat: 45.71669, lng: 4.81453 },
  { nom: "Gare de Vaise - Gérard Collomb", lat: 45.78057, lng: 4.80452, aussi: ["gare de vaise"] },
  { nom: "Gare de Vénissieux", lat: 45.70546, lng: 4.888 },
  { nom: "Garibaldi", lat: 45.75161, lng: 4.85348 },
  { nom: "Gorge de Loup", lat: 45.76644, lng: 4.80548 },
  { nom: "Grange Blanche", lat: 45.74293, lng: 4.87884 },
  { nom: "Gratte-Ciel", lat: 45.76904, lng: 4.88231, metro: ["gratte ciel"] },
  { nom: "Guillotière - Gabriel Péri", lat: 45.75534, lng: 4.84283, aussi: ["gabriel peri"], metro: ["guillotiere"] },
  { nom: "Hénon", lat: 45.77948, lng: 4.8275 },
  { nom: "Hôtel de Ville - Louis Pradel", lat: 45.76771, lng: 4.83603, aussi: ["hotel de ville", "louis pradel"] },
  { nom: "Jean Macé", lat: 45.74598, lng: 4.84234, metro: ["jean mace"] },
  { nom: "Laennec", lat: 45.73837, lng: 4.88656 },
  { nom: "Laurent Bonnevay - Astroballe", lat: 45.76412, lng: 4.90882, aussi: ["laurent bonnevay", "bonnevay", "astroballe"] },
  { nom: "Masséna", lat: 45.76959, lng: 4.85342 },
  { nom: "Mermoz - Pinel", lat: 45.73056, lng: 4.88728, aussi: ["mermoz", "pinel"] },
  { nom: "Minimes - Théâtres romains", lat: 45.75865, lng: 4.82137, aussi: ["minimes"] },
  { nom: "Monplaisir - Lumière", lat: 45.74551, lng: 4.87137, metro: ["monplaisir"] },
  { nom: "Oullins Centre", lat: 45.71434, lng: 4.80526 },
  { nom: "Parilly", lat: 45.71951, lng: 4.88753 },
  { nom: "Perrache", lat: 45.74962, lng: 4.82679, metro: ["perrache"] },
  { nom: "Place Guichard - Bourse du Travail", lat: 45.7592, lng: 4.84737, aussi: ["place guichard", "guichard"] },
  { nom: "Place Jean Jaurès", lat: 45.73756, lng: 4.83732, aussi: ["jean jaures"] },
  { nom: "République - Villeurbanne", lat: 45.77057, lng: 4.87399, metro: ["republique"] },
  { nom: "Saint-Genis-Laval Hôpital Lyon Sud", lat: 45.70174, lng: 4.80434, aussi: ["hopital lyon sud"] },
  { nom: "Saint-Just", lat: 45.7572, lng: 4.81648 },
  { nom: "Sans Souci", lat: 45.74757, lng: 4.86524 },
  { nom: "Saxe - Gambetta", lat: 45.7536, lng: 4.84683 },
  { nom: "Stade de Gerland—Le LOU", lat: 45.72675, lng: 4.83084, aussi: ["stade de gerland"] },
  { nom: "Valmy", lat: 45.7746, lng: 4.80539 },
  { nom: "Vaulx-en-Velin - La Soie", lat: 45.76124, lng: 4.92195, metro: ["la soie"] },
  { nom: "Vieux Lyon - Cathédrale Saint-Jean", lat: 45.76004, lng: 4.82588, metro: ["vieux lyon"] },
];

/** Stops of the two funiculars only: near them, "métro" would be wrong. */
export const FUNICULAR = ["Fourvière", "Minimes - Théâtres romains", "Saint-Just"];

/** Km: some eight minutes on foot. */
export const STATION_RADIUS = 0.6;

const flat = (text: string) =>
  normalizeText(text)
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
const METRO = "(?:(?:pres (?:du|de la)|autour du|near) )?(?:station (?:de )?)?(?:metro|subway)(?: station)? ";
/** "rue Garibaldi" is a street, not the station of that name. */
const STREET = "(?<!\\b(?:rue|cours|avenue|av|quai|boulevard|bd|allee|montee)(?: de la| de| du| des| d| l)?(?: \\w+)? )";

interface Reading {
  readonly station: Station;
  readonly ask: RegExp;
}

// The longest names first: "gare part dieu" before "part dieu".
const READINGS: readonly Reading[] = STATIONS.flatMap((station) => {
  const names = [flat(station.nom), ...(station.aussi ?? [])].filter((n) => !station.metro?.includes(n));
  return [
    ...names.map((n) => ({ station, length: n.length, ask: new RegExp(`${STREET}\\b(?:${METRO})?${n}(?: (?:metro|station))*\\b`) })),
    ...(station.metro ?? []).map((n) => ({ station, length: n.length, ask: new RegExp(`\\b(?:${METRO}${n}|${n} (?:metro|station)(?: station)?)\\b`) })),
  ];
}).sort((a, b) => b.length - a.length);

/** The metro station a search names, and the words that are left. */
export function stationIn(query: string): { readonly station: Station; readonly rest: string } | null {
  const text = flat(query);
  for (const { station, ask } of READINGS) {
    if (ask.test(text)) return { station, rest: text.replace(ask, " ").trim() };
  }
  return null;
}
