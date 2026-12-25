import { addDays } from "@/lib/calendar/paris";
import type { CalendarEntry } from "@/lib/calendar/ics";
import type { Evenement } from "@/types";
import { correspond, pourEnfants, seancesDe, type FiltresAgenda, type Maintenant } from "./filtres";

/** Two months ahead: beyond that, dates still move. */
const JOURS = 60;
/** A calendar with thousands of entries is of no use, and some refuse it. */
const ENTREES_MAX = 400;

const TEXTE = {
  fr: { source: "Source", jusquau: "Jusqu'au", nom: "Agenda de Lyon", gratuit: "gratuit" },
  en: { source: "Source", jusquau: "Until", nom: "Lyon agenda", gratuit: "free" },
} as const;

/** Every session of the selection to come, one entry each. "When" plays no part: a subscription moves with the days. */
export function entrees(
  evenements: readonly Evenement[],
  filtres: FiltresAgenda,
  maintenant: Maintenant,
  { locale, genereLe }: { readonly locale: string; readonly genereLe: Date }
): CalendarEntry[] {
  const t = locale === "en" ? TEXTE.en : TEXTE.fr;
  const fin = addDays(maintenant.date, JOURS);
  return evenements
    .filter((e) => correspond(e, filtres) && (!pourEnfants(e) || filtres.categories.includes("famille")))
    .flatMap((e) => (e.du ? [{ e, s: { date: e.du, heure_debut: "", heure_fin: undefined } }] : seancesDe(e).map((s) => ({ e, s }))))
    .filter(({ s }) => s.date >= maintenant.date && s.date <= fin)
    .sort((a, b) => `${a.s.date}${a.s.heure_debut}`.localeCompare(`${b.s.date}${b.s.heure_debut}`))
    .slice(0, ENTREES_MAX)
    .map(({ e, s }) => ({
      uid: `evenement-${e.id}-${s.date}${s.heure_debut.replace(":", "")}@lyon-inky.vercel.app`,
      title: e.titre,
      date: s.date,
      hour: s.heure_debut || null,
      endHour: s.heure_fin ?? null,
      minutes: 120,
      place: [e.lieu_nom, e.adresse].filter(Boolean).join(", ") || null,
      coordinates: e.coordonnees,
      description: [
        e.prix_entree === "Gratuit" ? t.gratuit : e.prix_entree,
        e.au && `${t.jusquau} ${e.au.split("-").reverse().join("/")}`,
        ...(e.liens ?? []).map((l) => `${t.source}${locale === "en" ? "" : " "}: ${l.nom ?? l.source}${l.disparu ? "" : `, ${l.url}`}`),
      ]
        .filter(Boolean)
        .join("\n"),
      url: e.url ?? null,
      updatedAt: genereLe,
    }));
}

export const nomCalendrier = (locale: string, details: readonly string[]): string =>
  [locale === "en" ? TEXTE.en.nom : TEXTE.fr.nom, ...details].join(", ");
