/**
 * Reading and cleaning of scraped event data. One rule everywhere: what the
 * source does not say stays empty. No default date, no default start time.
 */

export interface EventFields {
  titre: string;
  date: string; // YYYY-MM-DD
  heure_debut: string; // HH:MM, or "" when the source gives no time
  heure_fin?: string;
  source: string;
  url: string;
  lieu_nom?: string;
}

const MONTHS: Record<string, string> = {
  janvier: "01", février: "02", fevrier: "02", mars: "03", avril: "04", mai: "05", juin: "06",
  juillet: "07", août: "08", aout: "08", septembre: "09", octobre: "10", novembre: "11", décembre: "12", decembre: "12",
  jan: "01", janv: "01", fév: "02", fev: "02", févr: "02", mar: "03", avr: "04", jun: "06", jui: "07", juil: "07",
  jul: "07", aoû: "08", aou: "08", sep: "09", sept: "09", oct: "10", nov: "11", déc: "12", dec: "12",
};

function isoDate(year: string, month: string, day: string): string | null {
  const iso = `${year}-${month.padStart(2, "0")}-${day.padStart(2, "0")}`;
  const date = new Date(`${iso}T00:00:00Z`);
  // Rejects 31 February and the like, which Date would roll over.
  return !isNaN(date.getTime()) && date.toISOString().startsWith(iso) ? iso : null;
}

/** First date written in a French text, or null. Without a year, the current one is meant. */
export function parseFrDate(text: string): string | null {
  const slash = text.match(/(\d{1,2})\/(\d{1,2})\/(\d{4})/);
  if (slash) return isoDate(slash[3], slash[2], slash[1]);

  for (const m of text.matchAll(/(\d{1,2})(?:er)?\s+([a-zéûô]+)\.?(?:\s+(\d{4}))?/gi)) {
    const month = MONTHS[m[2].toLowerCase()];
    if (month) return isoDate(m[3] ?? String(new Date().getFullYear()), month, m[1]);
  }

  const iso = text.match(/(\d{4})-(\d{2})-(\d{2})/);
  return iso ? isoDate(iso[1], iso[2], iso[3]) : null;
}

const DAY_MS = 86_400_000;
const daysBetween = (from: string, to: string) => (Date.parse(to) - Date.parse(from)) / DAY_MS;

/**
 * Day to show for a period: the first when it is still to come, else the last.
 * Null for what runs all year (street markets, permanent exhibitions): sources
 * date it 1 January to 31 December, and no single day would be true.
 */
export function periodDay(start: string | null, end: string | null, today: string): string | null {
  if (start && end && daysBetween(start, end) >= 300) return null;
  return start && start >= today && (!end || start <= end) ? start : end;
}

/**
 * Date to show for a period such as "Du 22 au 31 décembre 2026" or
 * "Du 22/12/2026 au 31/12/2026" (see periodDay). A single date is returned as is.
 */
export function parseFrPeriod(text: string, today: string): string | null {
  const numeric = text.match(/du\s+(\d{1,2}\/\d{1,2}\/\d{4})\s+au\s+(\d{1,2}\/\d{1,2}\/\d{4})/i);
  if (numeric) return periodDay(parseFrDate(numeric[1]), parseFrDate(numeric[2]), today);

  const range = text.match(
    /du\s+(\d{1,2}(?:er)?)(\s+[a-zéûô]+)?\.?(\s+\d{4})?\s+au\s+(\d{1,2}(?:er)?)(\s+[a-zéûô]+)\.?(\s+\d{4})?/i
  );
  if (!range) return parseFrDate(text);
  const [, day, month, year, endDay, endMonth, endYear = ""] = range;
  const end = parseFrDate(`${endDay}${endMonth}${endYear}`);
  const start = parseFrDate(`${day}${month ?? endMonth}${year ?? endYear}`);
  return periodDay(start, end, today);
}

/** Start time written as "20h", "20h30" or "20:30"; null when there is none. */
export function parseTime(text: string): string | null {
  // "Durée : 1h30" is a length, not a start time.
  const rest = text.replace(/dur[ée]e\s*(?:de|:)?\s*\d{1,2}\s?h\s?\d{0,2}/gi, " ");
  for (const m of rest.matchAll(/(?<!\d)(\d{1,2})\s?(?:h|:)\s?(\d{2})?(?![\d\p{L}])/giu)) {
    const [whole, hour, minute] = m;
    if (whole.includes(":") && !minute) continue;
    if (Number(hour) < 24 && Number(minute ?? 0) < 60) return `${hour.padStart(2, "0")}:${minute ?? "00"}`;
  }
  return null;
}

