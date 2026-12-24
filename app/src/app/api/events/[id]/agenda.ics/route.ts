import { NextResponse } from "next/server";
import { icsResponse, toIcs } from "@/lib/calendar/ics";
import { getEventById } from "@/lib/data/events";
import { siteOrigin } from "@/lib/site";
import { eventEntry } from "@/lib/sorties/calendrier";
import { placeOfEvent } from "@/lib/sorties/lieux";
import { translateEvent } from "@/lib/utils/translations";

/** GET /api/events/<id>/agenda.ics: one event of the agenda, for a calendar. */
export async function GET(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const locale = new URL(request.url).searchParams.get("lang") === "en" ? "en" : "fr";
  const event = await getEventById(id);
  if (!event) return NextResponse.json({ success: false, error: "introuvable" }, { status: 404 });
  const entry = eventEntry(
    translateEvent(event, locale),
    await placeOfEvent(event),
    `${siteOrigin(request)}/${locale}/evenement/${encodeURIComponent(event.id)}`
  );
  return icsResponse(toIcs([entry]), `${event.id.replace(/[^\w-]/g, "")}.ics`, "public, max-age=0, s-maxage=600");
}
