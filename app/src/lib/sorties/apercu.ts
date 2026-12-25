import { decided, type SortieLieu, type SortiePublique } from "./types";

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

/** Whether there is a choice to announce, and not only a day proposed from the start. */
export const isSettled = (sortie: SortiePublique): boolean =>
  sortie.dateRetenue !== null || (sortie.dates.length === 1 && sortie.lieuRetenu !== null);

interface Words {
  (key: "message" | "message_decided" | "message_accounts" | "message_address" | "message_place_open", values?: Record<string, string>): string;
}

/**
 * The sentence sent with the link: a question while the day is open, the
 * decision once it is taken, the accounts afterwards. `title` is the public one.
 */
export function messageOf(sortie: SortiePublique, { title, when }: { title: string; when: string }, t: Words): string {
  if (sortie.passee) return t("message_accounts", { title });
  if (!isSettled(sortie)) return t("message", { name: sortie.organisateur, title, when });
  const { lieu } = decided(sortie);
  const named = lieu && isPublicPlace(lieu) && lieu.nom !== title ? `, ${lieu.nom}` : "";
  return [
    t("message_decided", { title, when: when + named }),
    lieu && !isPublicPlace(lieu) && t("message_address"),
    !lieu && sortie.lieux.length > 1 && t("message_place_open"),
  ]
    .filter(Boolean)
    .join(" ");
}
