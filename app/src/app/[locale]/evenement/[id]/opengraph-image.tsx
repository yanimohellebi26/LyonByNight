import { getTranslations } from "next-intl/server";
import { formatDay } from "@/lib/calendar/paris";
import { getEventById } from "@/lib/data/events";
import { affiche, OG_SIZE } from "@/lib/og";
import { placeOfEvent } from "@/lib/sorties/lieux";
import { formatHour } from "@/lib/utils/event-time";

export const size = OG_SIZE;
export const contentType = "image/png";
export const alt = "Lyon Night Guide";

export default async function Image({ params }: { params: Promise<{ id: string; locale: string }> }) {
  const { id, locale } = await params;
  const event = await getEventById(decodeURIComponent(id));
  const t = await getTranslations({ locale, namespace: "event_page" });
  if (!event) return affiche({ title: t("gone_title"), when: [] });
  const place = await placeOfEvent(event);
  return affiche({
    title: event.titre,
    day: String(Number(event.date.slice(8))),
    when: [
      formatDay(event.date, locale, { weekday: "long" }),
      [formatDay(event.date, locale, { month: "long" }), event.heure_debut && formatHour(event.heure_debut, locale)]
        .filter(Boolean)
        .join(", "),
    ],
    place: place?.nom,
    coordinates: place?.coordonnees,
  });
}
