import { describe, expect, it } from "vitest";
import { limit } from "./http";
import { nextReading } from "./rythme";
import { LIMITS } from "./types";

const from = (ip: string) => new Request("https://exemple.test", { headers: { "x-real-ip": ip } });
const MINUTES = 60_000;

describe("reading an outing again and again", () => {
  it("slows down when nothing has changed for two minutes", () => {
    expect(nextReading(0, 1 * MINUTES)).toBe(10_000);
    expect(nextReading(0, 3 * MINUTES)).toBe(30_000);
  });

  it("lets a whole party read from the same wifi, and stops one address that never does", () => {
    const readings = (5 * MINUTES) / nextReading(0, 1);
    for (let i = 0; i < LIMITS.participants * readings; i++) limit(from("10.0.0.1"), "read", "fete");
    expect(() => limit(from("10.0.0.1"), "read", "fete")).toThrow("trop");
    // Another outing, or another address, is not held back.
    expect(() => limit(from("10.0.0.1"), "read", "autre")).not.toThrow();
    expect(() => limit(from("10.0.0.2"), "read", "fete")).not.toThrow();
    expect(() => {
      for (let i = 0; i < 3_000; i++) limit(from("10.0.0.3"), "read", `code${i}`);
      limit(from("10.0.0.3"), "read", "encore");
    }).toThrow("trop");
  });
});
