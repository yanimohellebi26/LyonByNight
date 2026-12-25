import type { Metadata } from "next";
import { getLocale, getTranslations } from "next-intl/server";
import { createElement } from "react";
import { Compare } from "@/components/compare/Compare";
import { getLieu } from "@/lib/data/guide";
import { addressOf, guideAnswer, type SearchParams } from "@/lib/guide/answer";
import { MAX, OFFERED, askFor } from "@/lib/guide/compare";
import { canonical } from "@/lib/seo";

interface PageProps {
  readonly searchParams: SearchParams;
}

const namedIn = (params: URLSearchParams) =>
  (params.get("ids") ?? "")
    .split(",")
    .slice(0, MAX)
    .flatMap((id) => {
      const lieu = getLieu(id);
      return lieu ? [[id, lieu] as const] : [];
    });

export async function generateMetadata({ searchParams }: PageProps): Promise<Metadata> {
  const [t, locale, params] = await Promise.all([getTranslations("listing"), getLocale(), addressOf(searchParams)]);
  const names = namedIn(params).map(([, l]) => l.nom);
  return {
    title: names.length > 1 ? t("compare_title_names", { names: names.join(", ") }) : t("compare_title"),
    description: t("compare_meta"),
    ...canonical(locale, "/comparer"),
  };
}

export default async function ComparerPage({ searchParams }: PageProps) {
  const named = namedIn(await addressOf(searchParams));
  const asked = askFor("", named[0]?.[1]);
  return createElement(Compare, {
    named,
    first: { asked, lieux: guideAnswer(new URLSearchParams(asked), OFFERED + MAX).data },
  });
}
