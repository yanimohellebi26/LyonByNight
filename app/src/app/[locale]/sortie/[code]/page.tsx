import type { Metadata } from "next";
import { getLocale, getTranslations } from "next-intl/server";
import { headers } from "next/headers";
import { notFound } from "next/navigation";
import { SortieView } from "@/components/sorties/SortieView";
import { longDay, parisToday } from "@/lib/calendar/paris";
import { siteOrigin } from "@/lib/site";
import { isPublicPlace, publicTitle } from "@/lib/sorties/apercu";
import { loadSortie } from "@/lib/sorties/page";
import { decided } from "@/lib/sorties/types";
import { formatHour } from "@/lib/utils/event-time";

export const dynamic = "force-dynamic";

interface PageProps {
  params: Promise<{ code: string }>;
}

/** The preview seen in the messaging app: what, when and who asks, never who comes nor where someone lives. */
export async function generateMetadata({ params }: PageProps): Promise<Metadata> {
  const sortie = await loadSortie((await params).code);
  const t = await getTranslations("sortie");
  const robots = { index: false, follow: false };
  if (!sortie) return { title: t("gone_title"), robots };
  const locale = await getLocale();
  const { date, lieu } = decided(sortie);
  const title = publicTitle(sortie) ?? t(sortie.formule ? `formules.${sortie.formule}` : "untitled");
  const description = [
    t("proposes", { name: sortie.organisateur }),
    date ? longDay(date, locale) : t("days_open", { count: sortie.dates.length }),
    sortie.heure && formatHour(sortie.heure, locale),
    lieu && (isPublicPlace(lieu) ? lieu.nom : t("address_on_page")),
  ]
    .filter(Boolean)
    .join(", ");
  return {
    title: `${title}, Lyon Night Guide`,
    description,
    robots,
    openGraph: { title, description, type: "website", siteName: "Lyon Night Guide" },
    twitter: { card: "summary_large_image" },
  };
}

export default async function SortieLienPage({ params }: PageProps) {
  const sortie = await loadSortie((await params).code);
  if (!sortie) notFound();
  return <SortieView initial={sortie} today={parisToday()} origin={siteOrigin({ headers: await headers() })} />;
}
