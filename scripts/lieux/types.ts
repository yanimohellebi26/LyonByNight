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
  /** The place's own site gives other hours than those shown: where, and when it was read. */
  horaires_site?: { readonly url: string; readonly lu_le: string };
  site_web: string | null;
  /** The link above no longer leads to the place: the guide does not show it. */
  site_masque?: MotifLien;
  /** The national register gives the company as closed: a sign, not a proof. */
  fermeture_signalee?: { readonly date: string; readonly url: string };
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

/** Why the button to the site of a place is no longer shown. */
export type MotifLien = "ailleurs" | "jeux" | "adulte" | "a-vendre" | "suspendu" | "introuvable" | "disparu";

/** The last reading of the link to the site of a place. */
export interface LectureLien {
  readonly url: string;
  readonly lu_le: string;
  readonly motif?: MotifLien;
  readonly detail?: string;
  /** Day the same finding was first made. */
  readonly depuis?: string;
  /** The guide no longer shows the link; the record keeps it. */
  readonly masque?: true;
  /** Readings in a row that said nothing: a refusal, an outage. */
  readonly muet?: number;
  readonly doute?: string;
}

/** What the last run knew of a record: enough to tell a source that changed from a person who corrected. */
export interface Suivi {
  osm?: { ref: string; t: Tags; modifie: string | null };
  tourisme?: { id: string; p: LieuTourisme["p"] };
  piscine?: { horaires: string; date: string };
  site?: LectureSite;
  lien?: LectureLien;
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

/** What a person decided (data/suivi/decisions.json); the collector reads it and never writes it. */
export interface Decisions {
  /** Domains a link may lead to, with the reason. */
  readonly domaines: Readonly<Record<string, string>>;
  /** By slug, a link seen to be right whatever its page looks like. */
  readonly liens: Readonly<Record<string, string>>;
  /** By slug, hours the reader takes from the site by mistake: ignored as long as it reads the same. */
  readonly horaires: Readonly<Record<string, string>>;
  /** By slug, the day the place was seen open: an older closure in the register no longer counts. */
  readonly ouverts: Readonly<Record<string, string>>;
}

export type GenreRelecture = "fermeture" | "lien" | "horaires" | "carte";

export interface ARelire {
  slug: string;
  nom: string;
  genre: GenreRelecture;
  /** Among the first places the guide shows: to be read before the others. */
  montree?: true;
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
