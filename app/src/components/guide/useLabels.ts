import { useLocale, useTranslations } from "next-intl";
import { formatDay } from "@/lib/calendar/paris";
import { euros } from "@/lib/guide/line";
import type { Lieu, LieuListe } from "@/types/guide";

/** The words for a place, in the language of the page. */
export function useLabels() {
  const t = useTranslations("guide");
  const tGenre = useTranslations("genres");
  const tCuisine = useTranslations("cuisine");
  const locale = useLocale();

  /** Only the cuisines worth naming have a word; the others stay out. */
  const cuisines = (lieu: Pick<Lieu, "cuisine">) =>
    lieu.cuisine.filter((c) => tCuisine.has(c as "french")).map((c) => tCuisine(c as "french"));

  return {
    genre: (id: string) => tGenre(id as "bar"),
    cuisines,
    /** "Restaurant, italien": what the place is. */
    kind: (lieu: Pick<Lieu, "univers" | "genres" | "cuisine">) =>
      [
        ...lieu.genres.slice(0, 3).map((g) => tGenre(g as "bar")),
        ...(lieu.univers === "manger" ? cuisines(lieu).slice(0, 2) : []),
      ].join(", "),
    /** The one price a line has room for; that of a pint always with the month it was read. */
    price: (lieu: Pick<LieuListe, "tarif" | "gratuit" | "tarif_min">) => {
      if (lieu.tarif?.pinte)
        return t("price_pint_read", {
          price: euros(lieu.tarif.pinte, locale),
          date: formatDay(lieu.tarif.releve_le, locale, { month: "long", year: "numeric" }),
        });
      if (lieu.gratuit) return t("free");
      return lieu.tarif_min ? t("price_from", { price: euros(lieu.tarif_min, locale) }) : null;
    },
  };
}
