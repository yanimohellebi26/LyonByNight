import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { MesSorties } from "@/components/sorties/MesSorties";
import { parisToday } from "@/lib/calendar/paris";

export const dynamic = "force-dynamic"; // the day changes

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("sortie");
  return { title: `${t("mine")}, Lyon Night Guide`, robots: { index: false } };
}

export default function MesSortiesPage() {
  return <MesSorties today={parisToday()} />;
}
