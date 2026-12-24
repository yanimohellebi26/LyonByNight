import { createClient, type PostgrestError } from "@supabase/supabase-js";
import { SortieError } from "./erreurs";
import type { ParticipantPatch, ParticipantRow, SortiePatch, SortieRow, SortieStore } from "./store";

/** Tables of supabase/migrations/010_sorties.sql, closed to every key but the service one. */
const SORTIES = "sorties";
const PARTICIPANTS = "sorties_participants";

const SORTIE_COLUMNS = {
  code: "code",
  cleHash: "cle_hash",
  titre: "titre",
  mot: "mot",
  organisateur: "organisateur",
  organisateurId: "organisateur_id",
  evenement: "evenement",
  heure: "heure",
  dates: "dates",
  lieux: "lieux",
  dateRetenue: "date_retenue",
  lieuRetenu: "lieu_retenu",
  close: "close",
  revision: "revision",
  expireLe: "expire_le",
  modifieLe: "modifie_le",
} as const satisfies Record<keyof SortieRow, string>;

const toColumns = (sortie: SortiePatch | SortieRow) =>
  Object.fromEntries(
    Object.entries(sortie)
      .filter(([, value]) => value !== undefined)
      .map(([key, value]) => [SORTIE_COLUMNS[key as keyof SortieRow], value])
  );

const toSortie = (row: Record<string, unknown>) =>
  Object.fromEntries(Object.entries(SORTIE_COLUMNS).map(([key, column]) => [key, row[column]])) as unknown as SortieRow;

const toParticipant = (row: Record<string, unknown>): ParticipantRow => ({
  id: row.id as string,
  cleHash: row.cle_hash as string,
  prenom: row.prenom as string,
  reponse: row.reponse as ParticipantRow["reponse"],
  votes: { dates: row.vote_dates as string[], lieux: row.vote_lieux as string[] },
});

const participantColumns = ({ prenom, reponse, votes }: ParticipantPatch) => ({
  ...(prenom !== undefined && { prenom }),
  ...(reponse !== undefined && { reponse }),
  ...(votes && { vote_dates: votes.dates, vote_lieux: votes.lieux }),
});

/** The refusals of the database, as the codes of the application. */
function check(error: PostgrestError | null): void {
  if (!error) return;
  if (error.code === "23505") throw new SortieError("prenom_pris");
  if (error.code === "23503") throw new SortieError("introuvable"); // deleted in the meantime
  if (error.message.includes("sortie_complete")) throw new SortieError("complet");
  if (error.message.includes("sorties_trop")) throw new SortieError("trop", 3600);
  console.error("[sorties] Supabase:", error.code, error.message);
  throw new SortieError("indisponible");
}

export function createSupabaseStore(url: string, serviceKey: string): SortieStore {
  const db = createClient(url, serviceKey, { auth: { persistSession: false, autoRefreshToken: false } });

  const insertParticipant = async (code: string, p: ParticipantRow) =>
    check((await db.from(PARTICIPANTS).insert({ id: p.id, sortie: code, cle_hash: p.cleHash, ...participantColumns(p) })).error);

  return {
    async create(sortie, organisateur) {
      check((await db.from(SORTIES).insert(toColumns(sortie))).error);
      try {
        await insertParticipant(sortie.code, organisateur);
      } catch (error) {
        await db.from(SORTIES).delete().eq("code", sortie.code);
        throw error;
      }
    },
    async get(code) {
      const { data, error } = await db
        .from(SORTIES)
        .select(`*, ${PARTICIPANTS}(*)`)
        .eq("code", code)
        .order("cree_le", { referencedTable: PARTICIPANTS })
        .maybeSingle();
      check(error);
      if (!data) return null;
      const row = data as Record<string, unknown>;
      return {
        sortie: toSortie(row),
        participants: (row[PARTICIPANTS] as Record<string, unknown>[]).map(toParticipant),
      };
    },
    async update(code, patch) {
      check((await db.from(SORTIES).update(toColumns(patch)).eq("code", code)).error);
    },
    async remove(code) {
      check((await db.from(SORTIES).delete().eq("code", code)).error);
    },
    addParticipant: insertParticipant,
    async updateParticipant(code, id, patch) {
      check(
        (await db.from(PARTICIPANTS).update(participantColumns(patch)).eq("sortie", code).eq("id", id)).error
      );
    },
    async removeParticipant(code, id) {
      check((await db.from(PARTICIPANTS).delete().eq("sortie", code).eq("id", id)).error);
    },
    async purge() {
      const { data, error } = await db.rpc("purger_sorties");
      check(error);
      return Number(data ?? 0);
    },
  };
}
