import { addDays } from "@/lib/calendar/paris";
import type { Coordonnees } from "@/types";
import type { Ouverture } from "@/types/guide";

/** Outings shared by a link, without an account. */
export const LIMITS = {
  titre: 80,
  mot: 280,
  prenom: 24,
  lieu: 80,
  adresse: 120,
  dates: 7,
  lieux: 5,
  participants: 60,
  message: 280,
  messages: 300,
  /** Things to bring, and the length of a name */
  apports: 60,
  article: 60,
  depenses: 30,
  /** One less than the database allows: the last entry says who shares (depense-json.ts) */
  articles: 59,
  /** 5,000 euros */
  centimes: 500_000,
  /** How far ahead a date can be, in days */
  horizon: 366,
  /** Days a page stays after its last date */
  garde: 30,
  /** Bytes of a request */
  corps: 8_192,
} as const;

export const REPONSES = ["oui", "peut-etre", "non"] as const;
export type Reponse = (typeof REPONSES)[number];

export interface SortieLieu {
  readonly id: string;
  readonly nom: string;
  readonly adresse: string | null;
  readonly coordonnees: Coordonnees | null;
  /** Page of the venue in the guide, when it has one */
  readonly slug: string | null;
  /** Read from the guide each time, never saved with the outing: hours change */
  readonly ouvertures?: readonly Ouverture[];
}

export interface Votes {
  readonly dates: readonly string[];
  readonly lieux: readonly string[];
}

export interface ParticipantPublic {
  readonly id: string;
  readonly prenom: string;
  readonly reponse: Reponse;
  readonly votes: Votes;
  /** Said yes, but had not picked the day since settled: neither counted nor asked to pay */
  readonly aReconfirmer: boolean;
}

/** Outings where people bring things and share the cost. */
export const FORMULES = ["maison", "cuisine", "pique-nique"] as const;
export type Formule = (typeof FORMULES)[number];

export interface ApportPublic {
  readonly id: string;
  readonly nom: string;
  /** Who added it; null once they left */
  readonly auteurId: string | null;
  /** Who brings it; null while nobody does */
  readonly parId: string | null;
}

export interface Article {
  readonly nom: string;
  readonly centimes: number;
}

export interface DepensePublique {
  readonly id: string;
  readonly payeurId: string;
  readonly libelle: string;
  readonly centimes: number;
  /** The lines of the receipt, when it was scanned */
  readonly articles: readonly Article[];
  /** Who shares it, by id; null for an expense saved before the names were kept */
  readonly pour: readonly string[] | null;
  /** Those who were coming and were left out on purpose */
  readonly hors: readonly string[];
  /** Money given back by `payeurId` to the only person of `pour`, not a purchase */
  readonly remboursement: boolean;
}

export interface MessagePublic {
  readonly id: string;
  readonly auteurId: string;
  readonly texte: string;
  /** ISO instant */
  readonly le: string;
}

/** What anyone with the link can read. */
export interface SortiePublique {
  readonly code: string;
  readonly titre: string;
  readonly mot: string;
  readonly organisateur: string;
  readonly organisateurId: string;
  /** The agenda event it started from */
  readonly evenement: { readonly id: string; readonly titre: string } | null;
  readonly heure: string | null;
  /** The proposed days, in order; a day is its own id */
  readonly dates: readonly string[];
  readonly lieux: readonly SortieLieu[];
  readonly dateRetenue: string | null;
  readonly lieuRetenu: string | null;
  readonly close: boolean;
  /** The day has passed: answers no longer change, the accounts still do */
  readonly passee: boolean;
  readonly revision: number;
  readonly expireLe: string;
  readonly modifieLe: string;
  readonly participants: readonly ParticipantPublic[];
  readonly formule: Formule | null;
  /** The three lists, oldest first */
  readonly messages: readonly MessagePublic[];
  readonly apports: readonly ApportPublic[];
  readonly depenses: readonly DepensePublique[];
}

/** The settled day and place: the one picked, or the only one proposed. */
export function decided(sortie: Pick<SortiePublique, "dates" | "lieux" | "dateRetenue" | "lieuRetenu">): {
  date: string | null;
  lieu: SortieLieu | null;
} {
  const { dates, lieux, dateRetenue, lieuRetenu } = sortie;
  return {
    date: dateRetenue ?? (dates.length === 1 ? dates[0] : null),
    lieu: lieux.find((l) => l.id === lieuRetenu) ?? (lieux.length === 1 ? lieux[0] : null),
  };
}

/** Last day the page can be read. */
export function expiryOf(dates: readonly string[], dateRetenue: string | null): string {
  return addDays(dateRetenue ?? [...dates].sort().at(-1)!, LIMITS.garde);
}
