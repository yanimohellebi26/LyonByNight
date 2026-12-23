"use client";

import { useState } from "react";
import { useLocale, useTranslations } from "next-intl";
import { Check, Copy, Share2 } from "lucide-react";
import type { SoireePlan } from "@/app/[locale]/soiree/page";
import { LieuRow } from "@/components/cards/LieuRow";
import { Agenda } from "@/components/events/Agenda";
import { Button } from "@/components/ui/button";
import { formatHour } from "@/lib/utils/event-time";
import { cityOf, streetOf } from "@/lib/utils/lieu-line";

interface StepSharePlanProps {
  readonly plan: SoireePlan;
  readonly onRestart: () => void;
  readonly onBack: () => void;
}

export function StepSharePlan({ plan, onRestart, onBack }: StepSharePlanProps) {
  const t = useTranslations("soiree");
  const tEvents = useTranslations("events");
  const locale = useLocale();
  const [copied, setCopied] = useState(false);

  const day = new Date(`${plan.date}T12:00:00Z`).toLocaleDateString(locale === "en" ? "en-GB" : "fr-FR", {
    weekday: "long",
    day: "numeric",
    month: "long",
    timeZone: "UTC",
  });

  /** The plan as plain text, for a message to friends. */
  function planText(): string {
    const venues = plan.venues.map(
      (v) => `- ${[v.nom, streetOf(v.adresse), cityOf(v.arrondissement)].filter(Boolean).join(", ")}`
    );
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

      {plan.venues.length > 0 && (
        <ul className="border-t-2 border-primary">
          {plan.venues.map((venue) => (
            <LieuRow key={venue.id} lieu={venue} />
          ))}
        </ul>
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
