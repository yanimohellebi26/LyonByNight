"use client";

import { useState } from "react";
import { useTranslations } from "next-intl";
import { StepDateVibe } from "@/components/soiree/StepDateVibe";
import { StepSuggestions } from "@/components/soiree/StepSuggestions";
import { StepSharePlan } from "@/components/soiree/StepSharePlan";
import type { VibeKey } from "@/lib/soiree/vibes";
import type { Lieu, Evenement } from "@/types";

export interface SoireePlan {
  readonly date: string;
  readonly venues: readonly Lieu[];
  readonly events: readonly Evenement[];
}

const STEPS = ["step_date", "step_suggestions", "step_share"] as const;
const today = () => new Date().toISOString().split("T")[0];

export default function SoireePage() {
  const t = useTranslations("soiree");
  const [step, setStep] = useState(0);
  const [date, setDate] = useState(today);
  const [vibes, setVibes] = useState<VibeKey[]>([]);
  const [venues, setVenues] = useState<Lieu[]>([]);
  const [events, setEvents] = useState<Evenement[]>([]);

  function restart() {
    setStep(0);
    setVibes([]);
    setVenues([]);
    setEvents([]);
    setDate(today());
  }

  function changeDate(next: string) {
    setDate(next);
    setEvents([]); // picked for the previous date
  }

  function toggleVibe(vibe: VibeKey) {
    setVibes((prev) => (prev.includes(vibe) ? prev.filter((v) => v !== vibe) : [...prev, vibe]));
    // The next step suggests other venues: drop picks it would no longer show.
    setVenues([]);
  }

  return (
    <div className="mx-auto max-w-[84rem] px-4 pb-24 pt-8 md:px-8 md:pt-10">
      <h1 className="mb-6 text-5xl md:text-6xl">{t("title")}</h1>

      <ol className="mb-8 flex max-w-3xl border-b-2 border-primary">
        {STEPS.map((key, i) => (
          <li
            key={key}
            aria-current={i === step ? "step" : undefined}
            className={`flex-1 border-b-4 py-2 pr-2 leading-tight ${
              i === step ? "border-signal font-semibold" : "border-transparent text-muted-foreground"
            }`}
          >
            {i + 1}. {t(key)}
          </li>
        ))}
      </ol>

      <div className="max-w-3xl">
        {step === 0 && (
          <StepDateVibe date={date} onDateChange={changeDate} vibes={vibes} onToggleVibe={toggleVibe} onNext={() => setStep(1)} />
        )}
        {step === 1 && (
          <StepSuggestions
            date={date}
            vibes={vibes}
            selectedVenues={venues}
            onSelectedVenuesChange={setVenues}
            selectedEvents={events}
            onSelectedEventsChange={setEvents}
            onNext={() => setStep(2)}
            onBack={() => setStep(0)}
          />
        )}
        {step === 2 && <StepSharePlan plan={{ date, venues, events }} onRestart={restart} onBack={() => setStep(1)} />}
      </div>
    </div>
  );
}
