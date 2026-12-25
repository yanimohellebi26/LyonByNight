import { createClient } from "@supabase/supabase-js";

/** The billed services, as named in supabase/migrations/014_plafond_appels.sql */
export type BilledService = "chat" | "ticket" | "avis";

/** Asks the shared count for one more call: true when it is granted. */
export type CountCall = (service: BilledService, max: number) => Promise<boolean>;

const WAIT_MS = 1_500;
/** After a failure the database is left alone for that long, so that an outage does not slow every question. */
const PAUSE_MS = 10 * 60_000;

/**
 * The cap of the day for all the servers together. When the count cannot be
 * read (no database, migration not applied, outage) the call goes through:
 * the caps each server keeps in memory (rate-limit.ts) have already been checked.
 */
export function createDailyCap(count: CountCall | null) {
  let pausedUntil = 0;
  return async (service: BilledService, max: number, now = Date.now()): Promise<boolean> => {
    if (max <= 0) return false;
    if (!count || now < pausedUntil) return true;
    try {
      return await count(service, max);
    } catch (error) {
      pausedUntil = now + PAUSE_MS;
      console.warn("[daily-cap] shared count unavailable:", error instanceof Error ? error.message : error);
      return true;
    }
  };
}

function supabaseCount(): CountCall | null {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !key) return null;
  const db = createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } });
  return async (service, max) => {
    const { data, error } = await db
      .rpc("compter_appel", { p_service: service, p_plafond: max })
      .abortSignal(AbortSignal.timeout(WAIT_MS));
    if (error) throw new Error(`${error.code} ${error.message}`);
    return data === true;
  };
}

let cap: ReturnType<typeof createDailyCap> | null = null;

/** Counts one billed call; false once all the servers together have reached the cap of the day. */
export const underDailyCap = (service: BilledService, max: number): Promise<boolean> =>
  (cap ??= createDailyCap(supabaseCount()))(service, max);
