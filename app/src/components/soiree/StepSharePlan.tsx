"use client";

import { useState } from "react";
import { useLocale, useTranslations } from "next-intl";
import { ArrowUp, Check, Copy, Share2 } from "lucide-react";
import type { SoireePlan } from "@/app/[locale]/soiree/page";
import { Agenda } from "@/components/events/Agenda";
import { HoursBar } from "@/components/guide/Hours";
import { useLabels } from "@/components/guide/useLabels";
import { Button } from "@/components/ui/button";
import { Link } from "@/i18n/navigation";
import { distanceBetween, formatDistance } from "@/lib/geo/route";
import { isEve, isHoliday } from "@/lib/guide/hours";
import { hourText, startOf, timesOf } from "@/lib/soiree/plan";
import { formatHour } from "@/lib/utils/event-time";
import { placeLine } from "@/lib/guide/line";
import type { LieuListe } from "@/types/guide";

interface StepSharePlanProps {
  readonly plan: SoireePlan;
  readonly onVenuesChange: (venues: LieuListe[]) => void;
  readonly onRestart: () => void;
  readonly onBack: () => void;
}

export function StepSharePlan({ plan, onVenuesChange, onRestart, onBack }: StepSharePlanProps) {
  const t = useTranslations("soiree");
  const tEvents = useTranslations("events");
  const locale = useLocale();
  const labels = useLabels();
  const [copied, setCopied] = useState(false);

  const day = new Date(`${plan.date}T12:00:00Z`).toLocaleDateString(locale === "en" ? "en-GB" : "fr-FR", {
    weekday: "long",
    day: "numeric",
    month: "long",
    timeZone: "UTC",
  });

  /** 0 = Monday */
  const weekday = (new Date(`${plan.date}T12:00:00Z`).getUTCDay() + 6) % 7;

  const times = timesOf(plan.venues, plan.date, startOf(plan.date));
  const when = (i: number) => {
    const at = times[i];
    return at === null ? t("closed_then") : t("around", { time: formatHour(hourText(at), locale) });
  };

  function moveUp(i: number) {
    const next = [...plan.venues];
    [next[i - 1], next[i]] = [next[i], next[i - 1]];
    onVenuesChange(next);
  }

  /** The plan as plain text, for a message to friends. */
  function planText(): string {
    const venues = plan.venues.map((v, i) => `${i + 1}. ${[v.nom, when(i), placeLine(v)].filter(Boolean).join(", ")}`);
    const events = plan.events.map(
      (e) =>
        `- ${[e.titre, e.heure_debut ? formatHour(e.heure_debut, locale) : tEvents("time_unknown"), e.lieu_nom].filter(Boolean).join(", ")}`
    );
    return [
      `${t("text_title")} ${day}`,
      ...(venues.length ? ["", `${t("venues")} :`, ...venues] : []),
      ...(events.length ? ["", `${t("events")} :`, ...events] : []),
      "",
      "Lyon Night Guide",
    ].join("\n");
  }

  async function handleCopy() {
    try {
      await navigator.clipboard.writeText(planText());
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      // Clipboard API may fail in some contexts
    }
  }

  async function handleShare() {
    if (navigator.share) {
      try {
        await navigator.share({ title: t("text_title"), text: planText() });
        return;
      } catch {
        // User cancelled or share not available, fall through to copy
      }
    }
    await handleCopy();
  }

  return (
    <div className="space-y-8">
      <h2 className="text-4xl">
        {t("your_plan")}
        <span className="block font-sans text-lg font-normal first-letter:uppercase">{day}</span>
      </h2>
      {(isEve(plan.date) || isHoliday(plan.date)) && (
        <p className="border-l-4 border-signal pl-3">{t("date_doubt")}</p>
      )}

      {plan.venues.length > 0 && (
        <ol data-testid="route">
          {plan.venues.map((venue, i) => {
            const leg = i > 0 ? distanceBetween(plan.venues[i - 1], venue) : null;
            return (
              <li key={venue.id}>
                {i > 0 && (
                  <p className="ml-[1.375rem] border-l-4 border-signal py-3 pl-8 text-[0.95rem] text-muted-foreground">
                    {leg === null ? "" : formatDistance(leg, locale)}
                  </p>
                )}
                <div className="flex items-start gap-4">
                  <span
                    className="grid size-12 shrink-0 place-items-center rounded-full bg-signal text-xl font-bold text-signal-foreground"
                    aria-hidden="true"
                  >
                    {i + 1}
                  </span>
                  <div className="min-w-0 flex-1">
                    <h3 className="font-display text-4xl font-extrabold leading-none">
                      <Link
                        href={`/lieu/${venue.slug}`}
                        className="decoration-signal decoration-[3px] underline-offset-4 hover:underline"
                      >
                        {venue.nom}
                      </Link>
                    </h3>
                    <p className="mt-1 font-semibold" data-testid="stop-time">
                      {[when(i), !venue.ouvertures && t("hours_unknown")].filter(Boolean).join(", ")}
                    </p>
                    <p className="text-muted-foreground">
                      {[labels.kind(venue), placeLine(venue)].filter(Boolean).join(", ")}
                    </p>
                    {labels.price(venue) && <p>{labels.price(venue)}</p>}
                    <HoursBar lieu={venue} day={weekday} className="mt-2 max-w-56" />
                  </div>
                  {i > 0 && (
                    <button
                      type="button"
                      onClick={() => moveUp(i)}
                      aria-label={t("move_up", { name: venue.nom })}
                      title={t("move_up", { name: venue.nom })}
                      className="grid size-11 shrink-0 place-items-center rounded-sm border border-input hover:bg-secondary"
                    >
                      <ArrowUp className="size-5" aria-hidden="true" />
                    </button>
                  )}
                </div>
              </li>
            );
          })}
        </ol>
      )}
      {plan.events.length > 0 && <Agenda events={plan.events} today={plan.date} showDates={false} />}

      <div className="flex flex-wrap gap-3">
        <Button size="lg" onClick={handleShare}>
          <Share2 aria-hidden="true" />
          {t("share")}
        </Button>
        <Button size="lg" variant="outline" onClick={handleCopy}>
          {copied ? <Check aria-hidden="true" /> : <Copy aria-hidden="true" />}
          {copied ? t("copied") : t("copy_plan")}
        </Button>
        <Button size="lg" variant="ghost" onClick={onBack}>
          {t("back")}
        </Button>
        <Button size="lg" variant="ghost" onClick={onRestart}>
          {t("restart")}
        </Button>
      </div>
    </div>
  );
}
