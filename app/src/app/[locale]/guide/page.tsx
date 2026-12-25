import type { Metadata } from "next";
import { getLocale, getTranslations } from "next-intl/server";
import { KindChip } from "@/components/guide/KindLinks";
import { getGuide } from "@/lib/data/guide";
import { GENRES } from "@/lib/guide/genres";
import { kinds } from "@/lib/guide/kinds";
import { canonical } from "@/lib/seo";
import { UNIVERS } from "@/types/guide";

export async function generateMetadata(): Promise<Metadata> {
  const [t, locale] = await Promise.all([getTranslations("listing"), getLocale()]);
  return {
    title: `${t("index_title")} | Lyon Night Guide`,
    description: t("index_meta", { count: getGuide().length }),
    ...canonical(locale, "/guide"),
  };
}

/** Every page of a kind of place, by part of the guide. */
export default async function KindsPage() {
  const [t, tUnivers] = await Promise.all([getTranslations("listing"), getTranslations("univers")]);
  const named = new Set<string>();
  const parts = UNIVERS.map((univers) => ({
    univers,
    // A kind offered in two parts is listed in the first.
    list: GENRES[univers].flatMap((genre) => {
      const kind = kinds().get(genre);
      if (!kind || named.has(genre)) return [];
      named.add(genre);
      return [kind];
    }),
  })).filter(({ list }) => list.length > 0);

  return (
    <div className="mx-auto max-w-[84rem] px-4 pb-24 pt-8 md:px-8 md:pt-10">
      <h1 className="text-5xl md:text-6xl">{t("index_title")}</h1>
      <p className="mt-4 max-w-[60ch] text-lg">{t("index_meta", { count: getGuide().length })}</p>
      {parts.map(({ univers, list }) => (
        <section key={univers} className="mt-10 border-t border-border pt-5">
          <h2 className="mb-4 text-3xl">{tUnivers(univers)}</h2>
          <ul className="flex flex-wrap gap-2">
            {list.map(({ genre, total }) => (
              <KindChip key={genre} href={`/guide/${genre}`} count={total}>
                {t(`kinds.${genre}` as "kinds.bar")}
              </KindChip>
            ))}
          </ul>
        </section>
      ))}
    </div>
  );
}
