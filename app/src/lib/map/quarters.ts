import type { Coordonnees } from "@/types";

export interface Quarter extends Coordonnees {
  readonly id: string;
  readonly nom: string;
}

/** The names people use to say where they are, with a point at the heart of each. */
export const QUARTERS: readonly Quarter[] = [
  { id: "vieux-lyon", nom: "Vieux Lyon", lat: 45.7625, lng: 4.8272 },
  { id: "fourviere", nom: "Fourvière", lat: 45.7615, lng: 4.8195 },
  { id: "terreaux", nom: "Terreaux", lat: 45.7672, lng: 4.8343 },
  { id: "pentes", nom: "Pentes de la Croix-Rousse", lat: 45.7706, lng: 4.832 },
  { id: "croix-rousse", nom: "Croix-Rousse", lat: 45.7775, lng: 4.8305 },
  { id: "cordeliers", nom: "Cordeliers", lat: 45.7633, lng: 4.8358 },
  { id: "bellecour", nom: "Bellecour", lat: 45.7578, lng: 4.8322 },
  { id: "perrache", nom: "Ainay, Perrache", lat: 45.7505, lng: 4.8278 },
  { id: "confluence", nom: "Confluence", lat: 45.7405, lng: 4.818 },
  { id: "guillotiere", nom: "Guillotière", lat: 45.7545, lng: 4.8435 },
  { id: "jean-mace", nom: "Jean Macé", lat: 45.7462, lng: 4.8425 },
  { id: "gerland", nom: "Gerland", lat: 45.7305, lng: 4.832 },
  { id: "brotteaux", nom: "Brotteaux", lat: 45.7668, lng: 4.8545 },
  { id: "foch", nom: "Foch", lat: 45.7692, lng: 4.8445 },
  { id: "tete-d-or", nom: "Parc de la Tête d'Or", lat: 45.7772, lng: 4.8525 },
  { id: "part-dieu", nom: "Part-Dieu", lat: 45.7606, lng: 4.8565 },
  { id: "monplaisir", nom: "Monplaisir", lat: 45.745, lng: 4.8705 },
  { id: "montchat", nom: "Montchat", lat: 45.753, lng: 4.8785 },
  { id: "etats-unis", nom: "États-Unis", lat: 45.7325, lng: 4.8615 },
  { id: "vaise", nom: "Vaise", lat: 45.7785, lng: 4.8055 },
  { id: "duchere", nom: "La Duchère", lat: 45.7885, lng: 4.798 },
  { id: "point-du-jour", nom: "Point du Jour", lat: 45.7505, lng: 4.7985 },
  { id: "charpennes", nom: "Charpennes", lat: 45.7705, lng: 4.8675 },
  { id: "la-doua", nom: "La Doua", lat: 45.782, lng: 4.873 },
  { id: "gratte-ciel", nom: "Gratte-Ciel", lat: 45.769, lng: 4.8805 },
];

const SHRINK = Math.cos((45.76 * Math.PI) / 180);

export function quarterOf({ lat, lng }: Coordonnees): Quarter {
  let best = QUARTERS[0];
  let least = Infinity;
  for (const q of QUARTERS) {
    const d = (q.lat - lat) ** 2 + ((q.lng - lng) * SHRINK) ** 2;
    if (d < least) [best, least] = [q, d];
  }
  return best;
}

export interface QuarterMark {
  readonly quarter: Quarter;
  readonly count: number;
}

/** Pixels on a map 512 pixels wide at zoom 0. */
function pixel({ lat, lng }: Coordonnees, zoom: number) {
  const scale = 512 * 2 ** zoom;
  const y = Math.log(Math.tan(Math.PI / 4 + (lat * Math.PI) / 360));
  return {
    x: ((lng + 180) / 360) * scale,
    y: (0.5 - y / (2 * Math.PI)) * scale,
  };
}

const LABEL_HEIGHT = 34;
const labelWidth = (nom: string) => nom.length * 7.2 + 58;

/** Places by id of quarter. */
export type QuarterCounts = Readonly<Record<string, number>>;

export function countQuarters(places: readonly { readonly coordonnees: Coordonnees }[]): QuarterCounts {
  const counts: Record<string, number> = {};
  for (const { coordonnees } of places) {
    const { id } = quarterOf(coordonnees);
    counts[id] = (counts[id] ?? 0) + 1;
  }
  return counts;
}

/**
 * One label per quarter with its number of places. Where two labels would
 * overlap, the smaller quarter is counted with its bigger neighbour: no place is lost.
 */
export function quarterMarks(counts: QuarterCounts, zoom: number): QuarterMark[] {
  const shown: { quarter: Quarter; count: number; x: number; y: number }[] = [];
  const filled = QUARTERS.flatMap((quarter) => (counts[quarter.id] ? [{ quarter, count: counts[quarter.id] }] : []));
  for (const { quarter, count } of filled.sort((a, b) => b.count - a.count)) {
    const at = pixel(quarter, zoom);
    const near = shown.find(
      (s) =>
        Math.abs(s.x - at.x) < (labelWidth(s.quarter.nom) + labelWidth(quarter.nom)) / 2 &&
        Math.abs(s.y - at.y) < LABEL_HEIGHT,
    );
    if (near) near.count += count;
    else shown.push({ quarter, count, ...at });
  }
  return shown.map(({ quarter, count }) => ({ quarter, count }));
}
