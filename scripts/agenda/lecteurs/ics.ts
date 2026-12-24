import ICAL from "ical.js";
import { lyonDateTime, zonedToLyon } from "../dates";

export interface EvenementIcs {
  titre: string;
  date: string;
  debut: string;
  fin?: string;
  lieu: string;
  url: string;
  description: string;
  categories: string[];
  coordonnees?: { lat: number; lng: number };
}

interface Fenetre {
  /** First and last day kept, YYYY-MM-DD */
  readonly du: string;
  readonly au: string;
}

/** A never-ending rule stops at the end of the window; this only guards against a rule that stands still. */
const REPETITIONS_MAX = 1000;

function enLyon(time: ICAL.Time, tzid: string | undefined): { date: string; time: string } {
  if (time.isDate) return { date: time.toString().slice(0, 10), time: "" };
  if (time.zone === ICAL.Timezone.utcTimezone) return lyonDateTime(time.toJSDate());
  const local = time.toString().slice(0, 19);
  if (!tzid || tzid === "Europe/Paris") return { date: local.slice(0, 10), time: local.slice(11, 16) };
  try {
    return zonedToLyon(local, tzid);
  } catch {
    // A zone name nobody else knows: the calendar is a local one.
    return { date: local.slice(0, 10), time: local.slice(11, 16) };
  }
}

/**
 * UNTIL is written in universal time while the sessions are in local time, and
 * the library compares the digits: the last session of a series went missing.
 */
function finDeSerie(vevent: ICAL.Component): void {
  const debut = vevent.getFirstPropertyValue("dtstart") as ICAL.Time;
  if (debut.isDate || debut.zone === ICAL.Timezone.utcTimezone) return;
  for (const property of vevent.getAllProperties("rrule")) {
    const regle = property.getFirstValue() as ICAL.Recur;
    if (regle.until?.zone !== ICAL.Timezone.utcTimezone) continue;
    const { date, time } = lyonDateTime(regle.until.toJSDate());
    regle.until = ICAL.Time.fromDateTimeString(`${date}T${time}:59`);
  }
}

/** Every event of a calendar file between two days, repeated ones once per date, in Lyon time. */
export function lireIcs(texte: string, { du, au }: Fenetre): EvenementIcs[] {
  if (!/BEGIN:VCALENDAR/.test(texte)) throw new Error("ce n'est pas un calendrier ICS");
  const calendrier = new ICAL.Component(ICAL.parse(texte));
  const parUid = new Map<string, { maitres: ICAL.Component[]; exceptions: ICAL.Component[] }>();
  for (const vevent of calendrier.getAllSubcomponents("vevent")) {
    const uid = String(vevent.getFirstPropertyValue("uid") ?? Math.random());
    const groupe = parUid.get(uid) ?? { maitres: [], exceptions: [] };
    (vevent.hasProperty("recurrence-id") ? groupe.exceptions : groupe.maitres).push(vevent);
    parUid.set(uid, groupe);
  }

  const lus: EvenementIcs[] = [];
  const ajouter = (item: ICAL.Event, debut: ICAL.Time, fin: ICAL.Time | null) => {
    const c = item.component;
    if (/cancelled/i.test(String(c.getFirstPropertyValue("status") ?? ""))) return;
    const tzid = c.getFirstProperty("dtstart")?.getFirstParameter("tzid");
    const quand = enLyon(debut, tzid);
    if (quand.date < du || quand.date > au) return;
    const geo = c.getFirstPropertyValue("geo") as unknown as [number, number] | null;
    lus.push({
      titre: item.summary ?? "",
      date: quand.date,
      debut: quand.time,
      fin: (quand.time && fin && enLyon(fin, tzid).time) || undefined,
      lieu: item.location ?? "",
      url: String(c.getFirstPropertyValue("url") ?? ""),
      description: item.description ?? "",
      categories: c.getAllProperties("categories").flatMap((p) => p.getValues().map(String)),
      ...(Array.isArray(geo) && { coordonnees: { lat: Number(geo[0]), lng: Number(geo[1]) } }),
    });
  };

  for (const { maitres, exceptions } of parUid.values()) {
    // An exception without its series still is an event.
    const seuls = maitres.length > 0 ? maitres : exceptions;
    for (const vevent of seuls) {
      if (!vevent.hasProperty("dtstart")) continue;
      finDeSerie(vevent);
      const event = new ICAL.Event(vevent, { exceptions: maitres.length > 0 ? exceptions : [] });
      if (!event.isRecurring()) {
        ajouter(event, event.startDate, event.endDate);
        continue;
      }
      const dates = event.iterator();
      for (let i = 0; i < REPETITIONS_MAX; i++) {
        const suivante = dates.next();
        if (!suivante || suivante.toString().slice(0, 10) > au) break;
        const { item, startDate, endDate } = event.getOccurrenceDetails(suivante);
        ajouter(item, startDate, endDate);
      }
    }
  }
  return lus;
}
