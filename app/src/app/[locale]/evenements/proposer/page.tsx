import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { ProposeForm } from "@/components/agenda/ProposeForm";
import { Link } from "@/i18n/navigation";
import { parisToday } from "@/lib/calendar/paris";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("propose_event");
  return { title: t("meta_title"), robots: { index: false } };
}

/** The first date allowed is today's: the page cannot be built once and for all. */
export const dynamic = "force-dynamic";

export default async function ProposerPage() {
  const t = await getTranslations("propose_event");
  return (
    <div className="mx-auto max-w-[84rem] px-4 pb-24 pt-4 md:px-8 md:pt-6">
      <Link href="/evenements" className="inline-flex min-h-11 items-center underline underline-offset-4 hover:no-underline">
        {t("back")}
      </Link>
      <div className="mt-2 lg:grid lg:grid-cols-[minmax(0,1fr)_minmax(0,1.6fr)] lg:gap-x-16">
        <div>
          <h1 className="text-5xl md:text-6xl">{t("title")}</h1>
          <p className="mb-8 mt-4 max-w-[52ch] text-lg">{t("intro")}</p>
        </div>
        <ProposeForm aujourdhui={parisToday()} />
      </div>
    </div>
  );
}
