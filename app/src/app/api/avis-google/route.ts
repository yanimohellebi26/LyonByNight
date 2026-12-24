import { NextResponse, type NextRequest } from "next/server";
import { clientIp, createRateLimiter } from "@/lib/chat/rate-limit";
import { getLieu } from "@/lib/data/guide";
import { fetchGoogleRating } from "@/lib/google/rating";

const MINUTE = 60_000;
const DAY = 24 * 60 * MINUTE;

/** Google bills a rating beyond a thousand a month: thirty a day stay under it, on one instance. */
const limiter = createRateLimiter(
  [
    { max: 5, windowMs: MINUTE },
    { max: 15, windowMs: DAY },
  ],
  [{ max: 30, windowMs: DAY }]
);

/** Google's terms: no copy, neither here nor in the caches on the way. */
const answer = (data: unknown, status = 200, headers = {}) =>
  NextResponse.json(
    { success: status === 200, data },
    { status, headers: { "Cache-Control": "no-store", ...headers } }
  );

/**
 * GET /api/avis-google?lieu=<id or slug>: the rating Google Maps shows at this
 * moment. Null without GOOGLE_PLACES_API_KEY, or when Google has none.
 */
export async function GET(request: NextRequest) {
  const key = process.env.GOOGLE_PLACES_API_KEY?.trim();
  if (!key) return answer(null);
  const lieu = getLieu(request.nextUrl.searchParams.get("lieu") ?? "");
  if (!lieu) return answer(null, 404);

  const wait = limiter.hit(clientIp(request.headers));
  if (wait > 0) return answer(null, 429, { "Retry-After": String(wait) });

  try {
    return answer(await fetchGoogleRating(lieu, key));
  } catch (err) {
    console.error("[GET /api/avis-google] failed:", err instanceof Error ? err.message : err);
    return answer(null, 502);
  }
}
