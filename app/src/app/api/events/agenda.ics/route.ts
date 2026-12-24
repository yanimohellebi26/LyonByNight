import { entrees, nomCalendrier } from "@/lib/agenda/calendrier";
import { CLES, lireFiltres } from "@/lib/agenda/filtres";
import { maintenantALyon } from "@/lib/agenda/maintenant";
import { icsResponse, toIcs } from "@/lib/calendar/ics";
import { getEtatAgenda } from "@/lib/data/agenda";
import { getEvents } from "@/lib/data/events";
import { zoneName } from "@/lib/guide/line";
import { eventPrice } from "@/lib/utils/event-time";

/** GET /api/events/agenda.ics?cat=concert&zone=1er: a selection of the agenda to subscribe to. */
export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);
  const locale = searchParams.get("lang") === "en" ? "en" : "fr";
  const filtres = lireFiltres((cle) => ((CLES as readonly string[]).includes(cle) ? searchParams.get(cle) : null));
  const evenements = (await getEvents()).map((e) => ({ ...e, prix_entree: eventPrice(e.prix_entree, locale) }));
  const fichier = toIcs(
    entrees(evenements, filtres, maintenantALyon(), { locale, genereLe: new Date(getEtatAgenda().genere_le) }),
    { feed: nomCalendrier(locale, [...filtres.categories, ...(filtres.zone ? [zoneName(filtres.zone)] : []), ...(filtres.q ? [filtres.q] : [])]) }
  );
  return icsResponse(fichier, "agenda-lyon.ics", "public, max-age=0, s-maxage=1800, stale-while-revalidate=3600");
}
