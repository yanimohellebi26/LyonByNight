"use client";

import { useEffect } from "react";
import { useLocale, useTranslations } from "next-intl";
import { ACTION_MAIN } from "./styles";
import { forgetSortie, rememberSortie, useInBrowser, useMesSorties, type SortieLocale } from "@/hooks/useMesSorties";
import { Link } from "@/i18n/navigation";
import { formatDay } from "@/lib/calendar/paris";
import { sortiesApi } from "@/lib/sorties/client";
import { formatHour } from "@/lib/utils/event-time";

const dayOf = (s: SortieLocale) => s.date ?? s.premiere;

/** The outings kept by this browser: next ones first, then those that are over. */
export function MesSorties({ today }: { readonly today: string }) {
  const t = useTranslations("sortie");
  const locale = useLocale();
  const inBrowser = useInBrowser();
  const list = useMesSorties();
  const codes = list
    .map((s) => s.code)
    .sort()
    .join(",");

  /* Bring the list up to date once, a few at a time. */
  useEffect(() => {
    let stopped = false;
    void (async () => {
      for (const code of codes.split(",").filter(Boolean).slice(0, 20)) {
        const result = await sortiesApi.read(code);
        if (stopped) return;
        if (result.ok) rememberSortie(result.data);
        else if (result.error === "introuvable") forgetSortie(code);
        else return;
      }
    })();
    return () => {
      stopped = true;
    };
  }, [codes]);

  const next = list.filter((s) => dayOf(s) >= today).sort((a, b) => dayOf(a).localeCompare(dayOf(b)));
  const past = list.filter((s) => dayOf(s) < today).sort((a, b) => dayOf(b).localeCompare(dayOf(a)));

  const line = (s: SortieLocale, over: boolean) => {
    const day = dayOf(s);
    const when = s.date
      ? [formatDay(day, locale, { weekday: "long" }), s.heure && t("at_hour", { hour: formatHour(s.heure, locale) })]
          .filter(Boolean)
          .join(" ")
      : t("day_open");
    return (
      <li
        key={s.code}
        className="group relative grid grid-cols-[4.5rem_minmax(0,1fr)] items-center gap-4 border-b py-4 hover:bg-card sm:grid-cols-[6rem_minmax(0,1fr)_auto]"
      >
        <p className={`text-center leading-none ${over ? "text-muted-foreground" : ""}`}>
          <span className="block font-display text-6xl font-extrabold leading-[0.85]">{Number(day.slice(8))}</span>
          <span>{formatDay(day, locale, { month: "short" })}</span>
        </p>
        <div className="min-w-0">
          <h3 className="font-display text-3xl font-extrabold leading-none [overflow-wrap:anywhere]">
            <Link
              href={`/sortie/${s.code}`}
              className="decoration-signal decoration-[3px] underline-offset-4 after:absolute after:inset-0 group-hover:underline"
            >
              {s.titre}
            </Link>
          </h3>
          <p className="mt-1 first-letter:uppercase">{when}</p>
        </div>
        <p className="col-start-2 text-muted-foreground sm:col-start-3">
          {s.cle ? t("you_organise") : t("by", { name: s.organisateur })}
        </p>
      </li>
    );
  };

  return (
    <div className="mx-auto max-w-[60rem] px-4 pb-20 pt-8 md:px-8 md:pt-10">
      <div className="mb-6 flex flex-wrap items-end justify-between gap-4">
        <h1 className="text-5xl md:text-6xl">{t("mine")}</h1>
        <Link href="/sortie" className={ACTION_MAIN}>
          {t("title")}
        </Link>
      </div>
      {inBrowser && list.length === 0 && <p className="border-t border-border py-6 text-lg">{t("mine_empty")}</p>}
      {next.length > 0 && <ul className="border-t border-border">{next.map((s) => line(s, false))}</ul>}
      {past.length > 0 && (
        <>
          <h2 className="mb-3 mt-10 text-3xl">{t("mine_past")}</h2>
          <ul className="border-t">{past.map((s) => line(s, true))}</ul>
        </>
      )}
      <p className="mt-8 max-w-[62ch] text-muted-foreground">{t("mine_note")}</p>
      <p className="mt-2 max-w-[62ch] text-muted-foreground">
        {t.rich("groups_option", {
          a: (text) => (
            <Link href="/groupes" className="underline underline-offset-2">
              {text}
            </Link>
          ),
        })}
      </p>
    </div>
  );
}
