import type { Metadata } from "next";
import { getLocale, getTranslations } from "next-intl/server";
import { createElement } from "react";
import { Explorer } from "@/components/explorer/Explorer";
import { KindLinks } from "@/components/guide/KindLinks";
import { getGuide } from "@/lib/data/guide";
import { addressOf, guideAnswer, type SearchParams } from "@/lib/guide/answer";
import { kindPath } from "@/lib/guide/kinds";
import { PAGE_SIZE } from "@/lib/guide/page-size";
import { canonical } from "@/lib/seo";

interface PageProps {
  readonly searchParams: SearchParams;
}

/** The page that a search engine should keep for this list: the one of the kind asked for, when it has one. */
function addressToKeep(params: URLSearchParams): string {
  const page = params.get("page");
  const filters = [...params.keys()].filter((key) => key !== "page").sort();
  if (filters.length === 0) return page ? `/explorer?page=${page}` : "/explorer";
  const genre = /^(arrondissement,)?genre(,univers)?$/.test(filters.join()) ? params.get("genre") : null;
  return (genre && kindPath(genre, params.get("arrondissement"))) || "/explorer";
}

export async function generateMetadata({ searchParams }: PageProps): Promise<Metadata> {
  const [t, locale, params] = await Promise.all([getTranslations("listing"), getLocale(), addressOf(searchParams)]);
  const count = getGuide().length;
  return {
    title: t("explorer_title", { count }),
    description: t("explorer_meta", { count }),
    ...canonical(locale, addressToKeep(params)),
  };
}

export default async function ExplorerPage({ searchParams }: PageProps) {
  const params = await addressOf(searchParams);
  return createElement(
    Explorer,
    { first: params.get("favoris") === "1" ? null : guideAnswer(params, PAGE_SIZE) },
    createElement(KindLinks),
  );
}
