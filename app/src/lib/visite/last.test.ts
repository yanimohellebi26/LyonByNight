import { describe, expect, it } from "vitest";
import { parseLast } from "./last";

const stored = (query: string, more = {}) => JSON.stringify({ query, duration: "weekend", stops: 18, ...more });

describe("the last trip", () => {
  it("comes back as it was", () => {
    expect(parseLast(stored("d=weekend&j=2027-05-08&p=Ab3_"), "2026-12-25")).toEqual({
      query: "d=weekend&j=2027-05-08&p=Ab3_",
      duration: "weekend",
      stops: 18,
    });
  });

  it("loses a date that has passed, not its stops", () => {
    expect(parseLast(stored("d=weekend&j=2026-12-20&p=Ab3_"), "2026-12-25")?.query).toBe("d=weekend&p=Ab3_");
  });

  it("is nothing when it cannot be read", () => {
    for (const bad of [null, "", "{", "[]", "null", stored("d=jour", { stops: 0 }), stored("d=jour", { duration: "an" })])
      expect(parseLast(bad, "2026-12-25")).toBeNull();
  });
});
