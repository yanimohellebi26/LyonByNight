import { useLocale, useTranslations } from "next-intl";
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
    /** The one price a line has room for, said to be indicative when it is. */
    price: (lieu: Pick<LieuListe, "prix" | "gratuit" | "tarif_min" | "non_verifie">) => {
      const { pinte, cocktail } = lieu.prix;
      const drink = pinte
        ? t("price_pint", { price: euros(pinte, locale) })
        : cocktail
          ? t("price_cocktail", { price: euros(cocktail, locale) })
          : null;
      if (drink) return lieu.non_verifie.includes("prix") ? `${drink} (${t("indicative")})` : drink;
      if (lieu.gratuit) return t("free");
      return lieu.tarif_min ? t("price_from", { price: euros(lieu.tarif_min, locale) }) : null;
    },
  };
}
