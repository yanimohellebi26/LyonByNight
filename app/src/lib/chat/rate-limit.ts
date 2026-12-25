/**
 * Request limits for the assistant, which calls a billed model.
 *
 * Counters live in the memory of one server instance: they reset on a new
 * deployment and are not shared between instances. That stops one visitor or
 * a simple script from running up the bill; it is not a hard budget. That one
 * is set outside: a rule of the Vercel firewall and a quota of the provider.
 */
interface Rule {
  readonly max: number;
  readonly windowMs: number;
}

const MINUTE = 60_000;
const DAY = 24 * 60 * MINUTE;

const PER_IP: readonly Rule[] = [
  { max: 8, windowMs: MINUTE },
  { max: 60, windowMs: DAY },
];

/** All visitors together, a day, on one instance: an environment variable can change the default, 0 closes. */
export function dailyMax(value: string | undefined, byDefault: number): readonly Rule[] {
  const max = /^\d+$/.test(value?.trim() ?? "") ? Number(value) : byDefault;
  return [{ max, windowMs: DAY }];
}

/** A wait of hours comes from a limit of the day, not from questions asked too fast. */
export const isDaily = (wait: number): boolean => wait > 3600;

/** Beyond this many addresses, the idle ones are forgotten */
const MAX_TRACKED = 5_000;

export interface RateLimiter {
  /** Counts one request. Returns 0 when allowed, else the seconds to wait. */
  hit(ip: string, now?: number): number;
}

export function createRateLimiter(
  perIp: readonly Rule[] = PER_IP,
  everyone: readonly Rule[]
): RateLimiter {
  const hits = new Map<string, number[]>();
  const longest = Math.max(...perIp.map((r) => r.windowMs), ...everyone.map((r) => r.windowMs));

  function waitFor(times: readonly number[], rules: readonly Rule[], now: number): number {
    let wait = 0;
    for (const { max, windowMs } of rules) {
      if (max === 0) return windowMs / 1000;
      const recent = times.filter((t) => t > now - windowMs);
      if (recent.length >= max) wait = Math.max(wait, recent[recent.length - max] + windowMs - now);
    }
    return Math.ceil(wait / 1000);
  }

  return {
    hit(ip, now = Date.now()) {
      const recent = (key: string) => (hits.get(key) ?? []).filter((t) => t > now - longest);
      const mine = recent(`ip:${ip}`);
      const all = recent("everyone");

      const wait = Math.max(waitFor(mine, perIp, now), waitFor(all, everyone, now));
      if (wait > 0) return wait; // a refused request does not count

      hits.set(`ip:${ip}`, [...mine, now]);
      hits.set("everyone", [...all, now]);
      if (hits.size > MAX_TRACKED) {
        for (const [key, times] of hits) {
          if (times[times.length - 1] < now - MINUTE && key !== "everyone") hits.delete(key);
        }
      }
      return 0;
    },
  };
}

/** Client address as set by Vercel's proxy (a client cannot forge these headers there) */
export function clientIp(headers: Headers): string {
  return headers.get("x-real-ip") ?? headers.get("x-forwarded-for")?.split(",")[0].trim() ?? "unknown";
}
