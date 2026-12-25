import type { Lieu } from "@/types/guide";
import { rangesOfDay } from "./hours";
import { clock, placeLine, weekday } from "./line";

/** Where the browser keeps it; public/offline.html reads the same name. */
export const OFFLINE_KEY = "lyon-night-hors-ligne";
/** Enough for a stay, light enough for the storage of a phone. */
export const OFFLINE_MAX = 60;

/** What a favourite still says without a network. */
export interface OfflinePlace {
  readonly id: string;
  readonly nom: string;
  readonly adresse: string;
  readonly telephone: string | null;
  /** The ordinary week, days with the same hours together; null when no source gives them. */
  readonly horaires: readonly { readonly jours: string; readonly heures: string }[] | null;
}

export interface OfflineCopy {
  readonly locale: string;
  /** Day the copy was made, in Lyon. */
  readonly le: string;
  /** What was asked for, to know when the list has changed. */
  readonly ids: string;
  readonly lieux: readonly OfflinePlace[];
}

/** Hours in full, for a page that has neither the site's code nor its texts. */
export function offlinePlace(lieu: Lieu, locale: string): OfflinePlace {
  const closed = locale === "en" ? "closed" : "fermé";
  const allDay = locale === "en" ? "24 hours" : "24 h sur 24";
  const between = locale === "en" ? "–" : " à ";
  const week = (hours: NonNullable<Lieu["ouvertures"]>) => {
    const days = Array.from({ length: 7 }, (_, day) =>
      rangesOfDay(hours, day)
        .map(([a, b]) => (b - a >= 1440 ? allDay : `${clock(a, locale)}${between}${clock(b, locale)}`))
        .join(", ") || closed,
    );
    const groups: { from: number; to: number; heures: string }[] = [];
    days.forEach((heures, day) => {
      const last = groups.at(-1);
      if (last?.heures === heures) last.to = day;
      else groups.push({ from: day, to: day, heures });
    });
    return groups.map(({ from, to, heures }) => ({
      jours: from === to ? weekday(from, locale) : `${weekday(from, locale)}${to === from + 1 ? ", " : " – "}${weekday(to, locale)}`,
      heures,
    }));
  };
  return {
    id: lieu.id,
    nom: lieu.nom,
    adresse: placeLine(lieu),
    telephone: lieu.telephone,
    horaires: lieu.ouvertures && week(lieu.ouvertures),
  };
}
