import type { Horaires } from "@/types";
import { formatHour } from "./event-time";
import { openingHours, type TimeRange } from "./horaires";

/** A night goes from 18:00 to 06:00 the next morning, in minutes from midnight. */
export const NIGHT_START = 18 * 60;
export const NIGHT_END = 30 * 60;

/** Position of a time on the night, from 0 (18:00) to 1 (06:00), kept inside. */
export function nightPosition(minutes: number): number {
  return Math.min(1, Math.max(0, (minutes - NIGHT_START) / (NIGHT_END - NIGHT_START)));
}

/** The part of the opening hours that falls in the night, or null when there is none. */
export function nightPart(range: TimeRange | null | undefined): { from: number; to: number } | null {
  if (!range || range.close <= NIGHT_START) return null;
  return { from: nightPosition(range.open), to: nightPosition(range.close) };
}

/** The night in progress in Lyon: before six in the morning, it is still the day before's. */
export function lyonNow(date = new Date()): { day: number; minutes: number } {
  const parts = new Intl.DateTimeFormat("en-GB", {
    timeZone: "Europe/Paris",
    weekday: "short",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  }).formatToParts(date);
  const get = (type: string) => parts.find((p) => p.type === type)?.value ?? "";
  const day = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"].indexOf(get("weekday"));
  const minutes = Number(get("hour")) * 60 + Number(get("minute"));
  return minutes < 6 * 60 ? { day: (day + 6) % 7, minutes: minutes + 1440 } : { day, minutes };
}

export type TonightHours = { state: "unknown" } | { state: "closed" } | { state: "open"; range: TimeRange };

/** Hours of one day of the week; "unknown" as soon as the text does not give them clearly. */
export function hoursOn(horaires: Horaires | null, day: number): TonightHours {
  const week = openingHours(horaires);
  if (!week) return { state: "unknown" };
  const range = week.get(day);
  return range ? { state: "open", range } : { state: "closed" };
}

/** 1500 → "1 h" in French, "01:00" in English. */
export function clock(minutes: number, locale: string): string {
  const m = minutes % 1440;
  return formatHour(`${String(Math.floor(m / 60)).padStart(2, "0")}:${String(m % 60).padStart(2, "0")}`, locale);
}
