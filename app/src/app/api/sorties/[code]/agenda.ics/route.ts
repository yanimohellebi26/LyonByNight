import { icsResponse, toIcs } from "@/lib/calendar/ics";
import { sortieEntries } from "@/lib/sorties/calendrier";
import { CODE_PATTERN } from "@/lib/sorties/cles";
import { SortieError } from "@/lib/sorties/erreurs";
import { limit, respond } from "@/lib/sorties/http";
import { readSortie } from "@/lib/sorties/service";
import { getStore } from "@/lib/sorties/store";
import { decided } from "@/lib/sorties/types";
import { siteOrigin } from "@/lib/site";

/**
 * GET /api/sorties/<code>/agenda.ics         the settled outing, to add once
 * GET /api/sorties/<code>/agenda.ics?suivi   a feed to subscribe to, with the proposed days too
 */
export async function GET(request: Request, { params }: { params: Promise<{ code: string }> }) {
  const { code } = await params;
  const query = new URL(request.url).searchParams;
  const follow = query.has("suivi");
  const locale = query.get("lang") === "en" ? "en" : "fr";
  try {
    limit(request, "read", code);
    const sortie = await readSortie(getStore(), code);
    if (!follow && !decided(sortie).date) throw new SortieError("introuvable");
    const entries = sortieEntries(sortie, `${siteOrigin(request)}/sortie/${code}`, locale);
    return icsResponse(toIcs(entries, follow ? { feed: sortie.titre } : {}), `sortie-${code}.ics`);
  } catch (error) {
    // Deleted or expired: an empty feed takes the outing out of the calendars that follow it.
    if (follow && error instanceof SortieError && error.code === "introuvable" && CODE_PATTERN.test(code)) {
      return icsResponse(toIcs([], { feed: "Lyon Night Guide" }), `sortie-${code}.ics`);
    }
    return respond(() => Promise.reject(error));
  }
}
