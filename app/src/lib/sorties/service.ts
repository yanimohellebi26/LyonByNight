import { randomUUID } from "crypto";
import { getEventById } from "@/lib/data/events";
import { addDays, parisToday } from "@/lib/calendar/paris";
import { CODE_PATTERN, hashKey, keyMatches, newCode, newKey } from "./cles";
import { SortieError } from "./erreurs";
import { resolveLieu, withHours } from "./lieux";
import {
  creationSchema,
  gestionSchema,
  modificationSchema,
  reponseSchema,
  type LieuInput,
} from "./schema";
import type { ParticipantRow, SortieRow, SortieStore } from "./store";
import { expiryOf, LIMITS, type SortieLieu, type SortiePublique, type Votes } from "./types";
import type { z } from "zod";

/** The rules of an outing: who may read, answer, change. Every route goes through here. */

function parse<T extends z.ZodType>(schema: T, input: unknown): z.output<T> {
  const result = schema.safeParse(input);
  if (result.success) return result.data;
  const messages = result.error.issues.map((i) => i.message);
  throw new SortieError(messages.includes("lien") ? "lien" : messages.includes("contact") ? "contact" : "invalide");
}

async function load(store: SortieStore, code: string) {
  const found = CODE_PATTERN.test(code) ? await store.get(code) : null;
  // The daily purge may be a few hours late.
  if (!found || found.sortie.expireLe < parisToday()) throw new SortieError("introuvable");
  return found;
}

/** Votes for options still proposed: the organiser may have removed some. */
const validVotes = ({ dates, lieux }: Votes, sortie: Pick<SortieRow, "dates" | "lieux">): Votes => ({
  dates: dates.filter((d) => sortie.dates.includes(d)),
  lieux: lieux.filter((id) => sortie.lieux.some((l) => l.id === id)),
});

function toPublic(sortie: SortieRow, participants: readonly ParticipantRow[]): SortiePublique {
  // Named one by one: a column added to the table does not reach the visitors by accident.
  return {
    code: sortie.code,
    titre: sortie.titre,
    mot: sortie.mot,
    // The organiser may have corrected their name since.
    organisateur: participants.find((p) => p.id === sortie.organisateurId)?.prenom ?? sortie.organisateur,
    organisateurId: sortie.organisateurId,
    evenement: sortie.evenement,
    heure: sortie.heure,
    dates: sortie.dates,
    lieux: sortie.lieux.map(withHours),
    dateRetenue: sortie.dateRetenue,
    lieuRetenu: sortie.lieuRetenu,
    close: sortie.close,
    revision: sortie.revision,
    expireLe: sortie.expireLe,
    modifieLe: sortie.modifieLe,
    participants: participants.map((p) => ({
      id: p.id,
      prenom: p.prenom,
      reponse: p.reponse,
      votes: validVotes(p.votes, sortie),
    })),
  };
}

function checkDates(dates: readonly string[], known: readonly string[] = []) {
  const today = parisToday();
  const last = addDays(today, LIMITS.horizon);
  const added = dates.filter((d) => !known.includes(d));
  if (added.some((d) => d < today)) throw new SortieError("date_passee");
  if (added.some((d) => d > last)) throw new SortieError("invalide");
}

async function resolveLieux(inputs: readonly LieuInput[], known: readonly SortieLieu[] = []): Promise<SortieLieu[]> {
  const lieux = await Promise.all(inputs.map((input) => resolveLieu(input, known)));
  const found = lieux.filter((l) => l !== null);
  if (found.length < lieux.length) throw new SortieError("invalide");
  return [...new Map(found.map((l) => [l.id, l])).values()];
}

export async function readSortie(store: SortieStore, code: string): Promise<SortiePublique> {
  const { sortie, participants } = await load(store, code);
  return toPublic(sortie, participants);
}

/**
 * Returns the organiser's key: this is the only time it is readable. It also
 * opens their own answer, so that the management link works alone on another device.
 */
export async function createSortie(store: SortieStore, input: unknown) {
  const { titre, mot, prenom, heure, dates, lieux, evenement } = parse(creationSchema, input);
  checkDates(dates);
  const event = evenement ? await getEventById(evenement) : null;
  if (evenement && !event) throw new SortieError("invalide");
  const places = await resolveLieux(lieux);

  const code = newCode();
  const cle = newKey();
  const participantId = randomUUID();
  await store.create(
    {
      code,
      cleHash: hashKey(cle),
      titre,
      mot,
      organisateur: prenom,
      organisateurId: participantId,
      evenement: event && { id: event.id, titre: event.titre },
      heure,
      dates,
      lieux: places,
      dateRetenue: null,
      lieuRetenu: null,
      close: false,
      revision: 0,
      expireLe: expiryOf(dates, null),
      modifieLe: new Date().toISOString(),
    },
    {
      id: participantId,
      cleHash: hashKey(cle),
      prenom,
      reponse: "oui",
      // What the organiser proposes suits them.
      votes: { dates, lieux: places.map((l) => l.id) },
    }
  );
  return { code, cle };
}

