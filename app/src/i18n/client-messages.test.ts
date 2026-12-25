import { existsSync, readFileSync, readdirSync } from "fs";
import { dirname, join, relative, resolve } from "path";
import { describe, expect, it } from "vitest";
import fr from "../../messages/fr.json";
import { EVERYWHERE } from "./client-messages";

/**
 * The browser only receives the texts its page needs. A component that asks for others would show their
 * key instead: this follows the imports of every page and compares.
 */
const SRC = resolve(import.meta.dirname, "..");
const PAGES = join(SRC, "app", "[locale]");

const files = new Map<string, { client: boolean; imports: string[]; asked: string[]; given: string[] }>();

function find(from: string, name: string): string | null {
  const base = name.startsWith("@/") ? join(SRC, name.slice(2)) : name.startsWith(".") ? join(dirname(from), name) : null;
  if (!base) return null;
  return [`${base}.tsx`, `${base}.ts`, join(base, "index.ts"), join(base, "index.tsx")].find((f) => existsSync(f)) ?? null;
}

function read(file: string) {
  let known = files.get(file);
  if (!known) {
    const code = readFileSync(file, "utf-8").replace(/\/\*[\s\S]*?\*\//g, "");
    const names = [
      ...code.matchAll(/^(?:import|export)\s+(?!type\b)[^;]*?from\s+"([^"]+)"/gm),
      ...code.matchAll(/import\(\s*"([^"]+)"\s*\)/g),
    ].map((m) => m[1]);
    known = {
      client: /^\s*(?:\/\/.*\n\s*)*"use client"/.test(code),
      imports: names.flatMap((n) => find(file, n) ?? []),
      asked: [...code.matchAll(/useTranslations\("([^"]+)"\)/g)].map((m) => m[1].split(".")[0]),
      given: [...code.matchAll(/<PageMessages\s+names=\{\[([^\]]*)\]\}/g)].flatMap((m) =>
        [...m[1].matchAll(/"([^"]+)"/g)].map((n) => n[1]),
      ),
    };
    files.set(file, known);
  }
  return known;
}

/** The texts asked for in the browser by a file of the site and all it imports. */
function askedInBrowser(entry: string): Map<string, string> {
  const asked = new Map<string, string>();
  const seen = new Set<string>();
  const visit = (file: string, inBrowser: boolean) => {
    const { client, imports, asked: here } = read(file);
    const browser = inBrowser || client;
    const key = `${browser}:${file}`;
    if (seen.has(key)) return;
    seen.add(key);
    if (browser) for (const name of here) asked.set(name, relative(SRC, file));
    for (const next of imports) visit(next, browser);
  };
  visit(entry, false);
  return asked;
}

const entries = readdirSync(PAGES, { recursive: true, encoding: "utf-8" })
  .filter((f) => /(^|\/)(page|error|not-found|layout)\.tsx?$/.test(f))
  .map((f) => join(PAGES, f));

/** The texts a page receives: those of every page, and those its own files or the layouts above it add. */
function given(entry: string): Set<string> {
  const all = new Set<string>(EVERYWHERE);
  read(entry).given.forEach((n) => all.add(n));
  for (let dir = dirname(entry); dir.startsWith(PAGES); dir = dirname(dir)) {
    const layout = join(dir, "layout.tsx");
    if (existsSync(layout)) read(layout).given.forEach((n) => all.add(n));
  }
  return all;
}

describe("the texts sent to the browser", () => {
  it("finds the pages", () => {
    expect(entries.length).toBeGreaterThan(20);
    expect(askedInBrowser(join(PAGES, "layout.tsx")).has("nav")).toBe(true);
  });

  it.each(entries.map((e) => [relative(PAGES, e), e]))("%s has all those it asks for", (_, entry) => {
    const sent = given(entry);
    const missing = [...askedInBrowser(entry)].filter(([name]) => !sent.has(name)).map(([name, file]) => `${name} (${file})`);
    // Thrown rather than compared: the names are not cut in the report.
    if (missing.length > 0) throw new Error(`to add with <PageMessages>: ${missing.join(", ")}`);
  });

  it("only names texts that exist", () => {
    const names = new Set([...EVERYWHERE, ...entries.flatMap((e) => read(e).given)]);
    expect([...names].filter((n) => !(n in fr))).toEqual([]);
  });
});
