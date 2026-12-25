import { createClient, type PostgrestError } from "@supabase/supabase-js";
import { packExpense, unpackExpense } from "./depense-json";
import { SortieError } from "./erreurs";
import type { ParticipantPatch, ParticipantRow, SortiePatch, SortieRow, SortieStore } from "./store";

/** Tables of supabase/migrations/010_sorties.sql and 012, closed to every key but the service one. */
const SORTIES = "sorties";
const PARTICIPANTS = "sorties_participants";
const MESSAGES = "sorties_messages";
const APPORTS = "sorties_apports";
const DEPENSES = "sorties_depenses";

/** Read with the outing, each in the order of creation. */
const LISTS = [PARTICIPANTS, MESSAGES, APPORTS, DEPENSES];

const SORTIE_COLUMNS = {
  code: "code",
  cleHash: "cle_hash",
  titre: "titre",
  mot: "mot",
  organisateur: "organisateur",
  organisateurId: "organisateur_id",
  evenement: "evenement",
  formule: "formule",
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

const participantColumns = ({ cleHash, prenom, reponse, votes }: ParticipantPatch) => ({
  ...(cleHash !== undefined && { cle_hash: cleHash }),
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
  if (error.message.includes("discussion_pleine")) throw new SortieError("discussion_pleine");
  if (error.message.includes("liste_pleine")) throw new SortieError("liste_pleine");
  if (error.message.includes("sorties_trop")) throw new SortieError("trop", 3600);
  console.error("[sorties] Supabase:", error.code, error.message);
  throw new SortieError("indisponible");
}

export function createSupabaseStore(url: string, serviceKey: string): SortieStore {
  const db = createClient(url, serviceKey, { auth: { persistSession: false, autoRefreshToken: false } });

  const insertParticipant = async (code: string, p: ParticipantRow) =>
    check((await db.from(PARTICIPANTS).insert({ id: p.id, sortie: code, ...participantColumns(p) })).error);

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
      const query = db.from(SORTIES).select(`*, ${LISTS.map((list) => `${list}(*)`).join(", ")}`).eq("code", code);
      for (const list of LISTS) query.order("cree_le", { referencedTable: list });
      const { data, error } = await query.maybeSingle();
      check(error);
      if (!data) return null;
      const row = data as unknown as Record<string, unknown>;
      const rows = (list: string) => row[list] as Record<string, unknown>[];
      const people = rows(PARTICIPANTS).map((p) => p.id as string);
      return {
        sortie: toSortie(row),
        participants: rows(PARTICIPANTS).map(toParticipant),
        messages: rows(MESSAGES).map((m) => ({
          id: m.id as string,
          auteurId: m.auteur as string,
          texte: m.texte as string,
          le: m.cree_le as string,
        })),
        apports: rows(APPORTS).map((a) => ({
          id: a.id as string,
          nom: a.nom as string,
          auteurId: a.auteur as string | null,
          parId: a.par as string | null,
        })),
        depenses: rows(DEPENSES).map((d) => ({
          id: d.id as string,
          payeurId: d.payeur as string,
          libelle: d.libelle as string,
          centimes: d.centimes as number,
          ...unpackExpense(d.articles as Parameters<typeof unpackExpense>[0], people),
        })),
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
    async addMessage(code, { id, auteurId, texte, le }) {
      check((await db.from(MESSAGES).insert({ id, sortie: code, auteur: auteurId, texte, cree_le: le })).error);
    },
    async removeMessage(code, id) {
      check((await db.from(MESSAGES).delete().eq("sortie", code).eq("id", id)).error);
    },
    async addApport(code, { id, nom, auteurId, parId }) {
      check((await db.from(APPORTS).insert({ id, sortie: code, nom, auteur: auteurId, par: parId })).error);
    },
    async setApport(code, id, parId) {
      const update = db.from(APPORTS).update({ par: parId }).eq("sortie", code).eq("id", id);
      const { data, error } = await (parId ? update.is("par", null) : update).select("id");
      check(error);
      if (parId && data?.length === 0) throw new SortieError("deja_pris");
    },
    async removeApport(code, id) {
      check((await db.from(APPORTS).delete().eq("sortie", code).eq("id", id)).error);
    },
    async addDepense(code, depense) {
      const { id, payeurId, libelle, centimes } = depense;
      const row = { id, sortie: code, payeur: payeurId, libelle, centimes, articles: packExpense(depense) };
      check((await db.from(DEPENSES).insert(row)).error);
    },
    async updateDepense(code, depense) {
      const change = { articles: packExpense(depense) };
      check((await db.from(DEPENSES).update(change).eq("sortie", code).eq("id", depense.id)).error);
    },
    async removeDepense(code, id) {
      check((await db.from(DEPENSES).delete().eq("sortie", code).eq("id", id)).error);
    },
    async purge() {
      const { data, error } = await db.rpc("purger_sorties");
      check(error);
      return Number(data ?? 0);
    },
  };
}
