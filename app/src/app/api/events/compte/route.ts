import { NextResponse, type NextRequest } from "next/server";
import { lireFiltres, selectionner } from "@/lib/agenda/filtres";
import { maintenantALyon } from "@/lib/agenda/maintenant";
import { getEvents } from "@/lib/data/events";

/** GET /api/events/compte: how many events the agenda shows for the same filters. */
export async function GET(request: NextRequest) {
  try {
    const filtres = lireFiltres((cle) => request.nextUrl.searchParams.get(cle));
    const { dates, enCours } = selectionner(await getEvents(), filtres, maintenantALyon());
    return NextResponse.json({ success: true, data: { total: dates.length + enCours.length } });
  } catch (err) {
    console.error("[GET /api/events/compte]", err);
    return NextResponse.json({ success: false, error: "Failed to count events" }, { status: 500 });
  }
}
