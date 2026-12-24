/** Themes of the page "Trouver son groupe", in the order they are offered. */
export const THEMES = ["international", "langues", "sport", "culture", "jeux", "benevolat", "tech", "lgbt"] as const;
export type Theme = (typeof THEMES)[number];

export interface TexteBilingue {
  readonly fr: string;
  readonly en: string;
}

/**
 * A meeting announced by an association. It has either `dates`, or `jours`
 * with a `frequence`; without a frequency no date may be worked out.
 */
export interface RendezVous {
  readonly quoi: TexteBilingue;
  readonly frequence?: "semaine" | "mois";
  /** 1 = Monday to 7 = Sunday */
  readonly jours?: readonly number[];
  /** With "mois": which ones of the month, 1 for the first */
  readonly semaines?: readonly number[];
  /** YYYY-MM-DD, for announced dates that do not repeat */
  readonly dates?: readonly string[];
  readonly heure_debut?: string;
  readonly heure_fin?: string;
  readonly lieu?: string;
  readonly adresse?: string;
  readonly prix?: TexteBilingue;
  readonly gratuit?: boolean;
  readonly note?: TexteBilingue;
}

/** data/associations.json: each entry checked by hand on the page given in `source`. */
export interface Association {
  readonly id: string;
  readonly nom: string;
  readonly theme: Theme;
  readonly description: TexteBilingue;
  /** Null when the source does not say */
  readonly ouvert_a_tous: boolean | null;
  /** When it is not open to all: who it is for */
  readonly reserve?: TexteBilingue;
  /** What the source says that lets someone come without speaking French */
  readonly sans_francais?: TexteBilingue;
  readonly gratuit?: boolean;
  /** Yearly membership */
  readonly adhesion_eur?: number;
  /** Its events are collected in the agenda under that source */
  readonly source_agenda?: string;
  readonly site: string | null;
  readonly instagram: string | null;
  readonly source: string;
  readonly verifie_le: string;
  readonly rendez_vous: readonly RendezVous[];
}
