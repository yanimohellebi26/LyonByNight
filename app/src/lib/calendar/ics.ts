import { addDays, addMinutes, parisOffset } from "./paris";

/** Something to put in a calendar. */
export interface CalendarEntry {
  /** Never changes for the same outing: calendars use it to update instead of duplicating. */
  readonly uid: string;
  readonly title: string;
  readonly date: string;
  /** Clock time in Lyon; null makes it an all-day entry. */
  readonly hour: string | null;
  readonly endHour?: string | null;
  /** Used when there is no end time. */
  readonly minutes: number;
  readonly place: string | null;
  readonly coordinates?: { readonly lat: number; readonly lng: number } | null;
  readonly description: string;
  readonly url: string | null;
  /** Goes up with each change. */
  readonly sequence?: number;
  readonly updatedAt: Date;
  /** Hours before the start when the calendar reminds, for an entry with a time. */
  readonly remindHours?: number;
  /** Not settled yet. */
  readonly tentative?: boolean;
}

/** TEXT values: backslash, semicolon, comma and line break (RFC 5545, 3.3.11). */
export function escapeText(text: string): string {
  return text
    .replace(/\r\n?/g, "\n")
    .replace(/[\u0000-\u0009\u000b-\u001f\u007f]/g, " ")
    .replace(/\\/g, "\\\\")
    .replace(/;/g, "\\;")
    .replace(/,/g, "\\,")
    .replace(/\n/g, "\\n");
}

const utf8 = new TextEncoder();

/** Lines of 75 octets at most, never cut inside a character (RFC 5545, 3.1). */
export function foldLine(line: string): string {
  const parts: string[] = [];
  let part = "";
  let size = 0;
  for (const char of line) {
    const bytes = utf8.encode(char).length;
    if (size + bytes > 75) {
      parts.push(part);
      part = " "; // the fold itself counts in the next line
      size = 1;
    }
    part += char;
    size += bytes;
  }
  parts.push(part);
  return parts.join("\r\n");
}

const compact = (date: string, hour?: string) =>
  hour ? `${date.replaceAll("-", "")}T${hour.replace(":", "")}00` : date.replaceAll("-", "");
const utcStamp = (date: Date) => `${date.toISOString().replace(/[-:]/g, "").slice(0, 15)}Z`;

/** When the entry ends, the next day if it goes past midnight. */
export function endOf(entry: Pick<CalendarEntry, "date" | "hour" | "endHour" | "minutes">): { date: string; hour: string } {
  if (!entry.hour) return { date: addDays(entry.date, 1), hour: "00:00" };
  if (!entry.endHour || entry.endHour === entry.hour) return addMinutes(entry.date, entry.hour, entry.minutes);
  return { date: entry.endHour < entry.hour ? addDays(entry.date, 1) : entry.date, hour: entry.endHour };
}

const PARIS_ZONE = [
  "BEGIN:VTIMEZONE",
  "TZID:Europe/Paris",
  "BEGIN:DAYLIGHT",
  "TZOFFSETFROM:+0100",
  "TZOFFSETTO:+0200",
  "TZNAME:CEST",
  "DTSTART:19700329T020000",
  "RRULE:FREQ=YEARLY;BYMONTH=3;BYDAY=-1SU",
  "END:DAYLIGHT",
  "BEGIN:STANDARD",
  "TZOFFSETFROM:+0200",
  "TZOFFSETTO:+0100",
  "TZNAME:CET",
  "DTSTART:19701025T030000",
  "RRULE:FREQ=YEARLY;BYMONTH=10;BYDAY=-1SU",
  "END:STANDARD",
  "END:VTIMEZONE",
];

