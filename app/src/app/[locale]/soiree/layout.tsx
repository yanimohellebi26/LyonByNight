import type { Metadata } from "next";
import { getLocale, getTranslations } from "next-intl/server";
import { PageMessages } from "@/i18n/PageMessages";
import { canonical } from "@/lib/seo";

/** The page is drawn in the browser: its title is given here. */
export async function generateMetadata(): Promise<Metadata> {
  const [t, locale] = await Promise.all([getTranslations("listing"), getLocale()]);
  return { title: t("evening_title"), description: t("evening_meta"), ...canonical(locale, "/soiree") };
}

export default function EveningLayout({ children }: { readonly children: React.ReactNode }) {
  return <PageMessages names={["soiree", "events", "agenda", "calendar"]}>{children}</PageMessages>;
}
