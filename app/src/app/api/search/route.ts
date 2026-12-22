import { NextRequest, NextResponse } from "next/server";
import { getAllLieux, searchLieux } from "@/lib/data/lieux";
import { isVibeKey, suggestVenues } from "@/lib/soiree/vibes";

/**
 * GET /api/search?q=jazz              free-text venue search
 * GET /api/search?vibes=chill,party   venues for the Soirée Builder
 */
export async function GET(request: NextRequest) {
  const { searchParams } = request.nextUrl;
  const q = searchParams.get("q")?.trim() ?? "";
  const vibes = (searchParams.get("vibes") ?? "").split(",").filter(isVibeKey);

  if (vibes.length === 0 && q.length < 2) {
    return NextResponse.json({ success: true, data: [] });
  }

  try {
    const results =
      vibes.length > 0
        ? suggestVenues(await getAllLieux(), vibes)
        : await searchLieux(q, 10);
    return NextResponse.json({ success: true, data: results });
  } catch (err) {
    console.error("[GET /api/search] Error:", err);
    return NextResponse.json(
      { success: false, error: "Search failed" },
      { status: 500 }
    );
  }
}
