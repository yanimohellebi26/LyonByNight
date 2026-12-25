import en from "../../../messages/en.json";
import fr from "../../../messages/fr.json";
import { getLieu } from "@/lib/data/guide";
import { clock, placeLine } from "@/lib/guide/line";
import { hourText } from "@/lib/soiree/plan";
import type { Ref } from "@/lib/chat/guard";
import type { Language } from "@/lib/chat/prompt";
import type { Prepared } from "@/lib/rag/assistant";
import { isSure } from "@/lib/rag/retriever";
import type { Lieu } from "@/types/guide";

const TEXTS = {
  fr: {
    genres: fr.genres as Record<string, string>,
    found: "Voici ce que le guide propose pour votre demande :",
    near: "Aucune adresse du guide n'est sûre de remplir tous vos critères. Les plus proches, à vérifier :",
    evening: "Voici un programme fait avec les adresses du guide, heures à vérifier :",
    events: "Voici ce que l'agenda annonce :",
    assos: "Voici des associations du guide :",
    nothing: "Je n'ai pas trouvé d'adresse sûre dans le guide pour cette demande. Précisez un quartier, un type de lieu ou un jour.",
  },
  en: {
    genres: en.genres as Record<string, string>,
    found: "Here is what the guide has for your request:",
    near: "No place in the guide is certain to meet all your criteria. The closest ones, to be checked:",
    evening: "Here is an evening made of places from the guide, times to be checked:",
    events: "Here is what the agenda lists:",
    assos: "Here are some associations from the guide:",
    nothing: "I could not find a place in the guide that is sure to fit this request. Try a neighbourhood, a kind of place or a day.",
  },
} as const;

/** What an answer to this request may cite: what was found, and what earlier answers gave. */
export function refsOf({ places, events, assos }: Prepared, cited: readonly string[]): Ref[] {
  const earlier = cited.flatMap((id): Ref[] => {
    const lieu = getLieu(id);
    return lieu ? [{ mark: `id:${id}`, name: lieu.nom }] : [];
  });
  return [
    ...places.map(({ lieu }) => ({ mark: `id:${lieu.id}`, name: lieu.nom })),
    ...events.map((e) => ({ mark: `event:${e.id}`, name: e.titre })),
    ...assos.map(({ asso }) => ({ mark: `asso:${asso.id}`, name: asso.nom })),
    ...earlier,
  ];
}

/** An answer written from the records alone, for when that of the model had to be taken out. */
export function fallbackFor({ places, events, assos, evening }: Prepared, language: Language): string {
  const t = TEXTS[language];
  const colon = language === "fr" ? " :" : ":";
  const line = (l: Lieu, before = "") => {
    const what = [l.genres.map((g) => t.genres[g] ?? g).slice(0, 2).join(", "), placeLine(l)].filter(Boolean).join(", ");
    return `${before}[id:${l.id}] **${l.nom}**${colon} ${what}.`;
  };
  if (evening) {
    const time = (at: number) => (language === "fr" ? clock(at, "fr") : hourText(at));
    // The hour stands on its own line: the mark opens the line of a place.
    return [t.evening, ...evening.steps.map((s) => `${time(s.at)}\n${line(s.found.lieu)}`)].join("\n\n");
  }
  if (events.length > 0) {
    const when = (date: string, hour: string) => [date.split("-").reverse().join("/"), hour].filter(Boolean).join(", ");
    return [t.events, ...events.slice(0, 3).map((e) => `[event:${e.id}] **${e.titre.replaceAll("*", "")}**${colon} ${when(e.date, e.heure_debut)}, ${e.lieu_nom ?? "Lyon"}.`)].join("\n\n");
  }
  if (assos.length > 0) {
    return [t.assos, ...assos.slice(0, 3).map(({ asso }) => `[asso:${asso.id}] **${asso.nom}**${colon} ${asso.description[language]}`)].join("\n\n");
  }
  if (places.length === 0) return t.nothing;
  const sure = places.filter(isSure);
  return [sure.length > 0 ? t.found : t.near, ...(sure.length > 0 ? sure : places).slice(0, 3).map(({ lieu }) => line(lieu))].join("\n\n");
}
