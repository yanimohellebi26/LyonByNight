import { readFileSync } from "fs";
import type { Association } from "../../../app/src/types/associations";
import type { CategorieEvenement, Lu, Source } from "../types";

const FICHIER = new URL("../../../data/associations.json", import.meta.url);

const CATEGORIES: Readonly<Partial<Record<Association["theme"], CategorieEvenement>>> = {
  international: "langues",
  langues: "langues",
  sport: "sport",
  culture: "culture",
  tech: "tech",
};

/** Dates announced once by an association, checked by hand. The weekly meetings stay on their own page. */
export function lireAssociations(associations: readonly Association[]): Lu[] {
  return associations.flatMap((a) =>
    a.rendez_vous.flatMap((r): Lu[] => {
      if (!r.dates) return [];
      const theme = CATEGORIES[a.theme];
      return [
        {
          titre: r.quoi.fr.includes(a.nom.split(" ")[0]) ? r.quoi.fr : `${r.quoi.fr}, ${a.nom}`,
          url: a.source,
          seances: r.dates.map((date) => ({ date, heure_debut: r.heure_debut ?? "", heure_fin: r.heure_fin })),
          lieu_nom: r.lieu,
          adresse: r.adresse,
          prix: r.prix?.fr ?? (r.gratuit ? "Gratuit" : undefined),
          categories: [...(theme ? [theme] : []), ...(a.theme === "international" ? (["etudiant"] as const) : [])],
        },
      ];
    })
  );
}

export const associations: Source = {
  id: "associations",
  nom: "Associations, relevé à la main",
  page: "https://lyon-inky.vercel.app/fr/vie-etudiante",
  condition: "Dates vérifiées à la main sur le site de chaque association.",
  hote: "local",
  lire: async () => lireAssociations(JSON.parse(readFileSync(FICHIER, "utf-8")) as Association[]),
};
