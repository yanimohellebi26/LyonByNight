import { isDate } from "./calendar";
import { dayCount } from "./schedule";
import { DURATIONS, PACES, WISHES, type Choices, type Duration, type Pace, type Place, type Stop, type Wish } from "./types";
import { startPoint } from "./zones";

/**
 * The whole trip in the address of the page, so that it can be kept and sent
 * without an account:
 *   ?d=weekend&e=manger.vues&r=doux&b=etudiant&j=2027-05-14&de=perrache&p=Ab3_xY9-*.Kd0a
 * `p` holds the days, separated by dots, four characters a stop, `*` after a locked one.
 */

export const DEFAULTS: Choices = {
  duration: "jour",
  wishes: [],
  pace: "normal",
  student: false,
  date: null,
  start: null,
  variant: 0,
};

const ALPHABET = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_";

/** Four characters that follow from the id alone: adding places to the guide does not change them. */
export function codeOf(id: string): string {
  let h = 2166136261;
  for (let i = 0; i < id.length; i++) h = Math.imul(h ^ id.charCodeAt(i), 16777619);
  h = Math.imul(h ^ (h >>> 15), 2246822507);
  h = (h ^ (h >>> 13)) >>> 0;
  return [0, 6, 12, 18].map((shift) => ALPHABET[(h >>> shift) & 63]).join("");
}

export interface Trip {
  readonly choices: Choices;
  readonly days: readonly (readonly Stop[])[];
  readonly removed: readonly string[];
}

export function encodeTrip({ choices, days, removed }: Trip): string {
  const params = new URLSearchParams({ d: choices.duration });
  if (choices.wishes.length) params.set("e", choices.wishes.join("."));
  if (choices.pace !== DEFAULTS.pace) params.set("r", choices.pace);
  if (choices.student) params.set("b", "etudiant");
  if (choices.date) params.set("j", choices.date);
  if (choices.start) params.set("de", choices.start);
  if (choices.variant) params.set("n", String(choices.variant));
  params.set("p", days.map((day) => day.map((s) => codeOf(s.id) + (s.locked ? "*" : "")).join("")).join("."));
  if (removed.length) params.set("x", removed.map(codeOf).join(""));
  return params.toString();
}

export interface Decoded {
  readonly choices: Choices;
  /** Null when the address holds choices only: the trip is still to be generated. */
  readonly days: Stop[][] | null;
  readonly removed: string[];
  /** Stops of the address that the guide no longer has. */
  readonly missing: number;
}

const one = <T extends string>(list: readonly T[], value: string | null): T | null =>
  (list as readonly string[]).includes(value ?? "") ? (value as T) : null;

/** Reads an address; anything it does not understand falls back to the default. */
export function decodeTrip(params: URLSearchParams, places: readonly Pick<Place, "id" | "code">[]): Decoded {
  const variant = Number(params.get("n"));
  const choices: Choices = {
    duration: one(Object.keys(DURATIONS) as Duration[], params.get("d")) ?? DEFAULTS.duration,
    wishes: [...new Set((params.get("e") ?? "").split("."))].flatMap((w) => one<Wish>(WISHES, w) ?? []),
    pace: one<Pace>(PACES, params.get("r")) ?? DEFAULTS.pace,
    student: params.get("b") === "etudiant",
    date: isDate(params.get("j")) ? params.get("j") : null,
    start: startPoint(params.get("de"))?.id ?? null,
    variant: Number.isInteger(variant) && variant > 0 && variant < 1000 ? variant : 0,
  };
  const byCode = new Map(places.map((p) => [p.code, p.id]));
  let missing = 0;
  const seen = new Set<string>();
  const read = (text: string): Stop[] =>
    [...text.matchAll(/([\w-]{4})(\*?)/g)].flatMap(([, code, lock]) => {
      const id = byCode.get(code);
      if (!id) missing++;
      if (!id || seen.has(id)) return [];
      seen.add(id);
      return [{ id, locked: lock === "*" }];
    });

  const text = params.get("p");
  let days: Stop[][] | null = null;
  if (text !== null) {
    const count = dayCount(choices);
    const parts = text.split(".").map(read);
    days = Array.from({ length: count }, (_, i) => parts[i] ?? []);
    if (days.every((d) => d.length === 0)) days = null;
  }
  const removed = [...(params.get("x") ?? "").matchAll(/[\w-]{4}/g)].flatMap(([code]) => byCode.get(code) ?? []);
  return { choices, days, removed, missing };
}
