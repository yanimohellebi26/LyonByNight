import { presents } from "./presence";
import type { Article, DepensePublique, ParticipantPublic, SortiePublique } from "./types";

/**
 * The rule: an expense is divided equally among the people written on it, who
 * are those coming on the settled day when it is added; an answer given or
 * changed later moves nothing until the buyer or the organiser redoes the split.
 */

/** What was read on a receipt, for the buyer to check. */
export interface Ticket {
  readonly magasin: string;
  readonly articles: readonly Article[];
  readonly centimes: number;
}

export interface Solde {
  readonly id: string;
  readonly paye: number;
  readonly part: number;
}

export interface Remboursement {
  readonly de: string;
  readonly a: string;
  readonly centimes: number;
}

export interface Partage {
  readonly total: number;
  /** Everyone who shares or who paid */
  readonly soldes: readonly Solde[];
  /** What is still to be paid back */
  readonly remboursements: readonly Remboursement[];
}

type Group = Pick<SortiePublique, "participants" | "depenses">;

/** Who shares an expense. One saved before the names were kept follows the answers. */
export function sharers(depense: Pick<DepensePublique, "pour">, participants: SortiePublique["participants"]): ParticipantPublic[] {
  const { pour } = depense;
  return pour ? participants.filter((p) => pour.includes(p.id)) : presents(participants);
}

/**
 * To the cent: when an expense does not divide evenly, those who owe least so
 * far pay one cent more. A buyer who does not share it is paid back in full.
 * A refund already made is a payment from one person to another.
 */
export function partager({ participants, depenses }: Group): Partage {
  const sums = new Map(participants.map((p) => [p.id, { paye: 0, part: 0, reste: 0 }]));
  let total = 0;
  for (const depense of depenses) {
    const { payeurId, centimes, remboursement } = depense;
    const payer = sums.get(payeurId);
    const among = sharers(depense, participants).map((p) => sums.get(p.id)!);
    if (!remboursement) {
      total += centimes;
      if (payer) payer.paye += centimes;
    }
    if (!payer || among.length === 0) continue;
    payer.reste += centimes;
    const base = Math.floor(centimes / among.length);
    const rest = centimes % among.length;
    [...among]
      .sort((x, y) => x.part - y.part)
      .forEach((person, i) => {
        const part = base + (i < rest ? 1 : 0);
        person.reste -= part;
        if (!remboursement) person.part += part;
      });
  }
  const soldes = [...sums].map(([id, { paye, part }]) => ({ id, paye, part })).filter((s) => s.part > 0 || s.paye > 0);

  /* The one who owes most pays the one who is owed most: at most one payment fewer than there are people. */
  const balance = [...sums].map(([id, { reste }]) => ({ id, reste }));
  const remboursements: Remboursement[] = [];
  for (;;) {
    const a = balance.reduce((x, y) => (y.reste > x.reste ? y : x), balance[0]);
    const de = balance.reduce((x, y) => (y.reste < x.reste ? y : x), balance[0]);
    if (!a || a.reste <= 0) return { total, soldes, remboursements };
    const centimes = Math.min(a.reste, -de.reste);
    a.reste -= centimes;
    de.reste += centimes;
    remboursements.push({ de: de.id, a: a.id, centimes });
  }
}

/** Those who come without sharing an expense, and those who share it without coming any more. */
export function ecarts({ pour, hors, remboursement }: DepensePublique, participants: SortiePublique["participants"]) {
  if (!pour || remboursement) return { manquent: [], partis: [] };
  return {
    // Left out on purpose when the expense was added: nothing to say.
    manquent: presents(participants).filter((p) => !pour.includes(p.id) && !hors.includes(p.id)),
    partis: participants.filter((p) => pour.includes(p.id) && p.reponse === "non"),
  };
}

/** The split redone from the answers of today, keeping out those who were left out on purpose. */
export function refaire(depense: DepensePublique, participants: SortiePublique["participants"]): string[] {
  const { manquent, partis } = ecarts(depense, participants);
  const gone = partis.map((p) => p.id);
  return [...sharers(depense, participants).map((p) => p.id).filter((id) => !gone.includes(id)), ...manquent.map((p) => p.id)];
}

/** "12,50", "12.5 €" or "12" in cents; null when it is not an amount. */
export function lireMontant(text: string): number | null {
  const match = text.replace(/[\s\u00a0\u202f€]/g, "").match(/^(\d{1,4})(?:[.,](\d{1,2}))?$/);
  if (!match) return null;
  return Number(match[1]) * 100 + Number((match[2] ?? "").padEnd(2, "0"));
}

export const euros = (centimes: number, locale: string) =>
  new Intl.NumberFormat(locale === "en" ? "en-GB" : "fr-FR", { style: "currency", currency: "EUR" }).format(centimes / 100);
