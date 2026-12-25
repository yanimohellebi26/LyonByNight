import type { SortieLieu, SortiePublique } from "./types";

/**
 * What may leave the page: the preview of the link, its title, its image and
 * the message sent with it travel to every discussion where the link goes.
 */

/** A venue of the guide or of the agenda. A place typed by hand may be someone's home. */
export const isPublicPlace = (lieu: Pick<SortieLieu, "id" | "slug">): boolean =>
  lieu.slug !== null || lieu.id.startsWith("ev:");

const STREET =
  /(?<![\p{L}\d])\d{1,4}\s*(?:bis|ter|[a-d])?\s*,?\s+(?:rue|avenue|av|bd|boulevard|place|cours|quai|chemin|impasse|all[ée]e|mont[ée]e|route|passage|square|grande|esplanade|street|road)(?!\p{L})/iu;
const DOOR_CODE = /(?<!dress\s)(?<!\p{L})(?:digi)?codes?(?!\p{L})[^\n,;]{0,20}?(?<![\p{L}\d])(?=[\p{L}*#]*\d)[\p{L}\d*#]{4,}/iu;

/** A street with its number, or the code of a door. */
export const hasAddress = (text: string): boolean => STREET.test(text) || DOOR_CODE.test(text);

/** The name of the outing as others may see it, or null when it says where someone lives. */
export function publicTitle({ titre, lieux }: Pick<SortiePublique, "titre" | "lieux">): string | null {
  const title = titre.toLowerCase();
  const told = lieux.some((lieu) => {
    if (isPublicPlace(lieu)) return false;
    const name = lieu.nom.toLowerCase();
    // "Chez Karim" may be in a title someone wrote; "Résidence Allix, bât. C" may not.
    return title === name || (/[\d,]/.test(name) && title.includes(name));
  });
  return told || hasAddress(titre) ? null : titre;
}
