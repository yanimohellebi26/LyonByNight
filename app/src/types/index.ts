// ============================================================
// Lyon Night Guide: shared types. Those of a place are in ./guide.
// ============================================================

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
  /** Source website name (e.g. "eventbrite", "esn_lyon") */
  readonly source?: string;
  /** Direct URL to the event page */
  readonly url?: string;
  /** Venue name for external events not linked to a venue in DB */
  readonly lieu_nom?: string;
  /** Supabase UUID (when different from id, which may be old_id) */
  readonly _supabase_id?: string;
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
