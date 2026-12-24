import { addDays } from "../dates";
import { lireWordPress } from "../lecteurs/wordpress";
import { propre, simple } from "../texte";
import type { Source } from "../types";

/** The agenda is full of weekly sessions: three months are enough. */
const JOURS = 90;

export const crous: Source = {
  id: "crous",
  nom: "Crous de Lyon",
  page: "https://www.crous-lyon.fr/evenements/",
  condition: "Reproduction non lucrative autorisée, images exclues, avec la source et la date de relevé (mentions légales).",
  hote: "www.crous-lyon.fr",
  categories: ["etudiant"],
  async lire({ client, aujourdhui }) {
    const lus = await lireWordPress(client, "https://www.crous-lyon.fr", { du: aujourdhui, au: addDays(aujourdhui, JOURS) });
    return lus.map(({ description, ...lu }) => ({
      ...lu,
      // Every session has its own page, gone the day after; the series keeps its address.
      url: lu.url?.replace(/\/\d{4}-\d{2}-\d{2}\/$/, "/"),
      titre: propre(lu.titre).replace(/^(Animation|Atelier) Cookeat à Lyon – /, "$1 Cookeat – "),
      // The price field is left empty, the text says "cours gratuits".
      prix: lu.prix || (/\bgratuit(e?s?|ement)\b/.test(simple(propre(description))) ? "Gratuit" : undefined),
    }));
  },
};
