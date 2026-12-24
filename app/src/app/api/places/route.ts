import { NextResponse } from "next/server";
import { getEventById } from "@/lib/data/events";
import { placeOfEvent, resolveLieu, searchPlaces, withHours } from "@/lib/sorties/lieux";

/**
 * GET /api/places?q=confluences       bars, clubs and other addresses of the guide, by name, street or kind
 * GET /api/places?evenement=<id>      where an event takes place
 * GET /api/places?lieu=<id or slug>   one place
 */
export async function GET(request: Request) {
  const query = new URL(request.url).searchParams;
  const eventId = query.get("evenement");
  const lieu = query.get("lieu");
  try {
    if (eventId || lieu) {
      const event = eventId ? await getEventById(eventId) : null;
      const place = lieu ? await resolveLieu({ ref: lieu }) : event && (await placeOfEvent(event));
      return NextResponse.json({ success: true, data: place ? [withHours(place)] : [] });
    }
    return NextResponse.json({ success: true, data: (await searchPlaces(query.get("q") ?? "")).map(withHours) });
  } catch (error) {
    console.error("[GET /api/places]", error);
    return NextResponse.json({ success: false, error: "indisponible" }, { status: 500 });
  }
}
