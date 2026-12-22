import type { Evenement } from "@/types";

/** By date, then start time; events without a known time close their day */
export function compareEvents(
  a: Pick<Evenement, "date" | "heure_debut">,
  b: Pick<Evenement, "date" | "heure_debut">
): number {
  return (
    a.date.localeCompare(b.date) ||
    (a.heure_debut || "99:99").localeCompare(b.heure_debut || "99:99")
  );
}

/** "Tonight" only holds for an event known to start in the evening */
export function isEvening(event: Pick<Evenement, "heure_debut">): boolean {
  return event.heure_debut >= "17:00";
}
