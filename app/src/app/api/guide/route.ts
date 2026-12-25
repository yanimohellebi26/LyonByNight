import { NextResponse, type NextRequest } from "next/server";
import { guideAnswer } from "@/lib/guide/answer";

const MAX_LIMIT = 100;

/**
 * GET /api/guide: a page of places, light, with what the filters need to be
 * drawn. The parameters are those of the explorer (lib/guide/filters.ts), plus
 * `tri`, `page` and `limit`.
 */
export function GET(request: NextRequest) {
  const params = request.nextUrl.searchParams;
  const limit = Math.min(MAX_LIMIT, Math.max(1, Math.floor(Number(params.get("limit"))) || 25));

  try {
    return NextResponse.json({ success: true, ...guideAnswer(params, limit) });
  } catch (err) {
    console.error("[GET /api/guide] failed:", err);
    return NextResponse.json({ success: false, error: "Failed to load the guide" }, { status: 500 });
  }
}
