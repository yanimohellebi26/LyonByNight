import { NextResponse, type NextRequest } from "next/server";
import { getGuide } from "@/lib/data/guide";
import { SORTS, filterGuide, parseFilters, toListe, type Sort } from "@/lib/guide/filters";
import { isEve, isHoliday, lyonDate, weekMinute } from "@/lib/guide/hours";

const MAX_LIMIT = 100;

/**
 * GET /api/guide: a page of places, light, with what the filters need to be
 * drawn. The parameters are those of the explorer (lib/guide/filters.ts), plus
 * `tri`, `page` and `limit`.
 */
export function GET(request: NextRequest) {
  const params = request.nextUrl.searchParams;
  const number = (key: string, fallback: number) => Math.max(1, Math.floor(Number(params.get(key))) || fallback);
  const page = number("page", 1);
  const limit = Math.min(MAX_LIMIT, number("limit", 25));
  const tri = (SORTS as readonly string[]).includes(params.get("tri") ?? "") ? (params.get("tri") as Sort) : "guides";

  try {
    const guide = getGuide();
    const filters = parseFilters(params);
    const { lieux, ...meta } = filterGuide(guide, filters, weekMinute(), tri);
    return NextResponse.json({
      success: true,
      data: lieux
        .slice((page - 1) * limit, page * limit)
        .map(({ lieu, distance }) => toListe(lieu, distance, filters.visite)),
      meta: {
        ...meta,
        total: lieux.length,
        page,
        pages: Math.ceil(lieux.length / limit),
        /** Whether some guide names a place: sorting by guides would mean nothing otherwise. */
        guides: guide.some((l) => l.guides.length > 0),
        /** The hours are those of an ordinary week. */
        ferie: isHoliday(lyonDate()),
        veille: isEve(lyonDate()),
      },
    });
  } catch (err) {
    console.error("[GET /api/guide] failed:", err);
    return NextResponse.json({ success: false, error: "Failed to load the guide" }, { status: 500 });
  }
}
