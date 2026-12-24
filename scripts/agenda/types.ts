import type { CategorieEvenement, Coordonnees, Evenement, EventType, LienEvenement, SeanceEvenement } from "../../app/src/types/index";
import type { Client } from "./client";

export type { CategorieEvenement, Coordonnees, Evenement, EventType, LienEvenement, SeanceEvenement };

/** What a reader finds in a source, in the source's own words. Unknown means absent. */
export interface Lu {
  titre: string;
  url?: string;
  /** Dated sessions, or else a period without known hours. */
  seances?: SeanceEvenement[];
  du?: string;
  au?: string;
  lieu_nom?: string;
  adresse?: string;
  code_postal?: string;
  ville?: string;
  coordonnees?: Coordonnees;
  /** Free text about the price, read for figures and never stored as is. */
  prix?: string;
  /** Labels given by the source: they weigh in the categories. */
  mots?: string[];
  age_max?: number | null;
  type?: EventType;
  regulier?: Evenement["regulier"];
  categories?: CategorieEvenement[];
  /** Day the event's own page was read, for sources that have one page per event. */
  lu_le?: string;
}

export interface Contexte {
  readonly client: Client;
  /** YYYY-MM-DD in Lyon */
  readonly aujourdhui: string;
  /** What is already stored for a page of this source, to avoid reading it again. */
  readonly connu: (url: string) => Evenement | undefined;
  /** Pages of single events that may still be read during this run. */
  readonly fiches: { restantes: number };
}

export interface Source {
  readonly id: string;
  readonly nom: string;
  /** Page for people, shown next to the events. */
  readonly page: string;
  /** Why the site may use it: licence, or what the legal notice says. */
  readonly condition: string;
  /** Who runs the site read: sources of one host fail together. */
  readonly hote: string;
  readonly categories?: readonly CategorieEvenement[];
  readonly lire: (contexte: Contexte) => Promise<Lu[]>;
}

export type { EtatAgenda, EtatSource } from "../../app/src/types/agenda";
