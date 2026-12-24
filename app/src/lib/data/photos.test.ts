import { existsSync, readFileSync, statSync } from "fs";
import { join } from "path";
import { describe, expect, it } from "vitest";

type Photo = Record<"fichier" | "titre" | "auteur" | "licence" | "licence_url" | "source" | "alt_fr" | "alt_en" | "origine", string> & {
  largeur: number;
  hauteur: number;
};

const lire = (nom: string) => JSON.parse(readFileSync(join(process.cwd(), "..", "data", nom), "utf8"));
const photos: Record<string, Photo> = lire("photos.json");
const ambiance: Record<string, Photo> = lire("ambiance.json");
const slugs = new Set([...lire("lieux.json"), ...lire("adresses.json")].map((x: { slug: string }) => x.slug));

const LICENCES = /^(CC0|Public domain|CC BY(-SA)? \d|Licence Ouverte)/;

/** Every reason a photo may not go online. */
function defauts(cle: string, p: Photo, dossier: string, maxKo: number): string[] {
  const d: string[] = [];
  const fichier = join(process.cwd(), "public", p.fichier);
  if (p.fichier !== `/images/${dossier}/${cle}.webp`) d.push(`${cle} : chemin ${p.fichier}`);
  if (!existsSync(fichier)) d.push(`${cle} : fichier absent`);
  else if (statSync(fichier).size > maxKo * 1024) d.push(`${cle} : fichier trop lourd`);
  for (const k of ["titre", "auteur", "alt_fr", "alt_en"] as const) if (!p[k]?.trim()) d.push(`${cle} : ${k} vide`);
  for (const k of ["source", "licence_url"] as const) if (!/^https?:\/\//.test(p[k] ?? "")) d.push(`${cle} : ${k} absent`);
  if (!LICENCES.test(p.licence)) d.push(`${cle} : licence ${p.licence}`);
  if (!["commons", "panoramax"].includes(p.origine)) d.push(`${cle} : origine ${p.origine}`);
  if (!(p.largeur > 0 && p.hauteur > 0)) d.push(`${cle} : dimensions`);
  return d;
}

describe("photos", () => {
  it("each photo belongs to a place of the guide", () => {
    expect(Object.keys(photos).filter((s) => !slugs.has(s))).toEqual([]);
  });

  it("each place photo has its file, author, licence and source", () => {
    expect(Object.entries(photos).flatMap(([s, p]) => defauts(s, p, "lieux", 145))).toEqual([]);
  });

  it("each mood photo has its file, author, licence and source", () => {
    expect(Object.entries(ambiance).flatMap(([s, p]) => defauts(s, p, "ambiance", 350))).toEqual([]);
  });

  it("every section, student life and the home page have a photo", () => {
    const attendus = [
      "hero-nuit", "hero-jour", "hero-gens", "hero-quais", "sortir", "manger", "culture", "patrimoine",
      "sport", "nature", "loisirs", "etudier", "shopping", "etudiante",
    ];
    expect(attendus.filter((k) => !ambiance[k])).toEqual([]);
  });
});
