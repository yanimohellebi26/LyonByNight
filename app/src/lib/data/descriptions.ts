import { readFileSync } from "fs";
import { getDataFilePath } from "@/lib/utils/data-path";

let texts: Readonly<Record<string, string>> | null = null;

/**
 * The description of a place in the language of the page. The translations
 * (data/descriptions-en.json) are filed under the French text itself: once the
 * French changes, its old translation is no longer found and the French is shown.
 */
export function descriptionIn(french: string, locale: string): { readonly text: string; readonly translated: boolean } {
  if (locale !== "en") return { text: french, translated: false };
  texts ??= JSON.parse(readFileSync(getDataFilePath("descriptions-en.json"), "utf-8")) as Record<string, string>;
  const text = Object.hasOwn(texts, french) ? texts[french] : undefined;
  return { text: text ?? french, translated: text !== undefined };
}
