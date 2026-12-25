import { streetOf } from "@/lib/guide/line";
import { directionsToText } from "@/lib/guide/links";
import { normalizeText } from "@/lib/search/keywords";
import type { Evenement } from "@/types";
import type { SortieLieu } from "@/lib/sorties/types";

/** "Lyon 9e", "Lieux divers", "Place des Célestins ou Guillotière": a source that names no one door. */
const NOWHERE = /^(?:à )?lyon(?: \d\w*)?$|\bdivers\b|\sou\s|^bibliothèques /i;

const named = (nom: string | null | undefined) => (nom && !NOWHERE.test(nom.trim()) ? nom.trim() : null);

/** The address the source gives, when it is one. */
export const addressOfEvent = (event: Pick<Evenement, "adresse">): string | null => named(event.adresse);

/** The way to an event: its place in the guide, else the name and address of its source; null when neither says where. */
export function directionsToEvent(event: Pick<Evenement, "lieu_nom" | "adresse">, place: SortieLieu | null): string | null {
  if (place?.coordonnees) {
    const { lat, lng } = place.coordonnees;
    return directionsToText(streetOf(place.adresse) ? `${place.nom}, ${place.adresse}` : `${lat},${lng}`);
  }
  const [name, address] = [named(place?.nom ?? event.lieu_nom), addressOfEvent(event)];
  if (!name && !streetOf(address)) return null;
  return directionsToText([name, address ?? "Lyon"].filter(Boolean).join(", "));
}

/** What else happens that day: one event for each place, those of the same kind first. */
export function alsoThatDay(event: Evenement, thatDay: readonly Evenement[], limit = 5): Evenement[] {
  const kinds = new Set(event.categories);
  const near = (e: Evenement) => Number(e.type === event.type || !!e.categories?.some((c) => kinds.has(c)));
  const seen = new Set<string>();
  return thatDay
    .filter((e) => e.id !== event.id)
    .sort((a, b) => near(b) - near(a))
    .filter((e) => {
      const nom = named(e.lieu_nom);
      const key = e.lieu_id || (nom ? normalizeText(nom) : e.id);
      return !seen.has(key) && seen.add(key);
    })
    .slice(0, limit);
}
