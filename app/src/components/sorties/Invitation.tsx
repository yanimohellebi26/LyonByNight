"use client";

import { useLocale, useTranslations } from "next-intl";
import { formatDay } from "@/lib/calendar/paris";
import type { SortieLieu } from "@/lib/sorties/types";
import { formatHour } from "@/lib/utils/event-time";
import { FreeText } from "./FreeText";

interface InvitationProps {
  readonly organisateur: string;
  readonly titre: string;
  readonly mot: string;
  readonly heure: string | null;
  readonly dates: readonly string[];
  readonly lieux: readonly SortieLieu[];
  /** The settled day and place; null while they are open */
  readonly date: string | null;
  readonly lieu: SortieLieu | null;
  /** The page's title, or a plain text in the preview of the form */
  readonly as?: "h1" | "p";
}

const titleSize = (length: number) =>
  length > 60
    ? "text-4xl md:text-6xl"
    : length > 34
      ? "text-5xl md:text-7xl"
      : length > 14
        ? "text-6xl md:text-8xl"
        : "text-7xl md:text-9xl";

/** What, when, where and who asks, on the night sheet. */
export function Invitation({ organisateur, titre, mot, heure, dates, lieux, date, lieu, as: Title = "h1" }: InvitationProps) {
  const t = useTranslations("sortie");
  const locale = useLocale();
  const hour = heure ? t("at_hour", { hour: formatHour(heure, locale) }) : t("hour_to_come");
  const part = (options: Intl.DateTimeFormatOptions) => (date ? formatDay(date, locale, options) : "");

  return (
    <>
      {organisateur && <p className="mb-2 text-lg">{t("proposes", { name: organisateur })}</p>}
      <Title className={`font-display font-extrabold leading-[0.9] [overflow-wrap:anywhere] ${titleSize(titre.length)}`}>
        {titre}
      </Title>
      {date ? (
        <p className="mt-6 flex items-end gap-3" data-testid="when">
          <span className="font-display text-[6.5rem] font-extrabold leading-[0.78]">{Number(date.slice(8))}</span>
          <span className="text-xl leading-snug">
            <span className="block font-bold first-letter:uppercase">{part({ weekday: "long" })}</span>
            <span className="block">{part({ month: "long" })}</span>
            <span className="block">{hour}</span>
          </span>
        </p>
      ) : (
        dates.length > 1 && (
          <p className="mt-5 text-xl" data-testid="when">
            <span className="font-bold">{t("days_open", { count: dates.length })}</span>, {hour}
          </p>
        )
      )}
      {lieu ? (
        <p className="mt-5 text-xl" data-testid="where">
          {lieu.nom !== titre && <span className="block font-bold">{lieu.nom}</span>}
          {lieu.adresse && <span className="block">{lieu.adresse}</span>}
        </p>
      ) : (
        lieux.length > 1 && (
          <p className="mt-1 text-xl" data-testid="where">
            <span className="font-bold">{t("places_open", { count: lieux.length })}</span>
          </p>
        )
      )}
      {mot && <p className="mt-5 max-w-[55ch] whitespace-pre-line text-lg [overflow-wrap:anywhere]"><FreeText>{mot}</FreeText></p>}
    </>
  );
}
