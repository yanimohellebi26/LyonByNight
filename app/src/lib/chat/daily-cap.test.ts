import { afterEach, describe, expect, it, vi } from "vitest";
import { createDailyCap, type CountCall } from "./daily-cap";

afterEach(() => vi.restoreAllMocks());

/** The count of the database, shared by the servers of a test. */
function sharedCount(): CountCall {
  const counts = new Map<string, number>();
  return async (service, max) => {
    const n = counts.get(service) ?? 0;
    if (n >= max) return false;
    counts.set(service, n + 1);
    return true;
  };
}

describe("the daily cap of all the servers", () => {
  it("is one for two servers, and one per service", async () => {
    const count = sharedCount();
    const [a, b] = [createDailyCap(count), createDailyCap(count)];
    expect([await a("chat", 3), await b("chat", 3), await a("chat", 3)]).toEqual([true, true, true]);
    expect([await a("chat", 3), await b("chat", 3)]).toEqual([false, false]);
    expect(await b("avis", 3)).toBe(true);
  });

  it("closes at 0 without asking", async () => {
    const count = vi.fn<CountCall>();
    expect(await createDailyCap(count)("chat", 0)).toBe(false);
    expect(count).not.toHaveBeenCalled();
  });

  it("lets the call through without a database", async () => {
    expect(await createDailyCap(null)("ticket", 1)).toBe(true);
  });

  it("lets the call through when the count fails, and leaves the database alone ten minutes", async () => {
    vi.spyOn(console, "warn").mockImplementation(() => {});
    const count = vi.fn<CountCall>().mockRejectedValueOnce(new Error("down")).mockResolvedValue(false);
    const cap = createDailyCap(count);
    expect(await cap("chat", 5, 0)).toBe(true);
    expect(await cap("chat", 5, 60_000)).toBe(true);
    expect(count).toHaveBeenCalledTimes(1);
    expect(await cap("chat", 5, 11 * 60_000)).toBe(false);
  });
});
