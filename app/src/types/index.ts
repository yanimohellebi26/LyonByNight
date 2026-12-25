// ============================================================
// Lyon Night Guide: shared types. Those of a place are in ./guide.
// ============================================================

import type { PlacePhoto } from "./guide";

export type * from "./guide";

/** Type d'événement */
export type EventType =
  | "concert"
  | "dj_set"
  | "soiree_theme"
  | "quiz"
  | "cultural"
  | "student"
  | "erasmus"
  | "scientific"
  | "theater"
  | "festival"
  | "expo"
  | "workshop"
  | "sport"
  | "autre";

/** What an event is about, for the filters of the agenda; it can be several things at once. */
export type CategorieEvenement =
  "soiree" | "concert" | "culture" | "sport" | "langues" | "tech" | "etudiant" | "famille";

/** One date of an event that has several */
export interface SeanceEvenement {
  readonly date: string;
  /** "" when the source gives no time */
  readonly heure_debut: string;
  readonly heure_fin?: string;
}

/** Page of a source that announces the event */
export interface LienEvenement {
  readonly source: string;
  /** Name of the source, added when the data is read */
  readonly nom?: string;
  readonly url: string;
  /** Day the page itself was read, when the collector opened it */
  readonly lu_le?: string;
  /** The page no longer exists: what it said stays for a while, without the link */
  readonly disparu?: boolean;
}

/** Coordonnées géographiques */
export interface Coordonnees {
  readonly lat: number;
  readonly lng: number;
}

/** Événement */
export interface Evenement {
  readonly id: string;
  readonly lieu_id: string;
  readonly titre: string;
  readonly description: string;
  readonly date: string; // ISO date
  readonly heure_debut: string;
  readonly heure_fin?: string;
  readonly type: EventType;
  readonly prix_entree?: string;
  readonly artiste?: string;
  readonly image?: string;
  /** The photograph of its venue, when the guide has one */
  readonly photo?: PlacePhoto;
  /** Source website name (e.g. "eventbrite", "esn_lyon") */
  readonly source?: string;
  /** Direct URL to the event page */
  readonly url?: string;
  /** Venue name for external events not linked to a venue in DB */
  readonly lieu_nom?: string;

  // Written by the collector (scripts/agenda). `date` and `heure_debut` above are the next ones to come.
  readonly categories?: readonly CategorieEvenement[];
  /** True or false when the source says so, else absent */
  readonly gratuit?: boolean;
  /** Free for students, while others pay */
  readonly gratuit_etudiants?: boolean;
  readonly adresse?: string;
  /** "1er" to "9e", "villeurbanne", or "metropole" for the towns around */
  readonly zone?: string;
  readonly coordonnees?: Coordonnees;
  /** Every date to come, when there are several */
  readonly seances?: readonly SeanceEvenement[];
  /** First and last day of what runs without a session list, such as an exhibition */
  readonly du?: string;
  readonly au?: string;
  /** A meeting held every week, or on given weeks of the month. 1 = Monday to 7 = Sunday. */
  readonly regulier?: { readonly frequence: "semaine" | "mois"; readonly jours: readonly number[] };
  /** Every source that announces it, `source` and `url` first */
  readonly liens?: readonly LienEvenement[];
}

// ============================================================
// Groups & Votes
// ============================================================

/** Vote value for group events */
export type VoteValue = "interested" | "maybe" | "not_interested";

/** Group privacy setting */
export type GroupPrivacy = "public" | "private";

/** Group member role */
export type GroupRole = "admin" | "member";

/** Group */
export interface Group {
  readonly id: string;
  readonly owner_id: string;
  readonly nom: string;
  readonly description: string;
  readonly emoji: string;
  readonly privacy: GroupPrivacy;
  readonly invite_code: string;
  readonly created_at: string;
  readonly updated_at: string;
}

/** Group member (with profile info) */
export interface GroupMember {
  readonly id: string;
  readonly group_id: string;
  readonly user_id: string;
  readonly role: GroupRole;
  readonly joined_at: string;
  readonly display_name?: string;
  readonly avatar_url?: string | null;
}

/** Group event (shared event in a group) */
export interface GroupEvent {
  readonly id: string;
  readonly group_id: string;
  readonly added_by: string;
  readonly evenement_id: string | null;
  readonly user_event_id: string | null;
  readonly note: string;
  readonly added_at: string;
  // Joined event data
  readonly event?: Evenement;
  // Vote tallies
  readonly votes?: readonly EventVote[];
  readonly vote_summary?: VoteSummary;
}

/** Single vote on a group event */
export interface EventVote {
  readonly id: string;
  readonly group_event_id: string;
  readonly user_id: string;
  readonly vote: VoteValue;
  readonly voted_at: string;
  readonly display_name?: string;
}

/** Aggregated vote counts */
export interface VoteSummary {
  readonly interested: number;
  readonly maybe: number;
  readonly not_interested: number;
  readonly total: number;
}
