import { NextResponse } from "next/server";
import { clientIp, createRateLimiter, dailyMax, perDay } from "@/lib/chat/rate-limit";
import { ERREURS, SortieError } from "./erreurs";
import { LIMITS } from "./types";

const MINUTE = 60_000;
const HOUR = 60 * MINUTE;
const DAY = 24 * HOUR;

/** Receipts read a day, all visitors together */
export const TICKETS_A_DAY = dailyMax(process.env.TICKETS_MAX_PAR_JOUR, 40);

/**
 * Per address, in the memory of one server. Wide enough for a university
 * residence behind one address; the database holds the caps that must not give way.
 */
const limiters = {
  create: createRateLimiter([{ max: 15, windowMs: HOUR }, { max: 40, windowMs: DAY }], [{ max: 1_000, windowMs: DAY }]),
  write: createRateLimiter([{ max: 60, windowMs: 5 * MINUTE }, { max: 600, windowMs: DAY }], [{ max: 5_000, windowMs: DAY }]),
  /** Each one costs a call to the model: TICKETS_A_DAY for all visitors, here on one instance */
  scan: createRateLimiter([{ max: 6, windowMs: 10 * MINUTE }, { max: 20, windowMs: DAY }], perDay(TICKETS_A_DAY)),
  /** All the outings read from one address, then all visitors on one instance */
  read: createRateLimiter([{ max: 3_000, windowMs: 5 * MINUTE }], [{ max: 20_000, windowMs: 5 * MINUTE }]),
};
/** One outing read from one address: a party of LIMITS.participants on the same wifi, a page open each */
const oneOuting = createRateLimiter([{ max: 1_800, windowMs: 5 * MINUTE }], [{ max: 20_000, windowMs: 5 * MINUTE }]);

/** With `code`, the readings of that outing are counted apart. */
export function limit(request: Request, kind: keyof typeof limiters, code?: string): void {
  // The end-to-end tests all come from one address.
  if (process.env.SORTIES_STOCKAGE === "memoire" && process.env.SORTIES_SANS_LIMITE === "1") return;
  const ip = clientIp(request.headers);
  const wait = (code && oneOuting.hit(`${code} ${ip}`)) || limiters[kind].hit(ip);
  if (wait > 0) throw new SortieError("trop", wait);
}

/** The body as JSON, refused before being parsed when it is too long. */
export async function readBody(request: Request): Promise<unknown> {
  if (Number(request.headers.get("content-length") ?? 0) > LIMITS.corps) throw new SortieError("trop_long");
  const text = await request.text();
  if (text.length > LIMITS.corps) throw new SortieError("trop_long");
  try {
    return JSON.parse(text);
  } catch {
    throw new SortieError("invalide");
  }
}

const PHOTO_BYTES = 3_000_000;

/** The photo of a receipt: the page makes it a small JPEG before sending it. */
export async function readPhoto(request: Request): Promise<Uint8Array> {
  if (request.headers.get("content-type") !== "image/jpeg") throw new SortieError("invalide");
  if (Number(request.headers.get("content-length") ?? 0) > PHOTO_BYTES) throw new SortieError("trop_long");
  const bytes = new Uint8Array(await request.arrayBuffer());
  if (bytes.length > PHOTO_BYTES) throw new SortieError("trop_long");
  if (bytes[0] !== 0xff || bytes[1] !== 0xd8) throw new SortieError("invalide");
  return bytes;
}

/** The key travels in a header: an address ends up in logs and histories. */
export function readKey(request: Request): string | null {
  return request.headers.get("authorization")?.match(/^Bearer ([\w-]{20,64})$/)?.[1] ?? null;
}

const HEADERS = { "Cache-Control": "private, no-store", "X-Robots-Tag": "noindex" };

/** Runs a route and turns the refusals into `{ success: false, error: code }`. */
export async function respond(run: () => Promise<unknown>, status = 200): Promise<Response> {
  try {
    return NextResponse.json({ success: true, data: (await run()) ?? null }, { status, headers: HEADERS });
  } catch (error) {
    const known = error instanceof SortieError ? error : new SortieError("indisponible");
    if (known !== error) console.error("[sorties]", error);
    return NextResponse.json(
      { success: false, error: known.code },
      {
        status: ERREURS[known.code],
        headers: { ...HEADERS, ...(known.retryAfter && { "Retry-After": String(known.retryAfter) }) },
      }
    );
  }
}
