import { randomUUID } from "crypto";
import { getEventById } from "@/lib/data/events";
import { addDays, parisToday } from "@/lib/calendar/paris";
import { CODE_PATTERN, hashKey, keyMatches, newCode, newKey } from "./cles";
import { SortieError } from "./erreurs";
import { resolveLieu, withHours } from "./lieux";
import { partager } from "./partage";
import { isOver, mustReconfirm, presents } from "./presence";
import {
  apportSchema,
  creationSchema,
  depenseSchema,
  gestionSchema,
  messageSchema,
  modificationSchema,
  partSchema,
  priseSchema,
  remboursementSchema,
  reponseSchema,
  type LieuInput,
} from "./schema";
import type { ParticipantRow, SortieLue, SortieRow, SortieStore } from "./store";
import { decided, expiryOf, LIMITS, type SortieLieu, type SortiePublique, type Votes } from "./types";
import type { z } from "zod";

/** The rules of an outing: who may read, answer, change. Every route goes through here. */

function parse<T extends z.ZodType>(schema: T, input: unknown): z.output<T> {
  const result = schema.safeParse(input);
  if (result.success) return result.data;
  const messages = result.error.issues.map((i) => i.message);
  throw new SortieError((["lien", "lien_site", "contact"] as const).find((code) => messages.includes(code)) ?? "invalide");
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

function toPublic({ sortie, participants, messages, apports, depenses }: SortieLue): SortiePublique {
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
    passee: isOver(sortie),
    revision: sortie.revision,
    expireLe: sortie.expireLe,
    modifieLe: sortie.modifieLe,
    participants: participants.map((p) => ({
      id: p.id,
      prenom: p.prenom,
      reponse: p.reponse,
      votes: validVotes(p.votes, sortie),
      aReconfirmer: mustReconfirm(p, sortie),
    })),
    formule: sortie.formule,
    messages,
    apports,
    depenses,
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
  return toPublic(await load(store, code));
}

/**
 * Returns the organiser's key: this is the only time it is readable. It also
 * opens their own answer, so that the management link works alone on another device.
 */
export async function createSortie(store: SortieStore, input: unknown) {
  const { titre, mot, prenom, heure, dates, lieux, evenement, formule } = parse(creationSchema, input);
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
      formule,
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
  const lue = await load(store, code);
  const { sortie } = lue;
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

  // A day the organiser adds or settles suits them, as those they proposed at first.
  const host = lue.participants.find((p) => p.id === sortie.organisateurId);
  const added = [...dates.filter((d) => !sortie.dates.includes(d)), ...(newDate ? [newDate] : [])];
  if (host && added.some((d) => !host.votes.dates.includes(d))) {
    const suits = new Set([...host.votes.dates, ...added]);
    await store.updateParticipant(code, host.id, { votes: { ...host.votes, dates: dates.filter((d) => suits.has(d)) } });
  }
  const next = await readSortie(store, code);
  return (await followDay(store, toPublic(lue), next)) ? readSortie(store, code) : next;
}

/** Another day is another group: the expenses already written follow it. True when one changed. */
async function followDay(store: SortieStore, before: SortiePublique, after: SortiePublique): Promise<boolean> {
  const came = presents(before.participants).map((p) => p.id);
  const come = presents(after.participants).map((p) => p.id);
  const gone = came.filter((id) => !come.includes(id));
  const back = come.filter((id) => !came.includes(id));
  if (gone.length + back.length === 0) return false;
  const kept = after.depenses.filter((d) => d.pour && !d.remboursement);
  for (const depense of kept) {
    const { pour, hors } = depense;
    const names = [...pour!.filter((id) => !gone.includes(id)), ...back.filter((id) => !hors.includes(id) && !pour!.includes(id))];
    await store.updateDepense(after.code, { ...depense, pour: names });
  }
  return kept.length > 0;
}

export async function deleteSortie(store: SortieStore, code: string, key: string | null): Promise<void> {
  requireOrganiser((await load(store, code)).sortie, key);
  await store.remove(code);
}

/** The day a "yes" is for, once there is only one: whoever answers after the choice has seen it. */
const withDay = (dates: readonly string[], sortie: SortieRow): readonly string[] => {
  const { date } = decided(sortie);
  const known = dates.filter((d) => sortie.dates.includes(d));
  return date && !known.includes(date) ? [...known, date] : known;
};

function requireOpen(sortie: SortieRow) {
  if (isOver(sortie)) throw new SortieError("passee");
  if (sortie.close) throw new SortieError("close");
}

/** With the organiser's key, adds someone who has no phone at hand, even once the answers are closed. */
export async function answer(store: SortieStore, code: string, input: unknown, key: string | null = null) {
  const { sortie, participants } = await load(store, code);
  if (key) requireOrganiser(sortie, key);
  else requireOpen(sortie);
  const { prenom, reponse, dates, lieux } = parse(reponseSchema, input);
  if (participants.length >= LIMITS.participants) throw new SortieError("complet");

  const participant = { id: randomUUID(), cle: newKey() };
  await store.addParticipant(code, {
    id: participant.id,
    cleHash: hashKey(participant.cle),
    prenom,
    reponse,
    votes: validVotes({ dates: reponse === "oui" ? withDay(dates, sortie) : dates, lieux }, sortie),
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
  requireOpen(sortie);
  const { prenom, reponse, dates, lieux } = parse(modificationSchema, input);
  // Votes for a day since taken away stay as they are: they show that this "yes" was for another day.
  const days = dates ? dates.filter((d) => sortie.dates.includes(d)) : participant.votes.dates;
  await store.updateParticipant(code, id, {
    ...(prenom !== undefined && { prenom }),
    ...(reponse !== undefined && { reponse }),
    ...((dates || lieux || reponse === "oui") && {
      votes: {
        dates: reponse === "oui" ? withDay(days, sortie) : days,
        lieux: validVotes({ dates: [], lieux: lieux ?? participant.votes.lieux }, sortie).lieux,
      },
    }),
  });
  return readSortie(store, code);
}

/** Whose key it is, for a personal link opened on another device. A name alone opens nothing. */
export async function whoHolds(store: SortieStore, code: string, key: string | null) {
  const { participants } = await load(store, code);
  const participant = participants.find((p) => keyMatches(key, p.cleHash));
  if (!participant) throw new SortieError("cle");
  return { id: participant.id, sortie: await readSortie(store, code) };
}

/**
 * A new key for someone who lost theirs, asked by the organiser, who knows whom
 * they send it to. The old one stops working, so that the person would notice.
 */
export async function renewKey(store: SortieStore, code: string, id: string, key: string | null) {
  const { sortie, participants } = await load(store, code);
  requireOrganiser(sortie, key);
  findParticipant(participants, id);
  // The organiser's own key also manages the outing: it is stored twice.
  if (id === sortie.organisateurId) throw new SortieError("invalide");
  const cle = newKey();
  await store.updateParticipant(code, id, { cleHash: hashKey(cle) });
  return { id, cle };
}

/** By the person, at any time, or by the organiser. The organiser's own answer stays with the outing. */
export async function removeAnswer(store: SortieStore, code: string, id: string, key: string | null) {
  const { sortie, participants, depenses } = await load(store, code);
  const participant = findParticipant(participants, id);
  const host = keyMatches(key, sortie.cleHash);
  if (!host && !keyMatches(key, participant.cleHash)) throw new SortieError("cle");
  if (id === sortie.organisateurId) throw new SortieError("invalide");
  // The others would no longer know whom to pay back.
  if (depenses.some((d) => d.payeurId === id || (d.remboursement && d.pour?.includes(id)))) throw new SortieError("a_paye");
  // Leaving would make the others pay more: that is for the organiser to decide.
  if (!host && depenses.some((d) => d.pour?.includes(id))) throw new SortieError("partage_depense");
  await store.removeParticipant(code, id);
  return readSortie(store, code);
}

/** The person is on the page, and the key is theirs. */
function requireAuthor({ participants }: SortieLue, id: string, key: string | null) {
  if (!keyMatches(key, findParticipant(participants, id).cleHash)) throw new SortieError("cle");
}

/** One of the given people, or the organiser. */
function requireOneOf({ sortie, participants }: SortieLue, ids: readonly (string | null)[], key: string | null) {
  const allowed = participants.filter((p) => ids.includes(p.id)).map((p) => p.cleHash);
  if (![...allowed, sortie.cleHash].some((hash) => keyMatches(key, hash))) throw new SortieError("cle");
}

/** Whoever answered can write, with the key of their answer, even once the answers are closed. */
export async function writeMessage(store: SortieStore, code: string, key: string | null, input: unknown) {
  const { auteur, texte } = parse(messageSchema, input);
  requireAuthor(await load(store, code), auteur, key);
  await store.addMessage(code, { id: randomUUID(), auteurId: auteur, texte, le: new Date().toISOString() });
  return readSortie(store, code);
}

/** By its author, or by the organiser. */
export async function removeMessage(store: SortieStore, code: string, id: string, key: string | null) {
  const lue = await load(store, code);
  const message = lue.messages.find((m) => m.id === id);
  if (!message) throw new SortieError("introuvable");
  requireOneOf(lue, [message.auteurId], key);
  await store.removeMessage(code, id);
  return readSortie(store, code);
}

/** The outing, when it is one where people bring things. */
async function loadShared(store: SortieStore, code: string) {
  const lue = await load(store, code);
  if (!lue.sortie.formule) throw new SortieError("invalide");
  return lue;
}

export async function addApport(store: SortieStore, code: string, key: string | null, input: unknown) {
  const { auteur, nom, jApporte } = parse(apportSchema, input);
  requireAuthor(await loadShared(store, code), auteur, key);
  await store.addApport(code, { id: randomUUID(), nom, auteurId: auteur, parId: jApporte ? auteur : null });
  return readSortie(store, code);
}

/** One takes it for oneself, and gives back only what one took. */
export async function takeApport(store: SortieStore, code: string, id: string, key: string | null, input: unknown) {
  const { auteur, jApporte } = parse(priseSchema, input);
  const lue = await loadShared(store, code);
  requireAuthor(lue, auteur, key);
  const apport = lue.apports.find((a) => a.id === id);
  if (!apport) throw new SortieError("introuvable");
  if (apport.parId && apport.parId !== auteur) throw new SortieError("deja_pris");
  if (jApporte !== (apport.parId === auteur)) await store.setApport(code, id, jApporte ? auteur : null);
  return readSortie(store, code);
}

export async function removeApport(store: SortieStore, code: string, id: string, key: string | null) {
  const lue = await loadShared(store, code);
  const apport = lue.apports.find((a) => a.id === id);
  if (!apport) throw new SortieError("introuvable");
  requireOneOf(lue, [apport.auteurId, apport.parId], key);
  await store.removeApport(code, id);
  return readSortie(store, code);
}

/** Before a receipt is sent to the model: only someone on the page of such an outing may ask. */
export async function checkBuyer(store: SortieStore, code: string, id: string, key: string | null): Promise<void> {
  requireAuthor(await load(store, code), id, key);
}

/** Those meant by an expense, all on the page; whoever said no is not asked to pay unless they already did. */
function checkSharers({ participants }: SortieLue, pour: readonly string[], known: readonly string[] = []) {
  const allowed = participants.filter((p) => p.reponse !== "non" || known.includes(p.id)).map((p) => p.id);
  if (pour.some((id) => !allowed.includes(id))) throw new SortieError("comptes_changes");
}

/** The names are written down: `hors` holds those who were coming and are left out. */
function split(lue: SortieLue, chosen?: readonly string[]) {
  const come = presents(toPublic(lue).participants).map((p) => p.id);
  const pour = [...new Set(chosen ?? come)];
  return { pour, hors: come.filter((id) => !pour.includes(id)) };
}

/** One says what one paid oneself, never what someone else did. */
export async function addDepense(store: SortieStore, code: string, key: string | null, input: unknown) {
  const { auteur, libelle, centimes, articles, pour } = parse(depenseSchema, input);
  const lue = await load(store, code);
  requireAuthor(lue, auteur, key);
  if (pour) checkSharers(lue, pour);
  await store.addDepense(code, {
    id: randomUUID(),
    payeurId: auteur,
    libelle,
    centimes,
    articles,
    ...split(lue, pour),
    remboursement: false,
  });
  return readSortie(store, code);
}

/** Who shares an expense: changed by its buyer or by the organiser, never by an answer. */
export async function shareDepense(store: SortieStore, code: string, id: string, key: string | null, input: unknown) {
  const { pour } = parse(partSchema, input);
  const lue = await load(store, code);
  const depense = lue.depenses.find((d) => d.id === id && !d.remboursement);
  if (!depense) throw new SortieError("introuvable");
  requireOneOf(lue, [depense.payeurId], key);
  checkSharers(lue, pour, depense.pour ?? []);
  await store.updateDepense(code, { ...depense, ...split(lue, pour) });
  return readSortie(store, code);
}

/** "Paid back", said by either of the two or by the organiser, for an amount the accounts ask for. */
export async function payBack(store: SortieStore, code: string, key: string | null, input: unknown) {
  const { de, a, centimes } = parse(remboursementSchema, input);
  const lue = await load(store, code);
  requireOneOf(lue, [de, a], key);
  // Already noted from another phone, or an expense has just been added.
  const due = partager(toPublic(lue)).remboursements.some((r) => r.de === de && r.a === a && r.centimes === centimes);
  if (!due) throw new SortieError("comptes_changes");
  await store.addDepense(code, {
    id: randomUUID(),
    payeurId: de,
    libelle: "↩",
    centimes,
    articles: [],
    pour: [a],
    hors: [],
    remboursement: true,
  });
  return readSortie(store, code);
}

export async function removeDepense(store: SortieStore, code: string, id: string, key: string | null) {
  const lue = await load(store, code);
  const depense = lue.depenses.find((d) => d.id === id);
  if (!depense) throw new SortieError("introuvable");
  requireOneOf(lue, [depense.payeurId, ...(depense.remboursement ? (depense.pour ?? []) : [])], key);
  await store.removeDepense(code, id);
  return readSortie(store, code);
}
