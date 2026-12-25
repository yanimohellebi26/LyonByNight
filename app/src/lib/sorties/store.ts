import { SortieError } from "./erreurs";
import { createMemoryStore } from "./store-memoire";
import { createSupabaseStore } from "./store-supabase";
import type { ApportPublic, DepensePublique, Formule, MessagePublic, Reponse, SortieLieu, Votes } from "./types";

/** A stored outing. `cleHash` never leaves the server. */
export interface SortieRow {
  readonly code: string;
  readonly cleHash: string;
  readonly titre: string;
  readonly mot: string;
  readonly organisateur: string;
  readonly organisateurId: string;
  readonly evenement: { readonly id: string; readonly titre: string } | null;
  readonly formule: Formule | null;
  readonly heure: string | null;
  readonly dates: readonly string[];
  readonly lieux: readonly SortieLieu[];
  readonly dateRetenue: string | null;
  readonly lieuRetenu: string | null;
  readonly close: boolean;
  readonly revision: number;
  readonly expireLe: string;
  readonly modifieLe: string;
}

export interface ParticipantRow {
  readonly id: string;
  readonly cleHash: string;
  readonly prenom: string;
  readonly reponse: Reponse;
  readonly votes: Votes;
}

export interface SortieLue {
  readonly sortie: SortieRow;
  readonly participants: ParticipantRow[];
  readonly messages: MessagePublic[];
  readonly apports: ApportPublic[];
  readonly depenses: DepensePublique[];
}

export type SortiePatch = Partial<Omit<SortieRow, "code" | "cleHash" | "organisateur" | "organisateurId" | "evenement" | "formule">>;
export type ParticipantPatch = Partial<Omit<ParticipantRow, "id">>;

/**
 * Where outings are kept. It stores and nothing else: who may do what is
 * decided in service.ts. addParticipant and updateParticipant throw
 * `prenom_pris`, and addParticipant `complet`, even when two requests race.
 */
export interface SortieStore {
  create(sortie: SortieRow, organisateur: ParticipantRow): Promise<void>;
  get(code: string): Promise<SortieLue | null>;
  update(code: string, patch: SortiePatch): Promise<void>;
  remove(code: string): Promise<void>;
  addParticipant(code: string, participant: ParticipantRow): Promise<void>;
  updateParticipant(code: string, id: string, patch: ParticipantPatch): Promise<void>;
  /** Takes the person's messages away too. */
  removeParticipant(code: string, id: string): Promise<void>;
  /** Throws `discussion_pleine` past the limit. */
  addMessage(code: string, message: MessagePublic): Promise<void>;
  removeMessage(code: string, id: string): Promise<void>;
  /** Like addDepense, throws `liste_pleine` past the limit. */
  addApport(code: string, apport: ApportPublic): Promise<void>;
  /** Taking what someone else has just taken throws `deja_pris`, even when two requests race. */
  setApport(code: string, id: string, parId: string | null): Promise<void>;
  removeApport(code: string, id: string): Promise<void>;
  addDepense(code: string, depense: DepensePublique): Promise<void>;
  /** Changes who shares it. */
  updateDepense(code: string, depense: DepensePublique): Promise<void>;
  removeDepense(code: string, id: string): Promise<void>;
  /** Deletes the outings whose last day is before `today`; returns how many. */
  purge(today: string): Promise<number>;
}

/* Shared by the pages and the routes, which the build puts in separate bundles. */
const shared = globalThis as typeof globalThis & { __sorties?: SortieStore };

/** Supabase with the service key; memory in development, or when a test asks for it. */
export function getStore(): SortieStore {
  if (shared.__sorties) return shared.__sorties;
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (process.env.SORTIES_STOCKAGE === "memoire") shared.__sorties = createMemoryStore();
  else if (url && key) shared.__sorties = createSupabaseStore(url, key);
  else if (process.env.NODE_ENV !== "production") shared.__sorties = createMemoryStore();
  else throw new SortieError("indisponible");
  return shared.__sorties;
}
