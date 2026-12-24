import { addDays } from "./calendar";
import { rangesIn } from "./closures";
import { readMonths } from "./places";

/** A festival of data/temps-forts.json. */
export interface Highlight {
  readonly nom: string;
  /** "5 au 9 mai 2027", when the organisers have announced them. */
  readonly dates: string | null;
  readonly saison: string | null;
  readonly gratuit: boolean | null;
  readonly note_tarif: string | null;
  readonly pourquoi: { readonly fr: string; readonly en: string };
  readonly sources: readonly string[];
}

export interface During {
  readonly highlight: Highlight;
  /** First and last day; null when only the time of the year is known. */
  readonly range: { readonly from: string; readonly to: string } | null;
}

export const rangeOf = (h: Highlight) => (h.dates ? (rangesIn(h.dates)[0] ?? null) : null);

/** Festivals on during a stay: by their dates when known, by the month otherwise. */
export function highlightsDuring(all: readonly Highlight[], first: string, days: number): During[] {
  const last = addDays(first, days - 1);
  const months = new Set([Number(first.slice(5, 7)), Number(last.slice(5, 7))]);
  return all.flatMap((highlight): During[] => {
    const range = rangeOf(highlight);
    if (range) return range.from <= last && range.to >= first ? [{ highlight, range }] : [];
    if (/ann[ée]es impaires/i.test(highlight.saison ?? "") && Number(first.slice(0, 4)) % 2 === 0) return [];
    return readMonths(highlight.saison)?.some((m) => months.has(m)) ? [{ highlight, range: null }] : [];
  });
}
