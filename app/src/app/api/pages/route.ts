import { NextResponse, type NextRequest } from "next/server";
import { MAX_QUERY } from "@/lib/guide/find";
import { searchPages } from "@/lib/search/pages";

/** GET /api/pages?q=&lang=: associations and practical entries that answer a search. */
export function GET(request: NextRequest) {
  const { searchParams } = request.nextUrl;
  const query = (searchParams.get("q") ?? "").slice(0, MAX_QUERY);
  return NextResponse.json({ success: true, data: searchPages(query, searchParams.get("lang") === "en" ? "en" : "fr") });
}
