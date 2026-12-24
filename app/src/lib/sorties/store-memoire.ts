import { SortieError } from "./erreurs";
import type { ParticipantRow, SortieRow, SortieStore } from "./store";
import { LIMITS } from "./types";

/** For development and tests: everything is lost when the server stops. */
export function createMemoryStore(): SortieStore {
  const rows = new Map<string, { sortie: SortieRow; participants: ParticipantRow[] }>();

  function find(code: string) {
    const row = rows.get(code);
    if (!row) throw new SortieError("introuvable");
    return row;
  }
  const sameName = (list: readonly ParticipantRow[], prenom: string, except?: string) =>
    list.some((p) => p.id !== except && p.prenom.toLowerCase() === prenom.toLowerCase());

  return {
    async create(sortie, organisateur) {
      rows.set(sortie.code, { sortie, participants: [organisateur] });
    },
    async get(code) {
      const row = rows.get(code);
      return row ? structuredClone(row) : null;
    },
    async update(code, patch) {
      const row = find(code);
      row.sortie = { ...row.sortie, ...patch };
    },
    async remove(code) {
      rows.delete(code);
    },
    async addParticipant(code, participant) {
      const { participants } = find(code);
      if (participants.length >= LIMITS.participants) throw new SortieError("complet");
      if (sameName(participants, participant.prenom)) throw new SortieError("prenom_pris");
      participants.push(participant);
    },
    async updateParticipant(code, id, patch) {
      const row = find(code);
      if (patch.prenom && sameName(row.participants, patch.prenom, id)) throw new SortieError("prenom_pris");
      row.participants = row.participants.map((p) => (p.id === id ? { ...p, ...patch } : p));
    },
    async removeParticipant(code, id) {
      const row = find(code);
      row.participants = row.participants.filter((p) => p.id !== id);
    },
    async purge(today) {
      const old = [...rows.values()].filter((r) => r.sortie.expireLe < today);
      old.forEach((r) => rows.delete(r.sortie.code));
      return old.length;
    },
  };
}
