import { NextResponse, type NextRequest } from "next/server";
import { hasLocale } from "next-intl";
import { routing } from "@/i18n/routing";
import { loadPlaces } from "@/lib/visite/load";

/** GET /api/visite?locale=fr: every place a trip can use. The page only comes with those of its first trips. */
export function GET(request: NextRequest) {
  const asked = request.nextUrl.searchParams.get("locale");
  const locale = hasLocale(routing.locales, asked) ? asked : routing.defaultLocale;
  try {
    return NextResponse.json(
      { success: true, data: loadPlaces(locale) },
      { headers: { "Cache-Control": "public, max-age=300, s-maxage=3600" } },
    );
  } catch (err) {
    console.error("[GET /api/visite] failed:", err);
    return NextResponse.json({ success: false, error: "Failed to load the places" }, { status: 500 });
  }
}
