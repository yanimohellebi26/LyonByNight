import { NextResponse, type NextRequest } from "next/server";
import { getGuide } from "@/lib/data/guide";
import { packPoint, toListe } from "@/lib/guide/filters";
import { lyonDate } from "@/lib/guide/hours";
import { startOf } from "@/lib/soiree/plan";
import { VIBE_KEYS, isVibeKey, placesFor, suggestVenues } from "@/lib/soiree/vibes";

/**
 * GET /api/soiree?vibes=chill,party&date=2026-12-31: five places for that evening.
 * Without `vibes`: the places each mood covers, as dots for the plan.
 */
export function GET(request: NextRequest) {
  const params = request.nextUrl.searchParams;
  const vibes = (params.get("vibes") ?? "").split(",").filter(isVibeKey);
  const asked = params.get("date") ?? "";
  const date = /^\d{4}-\d{2}-\d{2}$/.test(asked) && !Number.isNaN(Date.parse(asked)) ? asked : lyonDate();

  try {
    const guide = getGuide();
    if (vibes.length > 0) {
      const places = suggestVenues(guide, vibes, date, 5, startOf(date));
      return NextResponse.json({ success: true, data: places.map((l) => toListe(l)) });
    }
    const covered = VIBE_KEYS.map((v) => [v, placesFor(guide, v)] as const);
    const shown = new Set([...guide.filter((l) => l.univers === "sortir"), ...covered.flatMap(([, lieux]) => lieux)]);
    return NextResponse.json({
      success: true,
      data: {
        points: [...shown].map(packPoint),
        vibes: Object.fromEntries(covered.map(([v, lieux]) => [v, lieux.map((l) => l.id)])),
      },
    });
  } catch (err) {
    console.error("[GET /api/soiree] failed:", err);
    return NextResponse.json({ success: false, error: "Failed to load the guide" }, { status: 500 });
  }
}
