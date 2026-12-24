import { lireOpenAgenda } from "../lecteurs/openagenda";
import type { Source } from "../types";

const agenda = (id: string, numero: number, nom: string, slug: string): Source => ({
  id,
  nom,
  page: `https://openagenda.com/${slug}`,
  condition: "Licence Ouverte 2.0, source citée.",
  hote: "openagenda.com",
  lire: ({ client, aujourdhui }) => lireOpenAgenda(client, numero, aujourdhui),
});

/** Five public agendas that partly repeat each other: the merge keeps each event once. */
export const villeurbanne: readonly Source[] = [
  agenda("villeurbanne", 49283376, "Ville de Villeurbanne", "villeurbanne"),
  agenda("mediatheques_villeurbanne", 81756682, "Médiathèques de Villeurbanne", "agendas/81756682"),
  agenda("le_rize", 37575494, "Le Rize", "agendas/37575494"),
  agenda("villeurbanne_culture", 1168665, "Villeurbanne, agenda culturel", "agendas/1168665"),
  agenda("cultural_stage", 11020791, "Cultural Stage Festival", "agendas/11020791"),
];
