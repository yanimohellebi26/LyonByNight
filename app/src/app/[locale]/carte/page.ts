import type { Metadata } from "next";
import { getLocale, getTranslations } from "next-intl/server";
import { createElement } from "react";
import { preconnect } from "react-dom";
import { MapPage } from "@/components/map/MapPage";
import { getGuide } from "@/lib/data/guide";
import { addressOf, guideAnswer, type SearchParams } from "@/lib/guide/answer";
import { filterGuide, parseFilters } from "@/lib/guide/filters";
import { weekMinute } from "@/lib/guide/hours";
import { MAP_ROWS } from "@/lib/guide/page-size";
import { countQuarters } from "@/lib/map/quarters";
import { canonical } from "@/lib/seo";

export async function generateMetadata(): Promise<Metadata> {
  const [t, locale] = await Promise.all([getTranslations("listing"), getLocale()]);
  const count = getGuide().length;
  return { title: t("map_title", { count }), description: t("map_meta", { count }), ...canonical(locale, "/carte") };
}

export default async function CartePage({ searchParams }: { readonly searchParams: SearchParams }) {
  // The streets come from there as soon as the map is on the screen.
  preconnect("https://tiles.openfreemap.org", { crossOrigin: "anonymous" });
  const params = await addressOf(searchParams);
  params.delete("page");
  const { lieux } = filterGuide(getGuide(), parseFilters(params), weekMinute());
  return createElement(MapPage, {
    first: guideAnswer(params, MAP_ROWS),
    quarters: countQuarters(lieux.map(({ lieu }) => lieu)),
  });
}
