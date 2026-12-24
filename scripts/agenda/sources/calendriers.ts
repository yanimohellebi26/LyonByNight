import { addDays } from "../dates";
import { lireIcs, type EvenementIcs } from "../lecteurs/ics";
import { simple } from "../texte";
import type { Contexte, Lu, Source } from "../types";

/** Sites that publish a calendar file to subscribe to. */

const lire = async ({ client, aujourdhui }: Contexte, url: string): Promise<EvenementIcs[]> =>
  lireIcs(await client.texte(url), { du: aujourdhui, au: addDays(aujourdhui, 365) });

const seance = (e: EvenementIcs) => [{ date: e.date, heure_debut: e.debut, heure_fin: e.fin }];

/** "Maison pour tous / Salle des Rancy, 249 rue Vendôme, LYON, 69003, …": the name, then the address. */
function lieu(texte: string): Pick<Lu, "lieu_nom" | "adresse" | "code_postal" | "ville"> {
  if (!texte || /^https?:/.test(texte)) return {};
  const [nom, ...suite] = texte.split(",").map((part) => part.trim());
  return {
    lieu_nom: nom,
    adresse: suite.find((part) => /\d/.test(part) && !/^\d{5}/.test(part)),
    code_postal: texte.match(/\b\d{5}\b/)?.[0],
    ville: /villeurbanne/i.test(texte) ? "Villeurbanne" : "Lyon",
  };
}

/** Meetings of the board, for members only. */
const INTERNE = /\b(reunion du ca|conseil d'administration|assemblee generale)\b/;

export const aldil: Source = {
  id: "aldil",
  nom: "Aldil, logiciels libres",
  page: "https://aldil.org/events/",
  condition: "Calendrier public proposé à l'abonnement, sans restriction trouvée.",
  hote: "aldil.org",
  categories: ["tech"],
  lire: async (contexte) =>
    (await lire(contexte, "https://aldil.org/events.ics"))
      .filter((e) => !INTERNE.test(simple(e.titre)))
      .map((e) => ({ titre: e.titre, url: e.url, seances: seance(e), ...lieu(e.lieu), coordonnees: e.coordonnees, mots: e.categories })),
};

export const lyonTechHub: Source = {
  id: "lyon_tech_hub",
  nom: "Lyon Tech Hub",
  page: "https://www.lyontechhub.org/",
  condition: "Calendrier commun public, proposé à l'abonnement.",
  hote: "www.lyontechhub.org",
  categories: ["tech"],
  lire: async (contexte) =>
    (await lire(contexte, "https://www.lyontechhub.org/Lyon-Tech-Hub-Calendar/calendar.ics"))
      // "[Community] [PARIS] Title": the second bracket is another town, or a video call.
      .filter((e) => !/^\[[^\]]+\]\s*\[(visio|online|en ligne|paris|lille|grenoble|nantes|bordeaux|toulouse)\]/i.test(e.titre))
      .filter((e) => !INTERNE.test(simple(e.titre)))
      .map((e) => {
        const [, communaute, titre] = e.titre.match(/^\[([^\]]+)\]\s*(.+)$/s) ?? [null, "", e.titre];
        return { titre, url: e.url, seances: seance(e), ...lieu(e.lieu), coordonnees: e.coordonnees, mots: [communaute ?? ""] };
      }),
};

const SALLES: Readonly<Record<string, Pick<Lu, "lieu_nom" | "adresse" | "code_postal" | "ville">>> = {
  astroballe: { lieu_nom: "Astroballe", adresse: "40 avenue Marcel Cerdan", code_postal: "69100", ville: "Villeurbanne" },
  "ldlc arena": { lieu_nom: "LDLC Arena", adresse: "5 avenue Simone Veil", code_postal: "69150", ville: "Décines-Charpieu" },
};

export const asvel: Source = {
  id: "ldlc_asvel",
  nom: "LDLC ASVEL",
  page: "https://ldlcasvel.com/calendrier/",
  condition: "Calendrier public proposé à l'abonnement : affiche, date et salle seulement, source citée.",
  hote: "ldlcasvel.com",
  categories: ["sport"],
  lire: async (contexte) =>
    (await lire(contexte, "https://ldlcasvel.com/calendrier/?feed=sp-ical")).flatMap((e) => {
      const salle = SALLES[simple(e.lieu).trim()];
      // Home games only: the others name no hall, or someone else's.
      return salle ? [{ titre: e.titre, seances: seance(e), ...salle, type: "sport" as const }] : [];
    }),
};

export const aaaLyon: Source = {
  id: "aaa_lyon",
  nom: "AAA Lyon, course à pied",
  page: "https://www.aaalyon.fr/evenements",
  condition: "Calendrier public proposé à l'abonnement, sans restriction trouvée.",
  hote: "www.aaalyon.fr",
  categories: ["sport"],
  lire: async (contexte) =>
    (await lire(contexte, "https://www.aaalyon.fr/evenements.ics"))
      // The races of the club's "Challenge" are run elsewhere, up to Bourg-en-Bresse.
      .filter((e) => !/^challenge/i.test(e.titre))
      .map((e) => ({
        // "…-Constitution d'equipes AAAL" is the club's own note.
        titre: e.titre.replace(/\s*-\s*Constitution d.*$/i, ""),
        url: e.url,
        // The hours are those the club blocks for the day, not the start of the race.
        seances: [{ date: e.date, heure_debut: "" }],
        lieu_nom: e.description.match(/Lieu\s*:\s*([^<\n]+)/)?.[1]?.trim(),
        type: "sport",
      })),
};
