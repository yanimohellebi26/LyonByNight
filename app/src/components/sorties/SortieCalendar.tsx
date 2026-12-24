"use client";

import { useLocale, useTranslations } from "next-intl";
import { CalendarLinks } from "@/components/events/AddToCalendar";
import { subscribeUrls } from "@/lib/calendar/ics";
import { sortieEntries } from "@/lib/sorties/calendrier";
import { decided, type SortiePublique } from "@/lib/sorties/types";
import { LINK } from "./styles";

/** Into the calendar once, when the day is settled; or by a subscription that follows the changes. */
export function SortieCalendar({ sortie, origin }: { readonly sortie: SortiePublique; readonly origin: string }) {
  const t = useTranslations("calendar");
  const locale = useLocale();
  const settled = decided(sortie).date !== null;
  const file = `${origin}/api/sorties/${sortie.code}/agenda.ics?lang=${locale}`;
  const { webcal, google } = subscribeUrls(`${file}&suivi=1`);

  return (
    <section aria-labelledby="calendar" data-testid="calendar">
      <h2 id="calendar" className="mb-3 text-3xl md:text-4xl">
        {t("title")}
      </h2>
      {settled ? (
        <div className="grid grid-cols-2 gap-2 sm:flex sm:flex-wrap">
          <CalendarLinks
            entry={sortieEntries(sortie, `${origin}/sortie/${sortie.code}`, locale)[0]}
            file={file}
            className="flex min-h-12 items-center justify-center rounded-sm border border-input px-4 text-lg font-semibold hover:bg-secondary max-sm:first:col-span-2"
          />
        </div>
      ) : (
        <p className="text-lg">{t("not_settled")}</p>
      )}
      <p className="mt-3 max-w-[60ch]">{settled ? t("follow_text") : t("follow_open_text")}</p>
      <p className="flex flex-wrap gap-x-6">
        <a href={webcal} className={LINK}>
          {t("follow_apple")}
        </a>
        <a href={google} target="_blank" rel="noopener noreferrer" className={LINK}>
          {t("follow_google")}
        </a>
      </p>
    </section>
  );
}
