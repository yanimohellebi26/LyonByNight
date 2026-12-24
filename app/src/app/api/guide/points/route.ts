import { NextResponse, type NextRequest } from "next/server";
import { getGuide } from "@/lib/data/guide";
import { filterGuide, packPoint, parseFilters } from "@/lib/guide/filters";
import { weekMinute } from "@/lib/guide/hours";

/** GET /api/guide/points: every match as a dot for the maps, same filters as /api/guide. */
export function GET(request: NextRequest) {
  const filters = parseFilters(request.nextUrl.searchParams);
  try {
    const { lieux } = filterGuide(getGuide(), filters, weekMinute());
    return NextResponse.json(
      { success: true, data: lieux.map(({ lieu }) => packPoint(lieu)) },
      // What is open changes with the clock; the rest only with a deployment.
      { headers: { "Cache-Control": filters.ouvert || filters.happy_maintenant ? "no-store" : "public, max-age=300, s-maxage=3600" } }
    );
  } catch (err) {
    console.error("[GET /api/guide/points] failed:", err);
    return NextResponse.json({ success: false, error: "Failed to load the guide" }, { status: 500 });
  }
}
