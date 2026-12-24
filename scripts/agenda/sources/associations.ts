import { readFileSync } from "fs";
import { estChome } from "../../../app/src/lib/agenda/vacances";
import type { Association, RendezVous } from "../../../app/src/types/associations";
import { addDays } from "../dates";
import type { CategorieEvenement, Lu, Source } from "../types";

const FICHIER = new URL("../../../data/associations.json", import.meta.url);

const CATEGORIES: Readonly<Partial<Record<Association["theme"], CategorieEvenement>>> = {
  international: "langues",
  langues: "langues",
  sport: "sport",
  culture: "culture",
  tech: "tech",
};

/** Their site asks for an agreement before its events are listed elsewhere: they stay on the page of the associations. */
const SANS_ACCORD = /(^|\.)(mjcjeanmace\.com|ens-lyon\.fr)$/;
/** Far enough to plan, near enough for a rhythm checked by hand to still hold. */
const HORIZON_JOURS = 56;
const JOURS = ["", "lundi", "mardi", "mercredi", "jeudi", "vendredi", "samedi", "dimanche"];
const jourSemaine = (date: string) => new Date(`${date}T12:00:00Z`).getUTCDay() || 7;

/** The next dates of a meeting whose source states the rhythm; holidays are left out, as on the page of the associations. */
export function datesRegulieres(r: RendezVous, aujourdhui: string): string[] {
  if (!r.frequence || !r.jours?.length || (r.frequence === "mois" && !r.semaines?.length)) return [];
  return Array.from({ length: HORIZON_JOURS }, (_, i) => addDays(aujourdhui, i)).filter(
    (d) =>
      r.jours!.includes(jourSemaine(d)) &&
      (r.frequence === "semaine" || r.semaines!.includes(Math.ceil(Number(d.slice(8)) / 7))) &&
      !estChome(d)
  );
}

/** Dates and regular meetings announced by the associations, checked by hand. */
export function lireAssociations(associations: readonly Association[], aujourdhui: string): Lu[] {
  return associations.flatMap((a) =>
    a.rendez_vous.flatMap((r): Lu[] => {
      const regulier = !r.dates && !SANS_ACCORD.test(new URL(a.source).hostname);
      const dates = r.dates ?? (regulier ? datesRegulieres(r, aujourdhui) : []);
      if (!dates.length) return [];
      const theme = CATEGORIES[a.theme];
      // "Course et fitness" on Thursdays and on Sundays: two meetings, each with its day.
      const jumeau = regulier && a.rendez_vous.some((x) => x !== r && x.quoi.fr === r.quoi.fr);
      const quoi = jumeau ? `${r.quoi.fr} (${r.jours!.map((j) => JOURS[j]).join(", ")})` : r.quoi.fr;
      return [
        {
          titre: r.quoi.fr.includes(a.nom.split(" ")[0]) ? quoi : `${quoi}, ${a.nom}`,
          url: a.source,
          seances: dates.map((date) => ({ date, heure_debut: r.heure_debut ?? "", heure_fin: r.heure_fin })),
          lieu_nom: r.lieu,
          adresse: r.adresse,
          prix: r.prix?.fr ?? (r.gratuit ? "Gratuit" : undefined),
          categories: [...(theme ? [theme] : []), ...(a.theme === "international" ? (["etudiant"] as const) : [])],
          ...(regulier && { regulier: { frequence: r.frequence!, jours: r.jours! } }),
          ...(regulier && a.theme === "sport" && { type: "sport" as const }),
        },
      ];
    })
  );
}

export const associations: Source = {
  id: "associations",
  nom: "Associations, relevé à la main",
  page: "https://lyon-inky.vercel.app/fr/vie-etudiante",
  condition: "Dates et rendez-vous réguliers vérifiés à la main sur le site de chaque association.",
  hote: "local",
  lire: async ({ aujourdhui }) => lireAssociations(JSON.parse(readFileSync(FICHIER, "utf-8")) as Association[], aujourdhui),
};
