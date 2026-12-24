import { NextResponse } from "next/server";
import { clientIp, createRateLimiter } from "@/lib/chat/rate-limit";
import { ERREURS, SortieError } from "./erreurs";
import { LIMITS } from "./types";

const MINUTE = 60_000;
const HOUR = 60 * MINUTE;
const DAY = 24 * HOUR;

/**
 * Per address, in the memory of one server. Wide enough for a university
 * residence behind one address; the database holds the caps that must not give way.
 */
const limiters = {
  create: createRateLimiter([{ max: 15, windowMs: HOUR }, { max: 40, windowMs: DAY }], [{ max: 1_000, windowMs: DAY }]),
  write: createRateLimiter([{ max: 60, windowMs: 5 * MINUTE }, { max: 600, windowMs: DAY }], [{ max: 5_000, windowMs: DAY }]),
  read: createRateLimiter([{ max: 300, windowMs: 5 * MINUTE }], [{ max: 5_000, windowMs: 5 * MINUTE }]),
};

export function limit(request: Request, kind: keyof typeof limiters): void {
  // The end-to-end tests all come from one address.
  if (process.env.SORTIES_STOCKAGE === "memoire" && process.env.SORTIES_SANS_LIMITE === "1") return;
  const wait = limiters[kind].hit(clientIp(request.headers));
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
