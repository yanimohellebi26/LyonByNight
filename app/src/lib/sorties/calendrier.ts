import type { CalendarEntry } from "@/lib/calendar/ics";
import type { Evenement } from "@/types";
import { decided, type SortieLieu, type SortiePublique } from "./types";

/** Part of every UID: it must not change if the site moves to another address. */
const UID_DOMAIN = "lyon-inky.vercel.app";

/** Several sources only give the city: that is not a place to meet. */
export const isCityName = (nom: string): boolean => /^lyon$/i.test(nom.trim());

const placeText = (lieu: Pick<SortieLieu, "nom" | "adresse"> | null) =>
  lieu && [lieu.nom, lieu.adresse].filter(Boolean).join(", ");

const TEXT = {
  fr: { answers: "Réponses et changements", pick: "À confirmer", options: "Lieux proposés" },
  en: { answers: "Answers and changes", pick: "To be confirmed", options: "Suggested places" },
} as const;

/**
 * The outing as calendar entries: one once the day is settled, else one per
 * proposed day, marked as tentative. Names of the people never go in.
 */
export function sortieEntries(sortie: SortiePublique, url: string, locale: string): CalendarEntry[] {
  const text = locale === "en" ? TEXT.en : TEXT.fr;
  const { date, lieu } = decided(sortie);
  const base = {
    hour: sortie.heure,
    minutes: 180,
    remindHours: 3,
    place: placeText(lieu),
    coordinates: lieu?.coordonnees,
    description: [
      sortie.mot,
      !lieu && sortie.lieux.length > 0 && `${text.options}${locale === "en" ? "" : " "}: ${sortie.lieux.map((l) => l.nom).join(", ")}`,
      `${text.answers}${locale === "en" ? "" : " "}: ${url}`,
    ]
      .filter(Boolean)
      .join("\n"),
    url,
    sequence: sortie.revision,
    updatedAt: new Date(sortie.modifieLe),
  };
  if (date) return [{ ...base, uid: `sortie-${sortie.code}@${UID_DOMAIN}`, title: sortie.titre, date }];
  return sortie.dates.map((day) => ({
    ...base,
    uid: `sortie-${sortie.code}-${day}@${UID_DOMAIN}`,
    title: `${text.pick}${locale === "en" ? "" : " "}: ${sortie.titre}`,
    date: day,
    tentative: true,
  }));
}

/** An event of the agenda. Its source is the reference: the entry says where it comes from. */
export function eventEntry(event: Evenement, lieu: SortieLieu | null, url: string): CalendarEntry {
  return {
    uid: `evenement-${event.id}@${UID_DOMAIN}`,
    title: event.titre,
    date: event.date,
    hour: event.heure_debut || null,
    endHour: event.heure_fin || null,
    minutes: 120,
    place: placeText(lieu),
    coordinates: lieu?.coordonnees,
    description: [event.description.trim(), event.url].filter(Boolean).join("\n"),
    url,
    updatedAt: new Date(),
  };
}
