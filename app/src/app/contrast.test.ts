import { readFileSync } from "fs";
import { join } from "path";
import { describe, expect, it } from "vitest";

const css = readFileSync(join(process.cwd(), "src/app/globals.css"), "utf-8");

function tokens(selector: string): Record<string, string> {
  const block = css.slice(css.indexOf(`\n${selector} {`));
  const body = block.slice(0, block.indexOf("}"));
  return Object.fromEntries([...body.matchAll(/--([\w-]+):\s*(#[0-9A-Fa-f]{6})/g)].map((m) => [m[1], m[2]]));
}

function luminance(hex: string): number {
  const [r, g, b] = [1, 3, 5].map((i) => {
    const c = parseInt(hex.slice(i, i + 2), 16) / 255;
    return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

function contrast(a: string, b: string): number {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
}

/** Text colour on ground: WCAG AA asks for 4.5. */
const TEXT = [
  ["foreground", "background"],
  ["foreground", "card"],
  ["foreground", "secondary"],
  ["muted-foreground", "background"],
  ["muted-foreground", "card"],
  ["muted-foreground", "secondary"],
  ["primary", "background"],
  ["primary-foreground", "primary"],
  ["signal-foreground", "signal"],
  ["destructive", "background"],
  ["destructive", "card"],
] as const;

/** Field borders, rivers and venue dots: 3 is enough for what is not text. */
const GRAPHICS = [
  ["input", "background"],
  ["plan-water", "background"],
  ["ring", "background"],
] as const;

/** Red dots on the solid blue sheet; on white paper they come with a name or a list. */
const NIGHT_GRAPHICS = [
  ["signal", "background"],
  ["signal", "plan-land"],
] as const;

for (const [name, selector] of [
  ["day", ":root"],
  ["night", ".dark"],
  ["night sheet, day", ".night"],
  ["night sheet, night", ".dark .night"],
] as const) {
  describe(`${name} theme contrast`, () => {
    const c = tokens(selector);
    for (const [fg, bg] of TEXT) {
      it(`${fg} on ${bg} is readable (AA)`, () => {
        expect(contrast(c[fg], c[bg])).toBeGreaterThanOrEqual(4.5);
      });
    }
    for (const [fg, bg] of selector.includes(".night") ? [...GRAPHICS, ...NIGHT_GRAPHICS] : GRAPHICS) {
      it(`${fg} stands out from ${bg}`, () => {
        expect(contrast(c[fg], c[bg])).toBeGreaterThanOrEqual(3);
      });
    }
  });
}