function requireOrganiser(sortie: SortieRow, key: string | null) {
  if (!keyMatches(key, sortie.cleHash)) throw new SortieError("cle");
}

/** Whether a key is the organiser's, for a management link opened on a new device. */
export async function checkOrganiser(store: SortieStore, code: string, key: string | null): Promise<void> {
  requireOrganiser((await load(store, code)).sortie, key);
}

export async function manageSortie(store: SortieStore, code: string, key: string | null, input: unknown) {
  const { sortie } = await load(store, code);
  requireOrganiser(sortie, key);
  const { lieux: lieuInputs, ...changes } = parse(gestionSchema, input);

  if (changes.dates) checkDates(changes.dates, sortie.dates);
  const lieux = lieuInputs ? await resolveLieux(lieuInputs, sortie.lieux) : sortie.lieux;
  const dates = changes.dates ?? sortie.dates;

  const { dateRetenue: newDate, lieuRetenu: newLieu } = changes;
  if (newDate && !dates.includes(newDate)) throw new SortieError("invalide");
  if (newLieu && !lieux.some((l) => l.id === newLieu)) throw new SortieError("invalide");
  // A choice kept from before falls when its option is removed.
  const wantedDate = newDate === undefined ? sortie.dateRetenue : newDate;
  const wantedLieu = newLieu === undefined ? sortie.lieuRetenu : newLieu;
  const dateRetenue = wantedDate && dates.includes(wantedDate) ? wantedDate : null;
  const lieuRetenu = wantedLieu && lieux.some((l) => l.id === wantedLieu) ? wantedLieu : null;

  await store.update(code, {
    ...changes,
    dates,
    lieux,
    dateRetenue,
    lieuRetenu,
    expireLe: expiryOf(dates, dateRetenue),
    revision: sortie.revision + 1,
    modifieLe: new Date().toISOString(),
  });
  return readSortie(store, code);
}

export async function deleteSortie(store: SortieStore, code: string, key: string | null): Promise<void> {
  requireOrganiser((await load(store, code)).sortie, key);
  await store.remove(code);
}

export async function answer(store: SortieStore, code: string, input: unknown) {
  const { sortie, participants } = await load(store, code);
  if (sortie.close) throw new SortieError("close");
  const { prenom, reponse, dates, lieux } = parse(reponseSchema, input);
  if (participants.length >= LIMITS.participants) throw new SortieError("complet");

  const participant = { id: randomUUID(), cle: newKey() };
  await store.addParticipant(code, {
    id: participant.id,
    cleHash: hashKey(participant.cle),
    prenom,
    reponse,
    votes: validVotes({ dates, lieux }, sortie),
  });
  return { participant, sortie: await readSortie(store, code) };
}

function findParticipant(participants: readonly ParticipantRow[], id: string): ParticipantRow {
  const participant = participants.find((p) => p.id === id);
  if (!participant) throw new SortieError("introuvable");
  return participant;
}

/** Only with the key given to that person's device; the organiser cannot answer for someone else. */
export async function changeAnswer(store: SortieStore, code: string, id: string, key: string | null, input: unknown) {
  const { sortie, participants } = await load(store, code);
  const participant = findParticipant(participants, id);
  if (!keyMatches(key, participant.cleHash)) throw new SortieError("cle");
  if (sortie.close) throw new SortieError("close");
  const { prenom, reponse, dates, lieux } = parse(modificationSchema, input);
  await store.updateParticipant(code, id, {
    ...(prenom !== undefined && { prenom }),
    ...(reponse !== undefined && { reponse }),
    ...((dates || lieux) && {
      votes: validVotes({ dates: dates ?? participant.votes.dates, lieux: lieux ?? participant.votes.lieux }, sortie),
    }),
  });
  return readSortie(store, code);
}

/** By the person, at any time, or by the organiser. The organiser's own answer stays with the outing. */
export async function removeAnswer(store: SortieStore, code: string, id: string, key: string | null) {
  const { sortie, participants } = await load(store, code);
  const participant = findParticipant(participants, id);
  if (!keyMatches(key, participant.cleHash) && !keyMatches(key, sortie.cleHash)) throw new SortieError("cle");
  if (id === sortie.organisateurId) throw new SortieError("invalide");
  await store.removeParticipant(code, id);
  return readSortie(store, code);
}
