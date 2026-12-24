import type { EtatSource } from "../../app/src/types/agenda";
import type { HorairesSource, Source, Visite } from "../../app/src/types/guide";

export interface Position {
  readonly lat: number;
  readonly lng: number;
}

/** A record as written in data/lieux.json (evening, no `univers`) or data/adresses.json (day). */
export interface Fiche {
  id: string;
  nom: string;
  slug: string;
  type?: "bar" | "club";
  genres?: string[];
  univers?: string;
  genre?: string;
  adresse: string | null;
  arrondissement: string | null;
  commune: string | null;
  coordonnees: Position;
  horaires_osm: string | null;
  horaires_texte: string | null;
  ouvertures: number[][] | null;
  horaires_source?: HorairesSource | null;
  horaires_a_verifier?: boolean;
  site_web: string | null;
  instagram: string | null;
  telephone: string | null;
  acces_fauteuil: boolean | null;
  terrasse?: boolean | null;
  wifi?: boolean | null;
  cuisine: string[];
  happy_hours_osm?: string | null;
  visite?: Visite;
  sources: Source[];
  vegetarien?: boolean | null;
  /** Day of the most recent source, null when none has a date. */
  date_maj: string | null;
  [champ: string]: unknown;
}

export type Tags = Readonly<Record<string, string>>;

export interface ElementOsm {
  readonly ref: string;
  readonly nom: string;
  readonly t: Tags;
  readonly position: Position;
  /** Day of the last edit of the element, whatever was edited. */
  readonly modifie: string | null;
}

export interface LieuTourisme {
  readonly id: string;
  readonly nom: string;
  readonly position: Position;
  readonly p: {
    readonly nom: string;
    readonly datemaj: string;
    readonly theme: readonly string[];
    readonly type?: string;
    readonly insee?: string;
    readonly ouvertureenclair?: string | null;
    readonly descrcourtfr?: string | null;
    readonly contact?: readonly Record<string, string>[];
    readonly tarifmin?: number | null;
    readonly tarifmax?: number | null;
    readonly address?: { streetAddress?: string; postalCode?: string; addressLocality?: string };
    readonly idsitra?: number | string;
  };
}

/** A pool or a park of the Métropole, with its hours. */
export interface Piscine {
  readonly genre: "piscine" | "parc";
  readonly nom: string;
  readonly position: Position;
  readonly horaires: string;
  readonly date: string;
}

/** Hours as one source gives them, already in the OpenStreetMap syntax. */
export interface Horaires {
  readonly osm: string;
  readonly source: HorairesSource;
  /** Day these hours were known to be right, when the source says it. */
  readonly du: string | null;
  /** For a source without a date: the last day the entry was edited at all. */
  readonly modifie?: string | null;
}

/** What an official site answered, kept so that it is asked once a month and not each week. */
export interface LectureSite {
  readonly lu_le: string;
  readonly statut: "horaires" | "rien" | "refus" | "panne";
  readonly horaires?: string;
  readonly url?: string;
  readonly detail?: string;
}

/** What the last run knew of a record: enough to tell a source that changed from a person who corrected. */
export interface Suivi {
  osm?: { ref: string; t: Tags; modifie: string | null };
  tourisme?: { id: string; p: LieuTourisme["p"] };
  piscine?: { horaires: string; date: string };
  site?: LectureSite;
  sirene?: { lu_le: string; etat: "ouvert" | "ferme" | "introuvable"; siret?: string; fermeture?: string | null };
  /** Values written by the last run. A record that differs was corrected by hand, and is left alone. */
  ecrit: Record<string, unknown>;
}

export interface SuiviLieux {
  /** Candidates of the sources already examined, kept or not: only the others can be new places. */
  vus: string[];
  fiches: Record<string, Suivi>;
}

export interface Ferme {
  id: string;
  slug: string;
  nom: string;
  raison: string;
  source: string;
  url: string;
  refs: string[];
  date: string;
}

export interface ARelire {
  slug: string;
  nom: string;
  motif: string;
  url: string | null;
  depuis: string;
}

export interface EtatLieux {
  genere_le: string;
  total: number;
  avec_horaires: number;
  sources: EtatSource[];
}
