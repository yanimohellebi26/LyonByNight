import type { Article, SortiePublique } from "./types";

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
  readonly remboursements: readonly Remboursement[];
}

/**
 * The expenses divided among those who are coming, to the cent: when it does
 * not divide evenly, the first ones pay one cent more. A buyer who is not
 * coming owes nothing and is paid back in full.
 */
export function partager({ participants, depenses }: Pick<SortiePublique, "participants" | "depenses">): Partage {
  const total = depenses.reduce((sum, d) => sum + d.centimes, 0);
  const paid = (id: string) => depenses.reduce((sum, d) => sum + (d.payeurId === id ? d.centimes : 0), 0);
  const coming = participants.filter((p) => p.reponse === "oui");
  const base = coming.length > 0 ? Math.floor(total / coming.length) : 0;
  const rest = coming.length > 0 ? total % coming.length : 0;
  const soldes = participants
    .map((p): Solde => {
      const rank = coming.indexOf(p);
      return { id: p.id, paye: paid(p.id), part: rank < 0 ? 0 : base + (rank < rest ? 1 : 0) };
    })
    .filter((s) => s.part > 0 || s.paye > 0);
  if (coming.length === 0) return { total, soldes, remboursements: [] };

  /* The one who owes most pays the one who is owed most: at most one payment fewer than there are people. */
  const balance = soldes.map((s) => ({ id: s.id, reste: s.paye - s.part }));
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

/** "12,50", "12.5 €" or "12" in cents; null when it is not an amount. */
export function lireMontant(text: string): number | null {
  const match = text.replace(/[\s\u00a0\u202f€]/g, "").match(/^(\d{1,4})(?:[.,](\d{1,2}))?$/);
  if (!match) return null;
  return Number(match[1]) * 100 + Number((match[2] ?? "").padEnd(2, "0"));
}

export const euros = (centimes: number, locale: string) =>
  new Intl.NumberFormat(locale === "en" ? "en-GB" : "fr-FR", { style: "currency", currency: "EUR" }).format(centimes / 100);
