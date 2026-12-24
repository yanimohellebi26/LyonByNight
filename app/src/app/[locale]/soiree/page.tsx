"use client";

import { useEffect, useMemo, useState } from "react";
import { useLocale, useTranslations } from "next-intl";
import { StreetPlan } from "@/components/map/StreetPlan";
import { StepDateVibe } from "@/components/soiree/StepDateVibe";
import { StepSuggestions } from "@/components/soiree/StepSuggestions";
import { StepSharePlan } from "@/components/soiree/StepSharePlan";
import { isOnPlan } from "@/lib/geo/lyon-plan";
import { boxOfVenues } from "@/lib/geo/plan-view";
import { formatDistance, routeLength } from "@/lib/geo/route";
import { unpackPoint, type PackedPoint } from "@/lib/guide/filters";
import { lyonDate } from "@/lib/guide/hours";
import { orderEvening, startOf } from "@/lib/soiree/plan";
import type { VibeKey } from "@/lib/soiree/vibes";
import type { Evenement } from "@/types";
import type { LieuListe, LieuPoint } from "@/types/guide";

export interface SoireePlan {
  readonly date: string;
  readonly venues: readonly LieuListe[];
  readonly events: readonly Evenement[];
}

const STEPS = ["step_date", "step_suggestions", "step_share"] as const;
const today = () => lyonDate();

export default function SoireePage() {
  const t = useTranslations("soiree");
  const locale = useLocale();
  const [step, setStep] = useState(0);
  const [date, setDate] = useState(today);
  const [vibes, setVibes] = useState<VibeKey[]>([]);
  const [venues, setVenues] = useState<LieuListe[]>([]);
  const [events, setEvents] = useState<Evenement[]>([]);
  const [city, setCity] = useState<readonly LieuPoint[]>([]);
  /** The places each mood covers, lit on the plan as it is picked. */
  const [byVibe, setByVibe] = useState<ReadonlyMap<VibeKey, readonly string[]>>(new Map());
  const [activeId, setActiveId] = useState<string | null>(null);

  useEffect(() => {
    const controller = new AbortController();
    fetch("/api/soiree", { signal: controller.signal })
      .then((r) => r.json())
      .then((json) => {
        if (!json.success) return;
        setCity((json.data.points as PackedPoint[]).map(unpackPoint));
        setByVibe(new Map(Object.entries(json.data.vibes) as [VibeKey, string[]][]));
      })
      .catch(() => {}); // The plan stays without dots; the steps work without it.
    return () => controller.abort();
  }, []);

  const lit = useMemo(() => {
    const ids = new Set(vibes.flatMap((v) => byVibe.get(v) ?? []));
    return city.filter((l) => ids.has(l.id));
  }, [city, vibes, byVibe]);

  function goTo(next: number) {
    setStep(next);
    setActiveId(null);
    window.scrollTo({ top: 0 });
  }

  function restart() {
    goTo(0);
    setVibes([]);
    setVenues([]);
    setEvents([]);
    setDate(today());
  }

  function changeDate(next: string) {
    setDate(next);
    // Both were picked for the previous date.
    setEvents([]);
    setVenues([]);
  }

  function toggleVibe(vibe: VibeKey) {
    setVibes((prev) => (prev.includes(vibe) ? prev.filter((v) => v !== vibe) : [...prev, vibe]));
    // The next step suggests other venues: drop picks it would no longer show.
    setVenues([]);
  }

  const box = useMemo(
    () => (step > 0 && venues.length > 0 ? boxOfVenues(venues, { margin: 70, min: 260 }) : undefined),
    [step, venues],
  );
  const located = venues.filter((v) => isOnPlan(v.coordonnees));
  const caption =
    step === 0
      ? vibes.length > 0
        ? t("plan_lit", { count: lit.length })
        : t("plan_hint")
      : located.length > 1
        ? t("plan_route", { count: located.length, distance: formatDistance(routeLength(located), locale) })
        : t("plan_route_hint");

  return (
    <div className="flex flex-col lg:grid lg:grid-cols-[minmax(0,1fr)_minmax(24rem,46vw)]">
      <div className="px-4 pb-16 pt-8 md:px-8 md:pt-10 lg:pb-24 lg:pl-[max(2rem,calc((100vw-84rem)/2+2rem))] lg:pr-10">
        <h1 className="mb-6 text-5xl md:text-6xl">{t("title")}</h1>

        <ol className="mb-8 flex border-b border-border">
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

        {step === 0 && (
          <StepDateVibe
            date={date}
            onDateChange={changeDate}
            vibes={vibes}
            counts={city.length > 0 ? new Map([...byVibe].map(([v, list]) => [v, list.length])) : undefined}
            onToggleVibe={toggleVibe}
            onNext={() => goTo(1)}
          />
        )}
        {step === 1 && (
          <StepSuggestions
            date={date}
            vibes={vibes}
            selectedVenues={venues}
            onSelectedVenuesChange={(list) => setVenues(orderEvening(list, date, startOf(date)))}
            selectedEvents={events}
            onSelectedEventsChange={setEvents}
            onActive={setActiveId}
            onNext={() => goTo(2)}
            onBack={() => goTo(0)}
          />
        )}
        {step === 2 && (
          <StepSharePlan
            plan={{ date, venues, events }}
            onVenuesChange={setVenues}
            onRestart={restart}
            onBack={() => goTo(1)}
          />
        )}
      </div>

      {/* On a phone the finished evening opens on its route. */}
      <aside
        className={`night flex h-96 flex-col md:h-[32rem] lg:sticky lg:top-16 lg:order-none lg:h-[calc(100dvh-4rem)] ${step === 2 ? "order-first" : ""}`}
      >
        <StreetPlan
          venues={step === 0 ? lit : []}
          others={step === 0 ? city : []}
          stops={step === 0 ? [] : venues}
          route
          box={box}
          activeId={activeId}
          onActive={setActiveId}
          label={t("plan_label")}
          className="min-h-0 w-full flex-1"
        />
        <p className="border-t px-6 py-4 text-lg" aria-live="polite">
          {caption}
        </p>
      </aside>
    </div>
  );
}
