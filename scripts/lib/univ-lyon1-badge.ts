/**
 * The Université Lyon 1 agenda prints a date badge and a label in front of
 * each event title, inside the link itself:
 *
 *   "15 déc. Événement Et le sexe dans tout ça ?"
 *   "Du 16 au 18 déc. Événement 3ᵉ édition du congrès…"
 *   "Du 30 déc. au 2 janv. Événement …"
 *
 * splitLyon1Badge() returns the bare title and the start date (YYYY-MM-DD).
 * The badge has no year: a month that is long past this year means next year
 * (in December, "05 janv." is next January).
 */

const MONTHS: Record<string, string> = {
  janv: "01", févr: "02", fevr: "02", mars: "03", avr: "04", mai: "05", juin: "06",
  juil: "07", août: "08", aout: "08", sept: "09", oct: "10", nov: "11", déc: "12", dec: "12",
};

const MONTH = "(janv|févr|fevr|mars|avr|mai|juin|juil|août|aout|sept|oct|nov|déc|dec)[a-zéû]*\\.?";

const BADGE = new RegExp(
  `^(?:du\\s+)?(\\d{1,2})(?:\\s+${MONTH})?(?:\\s+au\\s+\\d{1,2})?\\s+${MONTH}\\s+(?:[ÉEée]v[ée]nement\\s+)?`,
  "i"
);

export function splitLyon1Badge(
  text: string,
  today: Date = new Date()
): { title: string; date: string | null } {
  const clean = text.replace(/\s+/g, " ").trim();
  const m = clean.match(BADGE);
  if (!m) return { title: clean, date: null };

  const day = m[1].padStart(2, "0");
  // The start month is printed only when it differs from the end month.
  const month = MONTHS[(m[2] ?? m[3]).toLowerCase()];
  let year = today.getFullYear();
  const startMonth = Number(month);
  if (startMonth < today.getMonth() + 1 - 6) year += 1;

  return { title: clean.slice(m[0].length).trim(), date: `${year}-${month}-${day}` };
}
