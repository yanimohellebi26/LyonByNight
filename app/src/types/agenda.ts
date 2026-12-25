/** data/etat-agenda.json: the report of the collector, shown under the agenda. */
export interface EtatSource {
  id: string;
  nom: string;
  page: string;
  condition: string;
  statut: "ok" | "panne";
  /** Events in the agenda that come from it, merged ones included. */
  nombre: number;
  /** Last day it was read without error. */
  lu_le: string | null;
  erreur: string | null;
  /** Its page no longer exists: the events read before are kept a month, then dropped. */
  disparue?: boolean;
  /** Runs in a row that could not read it; two open an issue. */
  pannes_de_suite?: number;
}

export interface EtatAgenda {
  /** ISO date and time of the run */
  genere_le: string;
  total: number;
  sources: EtatSource[];
}
