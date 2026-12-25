import { SortieError } from "./erreurs";
import type { SortieLue, ParticipantRow, SortieStore } from "./store";
import { LIMITS } from "./types";

/** For development and tests: everything is lost when the server stops. */
export function createMemoryStore(): SortieStore {
  const rows = new Map<string, { -readonly [K in keyof SortieLue]: SortieLue[K] }>();

  function find(code: string) {
    const row = rows.get(code);
    if (!row) throw new SortieError("introuvable");
    return row;
  }
  const sameName = (list: readonly ParticipantRow[], prenom: string, except?: string) =>
    list.some((p) => p.id !== except && p.prenom.toLowerCase() === prenom.toLowerCase());

  return {
    async create(sortie, organisateur) {
      rows.set(sortie.code, { sortie, participants: [organisateur], messages: [], apports: [], depenses: [] });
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
      row.messages = row.messages.filter((m) => m.auteurId !== id);
      row.apports = row.apports.map((a) => ({
        ...a,
        auteurId: a.auteurId === id ? null : a.auteurId,
        parId: a.parId === id ? null : a.parId,
      }));
      row.depenses = row.depenses.filter((d) => d.payeurId !== id);
    },
    async addMessage(code, message) {
      const { messages } = find(code);
      if (messages.length >= LIMITS.messages) throw new SortieError("discussion_pleine");
      messages.push(message);
    },
    async removeMessage(code, id) {
      const row = find(code);
      row.messages = row.messages.filter((m) => m.id !== id);
    },
    async addApport(code, apport) {
      const { apports } = find(code);
      if (apports.length >= LIMITS.apports) throw new SortieError("liste_pleine");
      apports.push(apport);
    },
    async setApport(code, id, parId) {
      const row = find(code);
      if (parId && row.apports.find((a) => a.id === id)?.parId) throw new SortieError("deja_pris");
      row.apports = row.apports.map((a) => (a.id === id ? { ...a, parId } : a));
    },
    async removeApport(code, id) {
      const row = find(code);
      row.apports = row.apports.filter((a) => a.id !== id);
    },
    async addDepense(code, depense) {
      const { depenses } = find(code);
      if (depenses.length >= LIMITS.depenses) throw new SortieError("liste_pleine");
      depenses.push(depense);
    },
    async updateDepense(code, depense) {
      const row = find(code);
      row.depenses = row.depenses.map((d) => (d.id === depense.id ? depense : d));
    },
    async removeDepense(code, id) {
      const row = find(code);
      row.depenses = row.depenses.filter((d) => d.id !== id);
    },
    async purge(today) {
      const old = [...rows.values()].filter((r) => r.sortie.expireLe < today);
      old.forEach((r) => rows.delete(r.sortie.code));
      return old.length;
    },
  };
}
