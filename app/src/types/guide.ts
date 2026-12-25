import type { Coordonnees } from "./index";

/** The nine parts of the guide, in the order they are offered. */
export const UNIVERS = [
  "sortir",
  "manger",
  "culture",
  "patrimoine",
  "sport",
  "nature",
  "loisirs",
  "etudier",
  "shopping",
] as const;
export type Univers = (typeof UNIVERS)[number];

/** Start and end in minutes from Monday 00:00; the end of a Sunday night goes past 10080. */
export type Ouverture = readonly [start: number, end: number];

/** Where a piece of information comes from, or a guide that names the place. */
export interface Source {
  readonly nom: string;
  readonly url: string;
  readonly date: string | null;
}

/** An offer on drinks at set hours. */
export interface HappyHour {
  /** 1 = Monday to 7 = Sunday; absent when the source does not say which days. */
  readonly jours?: readonly number[];
  readonly de: string;
  readonly a: string;
  /** Cheapest pint during these hours */
  readonly pinte?: number;
}

/** data/tarifs-verifies.json: what a bar charges, read on the page cited, on the day given. */
export interface Tarif {
  readonly releve_le: string;
  readonly sources: readonly Source[];
  /** Cheapest pint (50 cl, draught) outside the happy hour */
  readonly pinte?: number;
  readonly happy_hours?: readonly HappyHour[];
}

/** Who gives the opening hours, and when they were read there. */
export interface HorairesSource extends Source {
  /** Day the hours were last found there, or last seen to change. `date` is the one the source itself gives. */
  readonly lu_le: string;
  /** Checked by hand, and valid until that day. */
  readonly jusquau?: string;
}

export interface Bilingue {
  readonly fr: string | null;
  readonly en: string | null;
}

/** What a first-time visitor needs to know; only the city's must-sees have it. */
export interface Visite {
  /** 1 for what nobody should miss, down to 3. */
  readonly priorite: number;
  readonly duree_min: number | null;
  /** "matin", "midi", "apres-midi", "soir", "nuit" */
  readonly moments: readonly string[] | null;
  readonly interieur: boolean | null;
  readonly reservation: "inutile" | "conseillée" | "obligatoire" | null;
  readonly fermetures: string | null;
  readonly tarif_plein_eur: number | null;
  readonly tarif_etudiant_eur: number | null;
  readonly note_tarif: string | null;
  readonly transport: string | null;
  readonly saison: string | null;
  readonly sources: readonly string[] | null;
  readonly pourquoi: Bilingue;
  readonly conseil: Bilingue;
}

/**
 * A place of the guide, for the evening (data/lieux.json) or the day
 * (data/adresses.json). Null means "not known", never "no".
 */
export interface Lieu {
  readonly id: string;
  readonly nom: string;
  readonly slug: string;
  /** A free photograph of the place, when there is one (data/photos.json). */
  readonly photo?: PlacePhoto;
  readonly univers: Univers;
  /** Keys of `genres` in messages/*.json, the main one first. */
  readonly genres: readonly string[];

  readonly adresse: string | null;
  /** "1er" to "9e", or null outside Lyon. */
  readonly arrondissement: string | null;
  /** "Lyon", "Villeurbanne", or null when no source says. */
  readonly commune: string | null;
  readonly quartier: string | null;
  readonly coordonnees: Coordonnees;

  /** An ordinary week, public holidays left out. */
  readonly ouvertures: readonly Ouverture[] | null;
  readonly horaires_osm: string | null;
  readonly horaires_texte: string | null;
  readonly horaires_source: HorairesSource | null;
  /** Two sources disagree and no date tells which is right, or the only one cannot be right (`ouvertures` is then null). */
  readonly horaires_a_verifier: boolean;
  /** The place's own site gives other hours: the page read, and the day. */
  readonly horaires_site?: { readonly url: string; readonly lu_le: string };
  /** The national register gives the company as closed: a sign, not a proof. */
  readonly fermeture_signalee?: { readonly date: string; readonly url: string };

  readonly site_web: string | null;
  readonly instagram: string | null;
  readonly telephone: string | null;
  readonly google_maps: string;

  readonly terrasse: boolean | null;
  readonly wifi: boolean | null;
  readonly manger: boolean | null;
  readonly acces_fauteuil: boolean | null;
  readonly gratuit: boolean | null;
  readonly tarif_min: number | null;
  readonly tarif_max: number | null;
  readonly prix: { readonly pinte: number | null; readonly cocktail: number | null };
  readonly happy_hours_osm: string | null;
  readonly tarif?: Tarif;
  readonly cuisine: readonly string[];
  readonly musique: readonly string[];
  /** Short words from the guides that name it, in French. */
  readonly ambiance: readonly string[];
  readonly description: string | null;
  readonly wikidata: string | null;

  /** Fields taken from an older list and not checked since: shown as indicative. */
  readonly non_verifie: readonly string[];
  /** Media that recommend the place. */
  readonly guides: readonly Source[];
  readonly sources: readonly Source[];
  readonly visite: Visite | null;
  /** Day of the most recent source that speaks of the place, null when none is dated. */
  readonly date_maj: string | null;
}

/** What a line of a list shows. */
export interface PlacePhoto {
  readonly fichier: string;
  readonly alt: { readonly fr: string; readonly en: string };
}

export interface PhotoCredit {
  readonly fichier: string;
  readonly largeur: number;
  readonly hauteur: number;
  readonly titre: string;
  readonly auteur: string;
  readonly licence: string;
  readonly licence_url: string | null;
  readonly source: string;
  readonly alt_fr: string;
  readonly alt_en: string;
  readonly origine: string;
}

export interface LieuListe extends Pick<
  Lieu,
  | "id"
  | "nom"
  | "slug"
  | "photo"
  | "univers"
  | "genres"
  | "adresse"
  | "arrondissement"
  | "commune"
  | "coordonnees"
  | "ouvertures"
  | "prix"
  | "tarif"
  | "gratuit"
  | "tarif_min"
  | "cuisine"
  | "non_verifie"
> {
  /** Number of guides that name it. */
  readonly guides: number;
  readonly horaires_a_verifier?: true;
  /** Why go on a first visit, and for how long: only when the list is about that. */
  readonly visite?: Pick<Visite, "pourquoi" | "duree_min">;
  /** Km from the point asked for, when there is one. */
  readonly distance?: number;
}

/** What a dot on a map needs. */
export interface LieuPoint extends Pick<Lieu, "id" | "nom" | "slug" | "univers" | "coordonnees"> {
  readonly genre: string;
  /** District of Lyon or "villeurbanne", as the filters name them. */
  readonly zone: string | null;
}