/** Date and time in Lyon, whatever the time zone of the machine that scrapes */
export function lyonDateTime(date: Date): { date: string; time: string } {
  const text = new Intl.DateTimeFormat("sv-SE", {
    timeZone: "Europe/Paris",
    dateStyle: "short",
    timeStyle: "short",
  }).format(date);
  return { date: text.slice(0, 10), time: text.slice(11, 16) };
}

/** Date and time of a schema.org startDate; the time is "" when only a day is given. */
export function parseSchemaDate(value: unknown): { date: string; time: string } | null {
  if (typeof value !== "string") return null;
  const m = value.match(/^(\d{4}-\d{2}-\d{2})(?:[T ](\d{2}:\d{2}))?(?::\d{2}(?:\.\d+)?)?(Z|[+-]\d{2}:?\d{2})?$/);
  if (!m) return null;
  if (!m[2]) return { date: m[1], time: "" };
  if (!m[3]) return { date: m[1], time: m[2] }; // already local
  const date = new Date(value.replace(/([+-]\d{2})(\d{2})$/, "$1:$2"));
  return isNaN(date.getTime()) ? null : lyonDateTime(date);
}

/** Venue name on one line, without the label lyon.fr puts in front of it */
export function cleanVenueName(name: string): string {
  return name.replace(/\s+/g, " ").trim().replace(/^(Equipement|Équipement|Lieu Edito)\s+/i, "");
}

const NAVIGATION = [
  /^(lyon|accueil|home|menu|contact|recherche|agenda|billetterie|réserver)$/i,
  /^(en savoir|learn|see|read)\s+(plus|more|\+)/i,
  /^voir\s+(plus|tout|toute|tous|toutes|la fiche|le détail|le site|l'agenda|l'événement)\b/i,
  /^lire\s+(la suite|plus|l'article)/i,
  /^(toute la sélection|tous les événements|toutes les actus)\b/i,
];

/** Link labels that end up scraped as titles ("Voir la fiche") */
export function isNavigationTitle(title: string): boolean {
  const text = title.replace(/\s+/g, " ").trim();
  return text.length < 5 || NAVIGATION.some((pattern) => pattern.test(text));
}

function normalize(text: string): string {
  return text.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[^a-z0-9]/g, "");
}

/**
 * New content of events.json: upcoming events only, one per title and venue
 * (its next date). A page scraped again replaces what was stored for it, so a
 * corrected date or time gets in; the event keeps its id.
 */
export function mergeEvents<S extends EventFields & { id: string }, N extends EventFields>(
  stored: readonly S[],
  scraped: readonly N[],
  today: string,
  create: (event: N, id: string) => S
): S[] {
  let lastId = Math.max(0, ...stored.map((e) => Number(e.id.match(/\d+/)?.[0] ?? 0)));
  const usable = <T extends EventFields>(events: readonly T[]) =>
    events
      .filter((e) => e.source && e.date >= today && !isNavigationTitle(e.titre))
      // "Until 31/12/2030" is how lyon.fr dates its permanent exhibitions.
      .filter((e) => daysBetween(today, e.date) <= 365)
      .map((e) => ({ ...e, lieu_nom: e.lieu_nom ? cleanVenueName(e.lieu_nom) : e.lieu_nom }));

  const fresh = usable(scraped);
  const freshUrls = new Set(fresh.map((e) => e.url));
  const idByUrl = new Map(stored.map((e) => [e.url, e.id]));
  const takenIds = new Set<string>();

  const updated = fresh.map((event) => {
    const known = idByUrl.get(event.url);
    const id = known && !takenIds.has(known) ? known : `scraped-${++lastId}`;
    takenIds.add(id);
    return create(event, id);
  });
  const kept = usable(stored).filter((e) => !freshUrls.has(e.url));

  const byTitleAndVenue = new Map<string, S>();
  const seenDays = new Set<string>();
  // Fresh first: on the same day, what was just read wins over what was stored.
  const byDate = [...updated, ...kept].sort((a, b) => a.date.localeCompare(b.date));
  for (const event of byDate) {
    const title = normalize(event.titre);
    const place = `${title}|${normalize(event.lieu_nom ?? "")}`;
    const day = `${title}|${event.date}`;
    if (byTitleAndVenue.has(place) || seenDays.has(day)) continue;
    byTitleAndVenue.set(place, event);
    seenDays.add(day);
  }
  return [...byTitleAndVenue.values()];
}