function eventLines(entry: CalendarEntry): string[] {
  const end = endOf(entry);
  return [
    "BEGIN:VEVENT",
    `UID:${entry.uid}`,
    `DTSTAMP:${utcStamp(entry.updatedAt)}`,
    `LAST-MODIFIED:${utcStamp(entry.updatedAt)}`,
    `SEQUENCE:${entry.sequence ?? 0}`,
    ...(entry.hour
      ? [
          `DTSTART;TZID=Europe/Paris:${compact(entry.date, entry.hour)}`,
          `DTEND;TZID=Europe/Paris:${compact(end.date, end.hour)}`,
        ]
      : [`DTSTART;VALUE=DATE:${compact(entry.date)}`, `DTEND;VALUE=DATE:${compact(end.date)}`]),
    `SUMMARY:${escapeText(entry.title)}`,
    ...(entry.description ? [`DESCRIPTION:${escapeText(entry.description)}`] : []),
    ...(entry.place ? [`LOCATION:${escapeText(entry.place)}`] : []),
    ...(entry.coordinates ? [`GEO:${entry.coordinates.lat};${entry.coordinates.lng}`] : []),
    ...(entry.url ? [`URL:${entry.url}`] : []),
    `STATUS:${entry.tentative ? "TENTATIVE" : "CONFIRMED"}`,
    // A proposed date, or a day without a time, must not mark the person as busy.
    ...(entry.tentative || !entry.hour ? ["TRANSP:TRANSPARENT"] : []),
    ...(entry.remindHours && entry.hour && !entry.tentative
      ? [
          "BEGIN:VALARM",
          "ACTION:DISPLAY",
          `DESCRIPTION:${escapeText(entry.title)}`,
          `TRIGGER:-PT${entry.remindHours}H`,
          "END:VALARM",
        ]
      : []),
    "END:VEVENT",
  ];
}

/** A calendar file, or a feed to subscribe to when `feed` gives its name. */
export function toIcs(entries: readonly CalendarEntry[], { feed }: { readonly feed?: string } = {}): string {
  const lines = [
    "BEGIN:VCALENDAR",
    "VERSION:2.0",
    "PRODID:-//Lyon Night Guide//Agenda//FR",
    "CALSCALE:GREGORIAN",
    "METHOD:PUBLISH",
    ...(feed === undefined
      ? []
      : [`X-WR-CALNAME:${escapeText(feed)}`, "REFRESH-INTERVAL;VALUE=DURATION:PT1H", "X-PUBLISHED-TTL:PT1H"]),
    ...PARIS_ZONE,
    ...entries.flatMap(eventLines),
    "END:VCALENDAR",
  ];
  return `${lines.map(foldLine).join("\r\n")}\r\n`;
}

const details = (entry: CalendarEntry) =>
  [entry.description, entry.url && !entry.description.includes(entry.url) ? entry.url : ""].filter(Boolean).join("\n\n");

export function googleUrl(entry: CalendarEntry): string {
  const end = endOf(entry);
  return `https://calendar.google.com/calendar/render?${new URLSearchParams({
    action: "TEMPLATE",
    text: entry.title,
    dates: entry.hour
      ? `${compact(entry.date, entry.hour)}/${compact(end.date, end.hour)}`
      : `${compact(entry.date)}/${compact(end.date)}`,
    ctz: "Europe/Paris",
    details: details(entry),
    ...(entry.place && { location: entry.place }),
  })}`;
}

export function outlookUrl(entry: CalendarEntry): string {
  const end = endOf(entry);
  const at = (date: string, hour: string) => `${date}T${hour}:00${parisOffset(date, hour)}`;
  // Outlook shows a "+" where URLSearchParams puts one for a space: %20 is read everywhere.
  return `https://outlook.live.com/calendar/0/action/compose?${new URLSearchParams({
    path: "/calendar/action/compose",
    rru: "addevent",
    subject: entry.title,
    startdt: entry.hour ? at(entry.date, entry.hour) : entry.date,
    enddt: entry.hour ? at(end.date, end.hour) : end.date,
    ...(!entry.hour && { allday: "true" }),
    body: details(entry),
    ...(entry.place && { location: entry.place }),
  })
    .toString()
    .replaceAll("+", "%20")}`;
}

/** Subscription addresses for a feed given by its https address. */
export function subscribeUrls(feedUrl: string): { webcal: string; google: string } {
  const webcal = feedUrl.replace(/^https?:/, "webcal:");
  return { webcal, google: `https://calendar.google.com/calendar/render?cid=${encodeURIComponent(webcal)}` };
}

/** Answer of the .ics routes: opened in place, which is what iPhones need to show their "Add" sheet. */
export function icsResponse(body: string, filename: string, cache = "private, no-store"): Response {
  return new Response(body, {
    headers: {
      "Content-Type": "text/calendar; charset=utf-8",
      "Content-Disposition": `inline; filename="${filename}"`,
      "Cache-Control": cache,
      "X-Robots-Tag": "noindex",
    },
  });
}
