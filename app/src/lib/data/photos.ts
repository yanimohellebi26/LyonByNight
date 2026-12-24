import { readFileSync } from "fs";
import { getDataFilePath } from "@/lib/utils/data-path";
import { QUARTIERS } from "@/lib/quartiers";
import type { PhotoCredit, PlacePhoto } from "@/types/guide";

const files = new Map<string, Readonly<Record<string, PhotoCredit>>>();

function read(name: "photos.json" | "ambiance.json"): Readonly<Record<string, PhotoCredit>> {
  const known = files.get(name);
  if (known) return known;
  const data = JSON.parse(readFileSync(getDataFilePath(name), "utf-8")) as Record<string, PhotoCredit>;
  files.set(name, data);
  return data;
}

/** The photograph of a place with its credit, when there is a free one. */
export const photoOf = (slug: string): PhotoCredit | null => read("photos.json")[slug] ?? null;

/** What a list needs of it. */
export function photoForList(slug: string): PlacePhoto | undefined {
  const photo = photoOf(slug);
  return photo ? { fichier: photo.fichier, alt: { fr: photo.alt_fr, en: photo.alt_en } } : undefined;
}

/** A photograph of Lyon for a page or a section; a district one stands in until it is there. */
export function ambiance(name: string, quartier: string): PlacePhoto {
  const photo = read("ambiance.json")[name];
  if (photo) return { fichier: photo.fichier, alt: { fr: photo.alt_fr, en: photo.alt_en } };
  const q = QUARTIERS.find(({ id }) => id === quartier) ?? QUARTIERS[0];
  return { fichier: `/images/quartiers/${q.id}.webp`, alt: q.alt };
}

/** Every photograph shown, for the page of credits. */
export const allCredits = (): readonly PhotoCredit[] => [
  ...Object.values(read("ambiance.json")),
  ...Object.values(read("photos.json")),
];
