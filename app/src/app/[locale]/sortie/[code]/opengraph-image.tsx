import { getTranslations } from "next-intl/server";
import { formatDay } from "@/lib/calendar/paris";
import { affiche, OG_SIZE } from "@/lib/og";
import { isPublicPlace, publicTitle } from "@/lib/sorties/apercu";
import { loadSortie } from "@/lib/sorties/page";
import { decided } from "@/lib/sorties/types";
import { formatHour } from "@/lib/utils/event-time";

export const size = OG_SIZE;
export const contentType = "image/png";
export const alt = "Lyon Night Guide";
export const dynamic = "force-dynamic";

/** Shown by the messaging app: no name of who comes, no address typed by hand. */
export default async function Image({ params }: { params: Promise<{ code: string; locale: string }> }) {
  const { code, locale } = await params;
  const sortie = await loadSortie(code);
  const t = await getTranslations({ locale, namespace: "sortie" });
  if (!sortie) return affiche({ title: t("gone_title"), when: [] });
  const { date, lieu } = decided(sortie);
  const hour = sortie.heure && t("at_hour", { hour: formatHour(sortie.heure, locale) });
  return affiche({
    lead: t("proposes", { name: sortie.organisateur }),
    title: publicTitle(sortie) ?? t(sortie.formule ? `formules.${sortie.formule}` : "untitled"),
    ...(date && { day: String(Number(date.slice(8))) }),
    when: date
      ? [formatDay(date, locale, { weekday: "long" }), [formatDay(date, locale, { month: "long" }), hour].filter(Boolean).join(" ")]
      : [[t("days_open", { count: sortie.dates.length }), hour].filter(Boolean).join(", ")],
    place: lieu
      ? isPublicPlace(lieu)
        ? lieu.nom
        : t("address_on_page")
      : sortie.lieux.length > 1
        ? t("places_open", { count: sortie.lieux.length })
        : undefined,
    coordinates: lieu?.coordonnees,
  });
}
