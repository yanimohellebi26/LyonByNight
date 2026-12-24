/**
 * School holidays in Lyon (zone A), first day and day classes start again.
 * Source: data.education.gouv.fr, fr-en-calendrier-scolaire, read on 2026-12-24.
 * To extend each year; past the last line, no day is left out.
 */
const VACANCES: readonly (readonly [string, string])[] = [
  ["2026-12-19", "2027-01-04"],
  ["2027-02-13", "2027-03-01"],
  ["2027-04-10", "2027-04-26"],
  ["2027-07-03", "2027-09-02"],
  ["2027-10-23", "2027-11-08"],
  ["2027-12-18", "2028-01-03"],
  ["2028-02-19", "2028-03-06"],
  ["2028-04-22", "2028-05-09"],
  ["2028-07-04", "2028-09-01"],
];

/** Public holidays, and the Friday after Ascension, that fall outside those periods. */
const FERIES = new Set([
  "2027-03-29", "2027-05-01", "2027-05-06", "2027-05-07", "2027-05-08", "2027-05-17", "2027-11-11",
  "2028-04-17", "2028-05-25", "2028-05-26", "2028-06-05",
]);

export const estChome = (date: string) => FERIES.has(date) || VACANCES.some(([debut, reprise]) => date >= debut && date < reprise);
