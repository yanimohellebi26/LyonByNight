/**
 * Free text typed by strangers. Calendars and messaging apps turn addresses
 * into links on their own: they are refused, except in a message or a note,
 * where those of liens.ts pass.
 */
const LINK = new RegExp(
  [
    String.raw`[a-z][a-z0-9+.-]*:\/\/`,
    String.raw`\bwww\.`,
    String.raw`\b(?:mailto|javascript|data|tel):`,
    // Endings that are not French or English words, so "viens.on y va" stays allowed
    String.raw`[\p{L}\d-]+\.(?:com|fr|net|org|io|app|gg|ly|eu|info|xyz|shop|online|site|link|ru|cn|tk|top|biz|live|club|dev)(?![\p{L}\d])`,
    String.raw`[\p{L}\d-]+\.[a-z]{2,}\/\S`,
  ].join("|"),
  "iu"
);

export const hasLink = (text: string): boolean => LINK.test(text);

/** An email address or a phone number: a first name never needs one. */
export const hasContact = (text: string): boolean => text.includes("@") || (text.match(/\d/g)?.length ?? 0) >= 6;

/** One line: no control, invisible or direction-changing character, single spaces. */
export function cleanLine(text: string): string {
  return text
    .normalize("NFC")
    .replace(/[\p{Cc}\p{Zl}\p{Zp}]/gu, " ")
    .replace(/[\u00ad\u061c\u115f\u1160\u200b\u200e\u200f\u202a-\u202e\u2060-\u206f\u3164\ufeff\uffa0]/g, "")
    // Stacks of accents that spill over the neighbouring lines
    .replace(/(\p{M}{3})\p{M}+/gu, "$1")
    .replace(/\s+/g, " ")
    .trim();
}

/** Same, but keeps up to three line breaks. */
export function cleanText(text: string): string {
  return text
    .split(/\r\n?|\n/)
    .map(cleanLine)
    .filter(Boolean)
    .reduce((all, line, i) => all + (i === 0 ? "" : i <= 3 ? "\n" : " ") + line, "");
}
