import { NextResponse, type NextRequest } from "next/server";
import { underDailyCap } from "@/lib/chat/daily-cap";
import { clientIp, createRateLimiter, perDay } from "@/lib/chat/rate-limit";
import { getLieu } from "@/lib/data/guide";
import { QuotaReached, fetchGoogleRating } from "@/lib/google/rating";

const MINUTE = 60_000;
const HOUR = 60 * MINUTE;
const DAY = 24 * HOUR;

/** Google bills a rating beyond a thousand a month: thirty a day stay under it. */
const MAX_A_DAY = 30;
const limiter = createRateLimiter(
  [
    { max: 5, windowMs: MINUTE },
    { max: 15, windowMs: DAY },
  ],
  perDay(MAX_A_DAY)
);

/** After a refusal for the quota, nobody asks Google again before that time, on one instance. */
const QUOTA_PAUSE = HOUR;
let pausedUntil = 0;

/** Google's terms: no copy, neither here nor in the caches on the way. */
const answer = (data: unknown, status = 200) =>
  NextResponse.json({ success: status === 200, data }, { status, headers: { "Cache-Control": "no-store" } });

/**
 * GET /api/avis-google?lieu=<id or slug>: the rating Google Maps shows at this
 * moment. Null without GOOGLE_PLACES_API_KEY, when Google has none, and once a
 * limit is reached, ours or Google's: the page shows no rating, and no error.
 */
export async function GET(request: NextRequest) {
  const key = process.env.GOOGLE_PLACES_API_KEY?.trim();
  if (!key) return answer(null);
  const lieu = getLieu(request.nextUrl.searchParams.get("lieu") ?? "");
  if (!lieu) return answer(null, 404);

  if (Date.now() < pausedUntil || limiter.hit(clientIp(request.headers)) > 0) return answer(null);
  if (!(await underDailyCap("avis", MAX_A_DAY))) return answer(null);

  try {
    return answer(await fetchGoogleRating(lieu, key));
  } catch (err) {
    if (err instanceof QuotaReached) {
      pausedUntil = Date.now() + QUOTA_PAUSE;
      console.warn("[GET /api/avis-google] Google quota reached: no rating for an hour");
      return answer(null);
    }
    console.error("[GET /api/avis-google] failed:", err instanceof Error ? err.message : err);
    return answer(null, 502);
  }
}
