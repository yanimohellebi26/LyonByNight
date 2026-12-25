import { NextResponse, type NextRequest } from "next/server";
import { hasLocale } from "next-intl";
import { routing } from "@/i18n/routing";
import { getGuide } from "@/lib/data/guide";
import { OFFLINE_MAX, offlinePlace } from "@/lib/guide/offline";

/** GET /api/guide/hors-ligne?ids=a,b&locale=fr: the favourites of a browser, in the few words it keeps for when it is offline. */
export function GET(request: NextRequest) {
  const params = request.nextUrl.searchParams;
  const asked = params.get("locale");
  const locale = hasLocale(routing.locales, asked) ? asked : routing.defaultLocale;
  const ids = (params.get("ids") ?? "").split(",").slice(0, OFFLINE_MAX);
  try {
    const byId = new Map(getGuide().map((l) => [l.id, l]));
    const data = ids.flatMap((id) => {
      const lieu = byId.get(id);
      return lieu ? [offlinePlace(lieu, locale)] : [];
    });
    return NextResponse.json({ success: true, data });
  } catch (err) {
    console.error("[GET /api/guide/hors-ligne] failed:", err);
    return NextResponse.json({ success: false, error: "Failed to load the guide" }, { status: 500 });
  }
}
