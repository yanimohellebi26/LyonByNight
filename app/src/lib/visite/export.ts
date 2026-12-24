import { codeOf } from "./address";
import { addDays, utcOffset } from "./calendar";
import type { TimedStop } from "./types";
import type { Coordonnees } from "@/types";

const point = (c: Coordonnees) => `${c.lat},${c.lng}`;

/** Google Maps takes nine places between the first and the last. */
const MAX_WAYPOINTS = 9;

/** The day as walking directions in Google Maps, stops in order. */
export function mapsRoute(stops: readonly TimedStop[], from: Coordonnees | null): string | null {
  const points = [...(from ? [from] : []), ...stops.map((s) => s.place.coordonnees)].map(point);
  if (points.length < 2) return null;
  const params = new URLSearchParams({
    api: "1",
    origin: points[0],
    destination: points[points.length - 1],
    travelmode: "walking",
  });
  const between = points.slice(1, -1).slice(0, MAX_WAYPOINTS);
  if (between.length) params.set("waypoints", between.join("|"));
  return `https://www.google.com/maps/dir/?${params}`;
}

/** The way to one stop; from where the phone is when `from` is left out. */
export function mapsLeg(to: Coordonnees, mode: "walk" | "transit", from?: Coordonnees | null): string {
  const params = new URLSearchParams({ api: "1", destination: point(to), travelmode: mode === "walk" ? "walking" : "transit" });
  if (from) params.set("origin", point(from));
  return `https://www.google.com/maps/dir/?${params}`;
}

const text = (s: string) => s.replace(/\\/g, "\\\\").replace(/[,;]/g, "\\$&").replace(/\r?\n/g, "\\n");

/** Lines of at most 75 bytes, the next one starting with a space (RFC 5545). */
function fold(line: string): string {
  const encoder = new TextEncoder();
  const out: string[] = [];
  let current = "";
  let size = 0;
  for (const char of line) {
    const bytes = encoder.encode(char).length;
    if (size + bytes > 73) {
      out.push(current);
      current = " ";
      size = 1;
    }
    current += char;
    size += bytes;
  }
  return [...out, current].join("\r\n");
}

/** Lyon time, in minutes from midnight of `date`, as a UTC stamp. */
function stamp(date: string, minutes: number): string {
  const utc = Date.parse(`${date}T00:00:00Z`) + (minutes - 60 * utcOffset(minutes >= 1440 ? addDays(date, 1) : date)) * 60_000;
  return new Date(utc).toISOString().replace(/[-:]|\.\d{3}/g, "");
}

/** A day as a calendar file, one event a stop. */
export function dayCalendar(
  stops: readonly TimedStop[],
  date: string,
  options: { readonly title: string; readonly url: string; readonly describe: (stop: TimedStop) => string }
): string {
  const lines = [
    "BEGIN:VCALENDAR",
    "VERSION:2.0",
    "PRODID:-//Lyon Night Guide//Visiter Lyon//FR",
    "CALSCALE:GREGORIAN",
    "METHOD:PUBLISH",
    `X-WR-CALNAME:${text(options.title)}`,
    ...stops.flatMap((s) => [
      "BEGIN:VEVENT",
      `UID:${date}-${codeOf(s.place.id)}@lyon-night-guide`,
      `DTSTAMP:${stamp(date, 0)}`,
      `DTSTART:${stamp(date, s.start)}`,
      `DTEND:${stamp(date, s.end)}`,
      `SUMMARY:${text(s.place.nom)}`,
      `LOCATION:${text(s.place.adresse ?? "Lyon")}`,
      `GEO:${s.place.coordonnees.lat};${s.place.coordonnees.lng}`,
      `DESCRIPTION:${text(options.describe(s))}`,
      `URL:${options.url}`,
      "END:VEVENT",
    ]),
    "END:VCALENDAR",
  ];
  return lines.map(fold).join("\r\n") + "\r\n";
}
