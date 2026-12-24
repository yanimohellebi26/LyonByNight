import { addDays } from "@/lib/calendar/paris";
import type { Association, RendezVous, Theme } from "@/types/associations";
import { THEMES } from "@/types/associations";
import { jourSemaine, type Maintenant } from "./filtres";
import { estChome } from "./vacances";

/** Long enough to go over the summer holidays. */
const HORIZON_JOURS = 110;

const rangDansLeMois = (date: string) => Math.ceil(Number(date.slice(8)) / 7);

/**
 * Next day a meeting takes place, or null. Worked out only from a rhythm the
 * source states (every week, the first Tuesday of the month); "several times a
 * week" or "in January" gives no date. School and public holidays are skipped:
 * many associations stop then, and a stated rhythm seldom says so.
 */
export function prochaineDate(r: RendezVous, maintenant: Maintenant): string | null {
  const encore = (date: string) =>
    date > maintenant.date || (date === maintenant.date && (!r.heure_debut || r.heure_debut > maintenant.heure));
  if (r.dates) return [...r.dates].sort().find(encore) ?? null;
  if (!r.frequence || !r.jours?.length) return null;
  if (r.frequence === "mois" && !r.semaines?.length) return null;
  for (let i = 0; i <= HORIZON_JOURS; i++) {
    const date = addDays(maintenant.date, i);
    if (!r.jours.includes(jourSemaine(date)) || !encore(date) || estChome(date)) continue;
    if (r.frequence === "mois" && !r.semaines!.includes(rangDansLeMois(date))) continue;
    return date;
  }
  return null;
}

export interface FiltresGroupes {
  readonly theme: Theme | null;
  readonly ouvert: boolean;
  readonly gratuit: boolean;
  readonly sansFrancais: boolean;
  /** 1 = Monday to 7 = Sunday */
  readonly jour: number | null;
}

export const CLES_GROUPES = ["theme", "ouvert", "gratuit", "langue", "jour"] as const;

export function lireFiltresGroupes(get: (cle: string) => string | null | undefined): FiltresGroupes {
  const jour = Number(get("jour"));
  return {
    theme: THEMES.find((t) => t === get("theme")) ?? null,
    ouvert: get("ouvert") === "1",
    gratuit: get("gratuit") === "1",
    sansFrancais: get("langue") === "1",
    jour: Number.isInteger(jour) && jour >= 1 && jour <= 7 ? jour : null,
  };
}

/** Whether a meeting falls on that day of the week; one without a stated day never does. */
const tombeLe = (r: RendezVous, jour: number) => r.jours?.includes(jour) || r.dates?.some((d) => jourSemaine(d) === jour) || false;

/** Associations that match. Unknown is not a yes: what the source does not say is left out by the filter. */
export function filtrerGroupes(associations: readonly Association[], f: FiltresGroupes): Association[] {
  return associations.filter(
    (a) =>
      (!f.theme || a.theme === f.theme) &&
      (!f.ouvert || a.ouvert_a_tous === true) &&
      (!f.gratuit || a.gratuit || a.rendez_vous.some((r) => r.gratuit)) &&
      (!f.sansFrancais || a.sans_francais !== undefined) &&
      (!f.jour || a.rendez_vous.some((r) => tombeLe(r, f.jour!)))
  );
}

export interface ProchainRendezVous {
  readonly date: string;
  readonly rendezVous: RendezVous;
  readonly association: Association;
}

/** The next occurrence of each meeting, soonest first. */
export function prochains(associations: readonly Association[], f: FiltresGroupes, maintenant: Maintenant): ProchainRendezVous[] {
  return associations
    .flatMap((association) =>
      association.rendez_vous.flatMap((rendezVous) => {
        if (f.gratuit && !rendezVous.gratuit && !association.gratuit) return [];
        // For a chosen day, a meeting held several times a week is dated on that day.
        const vise = f.jour && rendezVous.jours ? { ...rendezVous, jours: rendezVous.jours.filter((j) => j === f.jour) } : rendezVous;
        const date = prochaineDate(vise, maintenant);
        if (!date || (f.jour && jourSemaine(date) !== f.jour)) return [];
        return [{ date, rendezVous, association }];
      })
    )
    .sort((a, b) => `${a.date} ${a.rendezVous.heure_debut ?? "99"}`.localeCompare(`${b.date} ${b.rendezVous.heure_debut ?? "99"}`));
}
