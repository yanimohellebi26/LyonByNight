import { readFileSync } from "fs";
import { getDataFilePath } from "@/lib/utils/data-path";
import type { Association } from "@/types/associations";
import type { EtatAgenda } from "@/types/agenda";

function lire<T>(nom: string): T {
  return JSON.parse(readFileSync(getDataFilePath(nom), "utf-8")) as T;
}

let etat: EtatAgenda | null = null;
/** What the collector read last, source by source. */
export function getEtatAgenda(): EtatAgenda {
  etat ??= lire<EtatAgenda>("etat-agenda.json");
  return etat;
}

let associations: readonly Association[] | null = null;
export function getAssociations(): readonly Association[] {
  associations ??= lire<Association[]>("associations.json");
  return associations;
}
