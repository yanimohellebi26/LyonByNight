import { createHash, randomBytes, timingSafeEqual } from "crypto";

/** 32 characters, without i, l, o and u, which are misread or spell words. */
const ALPHABET = "0123456789abcdefghjkmnpqrstvwxyz";
const CODE_LENGTH = 13; // 65 bits

export const CODE_PATTERN = /^[0-9a-hjkmnp-tv-z]{13}$/;

export function newCode(): string {
  // 256 is a multiple of 32: every character is as likely as the others.
  return Array.from(randomBytes(CODE_LENGTH), (byte) => ALPHABET[byte % 32]).join("");
}

/** Secret of an organiser or a participant: 192 bits, given once. */
export const newKey = (): string => randomBytes(24).toString("base64url");

/** A plain hash is enough for a random key of this length: there is nothing to guess. */
export const hashKey = (key: string): string => createHash("sha256").update(key).digest("hex");

export function keyMatches(key: string | null, hash: string): boolean {
  if (!key) return false;
  const given = Buffer.from(hashKey(key), "hex");
  const known = Buffer.from(hash, "hex");
  return given.length === known.length && timingSafeEqual(given, known);
}
