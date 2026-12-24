"use client";

import { useEffect, useMemo, useState } from "react";
import { useLocale, useTranslations } from "next-intl";
import { Plus, Search } from "lucide-react";
import { Link } from "@/i18n/navigation";
import { useAuth } from "@/components/auth/AuthProvider";
import { LieuRowSkeletons } from "@/components/cards/LieuRow";
import { DayProgramme } from "@/components/events/DayProgramme";
import { NightStrip } from "@/components/events/NightStrip";
import { useDebounce } from "@/hooks/useDebounce";
import { toAgenda } from "@/lib/utils/event-time";
import { translateEvent } from "@/lib/utils/translations";
import type { Evenement } from "@/types";

const EVENT_TYPES = [
  ["all", "type_all"],
  ["concert", "type_concert"],
  ["dj_set", "type_dj_set"],
  ["soiree_theme", "type_soiree"],
  ["quiz", "type_quiz"],
  ["cultural", "type_cultural"],
  ["student", "type_student"],
  ["erasmus", "type_erasmus"],
  ["scientific", "type_scientific"],
  ["theater", "type_theater"],
  ["festival", "type_festival"],
  ["expo", "type_expo"],
  ["workshop", "type_workshop"],
  ["sport", "type_sport"],
  ["autre", "type_other"],
] as const;

/** Value for the API, label, and days covered: /api/events counts today and the 7 or 30 next. */
const PERIODS = [
  ["tonight", "today", 1],
  ["week", "this_week", 8],
  ["month", "this_month", 31],
] as const;

const FIELD = "h-11 rounded-sm border border-input bg-card px-3 text-base";

export default function EvenementsPage() {
  const t = useTranslations("events");
  const tCreate = useTranslations("create_event");
  const tCommon = useTranslations("common");
  const locale = useLocale();
  const { user } = useAuth();

  const [events, setEvents] = useState<Evenement[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(false);
  const [period, setPeriod] = useState("week");
  const [typeFilter, setTypeFilter] = useState("all");
  const [searchQuery, setSearchQuery] = useState("");
  const [fetchKey, setFetchKey] = useState(0);
  const debouncedSearch = useDebounce(searchQuery, 300);
  const [today] = useState(() => new Date().toISOString().slice(0, 10));

  useEffect(() => {
    const controller = new AbortController();

    async function load() {
      setLoading(true);
      setError(false);
      const params = new URLSearchParams({ period });
      if (typeFilter !== "all") params.set("type", typeFilter);
      if (debouncedSearch) params.set("q", debouncedSearch);
      try {
        const res = await fetch(`/api/events?${params}`, { signal: controller.signal });
        const json = await res.json();
        if (!json.success) throw new Error("api");
        setEvents((json.data as Evenement[]).map((e) => translateEvent(e, locale)));
        setLoading(false);
      } catch {
        if (controller.signal.aborted) return;
        setError(true);
        setLoading(false);
      }
    }

    void load();
    return () => controller.abort();
  }, [period, typeFilter, locale, debouncedSearch, fetchKey]);

  const agenda = useMemo(() => toAgenda(events), [events]);
  const counts = useMemo(() => {
    const byDay = new Map<string, number>();
    for (const { date } of events) byDay.set(date, (byDay.get(date) ?? 0) + 1);
    return byDay;
  }, [events]);
  const days = PERIODS.find(([value]) => value === period)?.[2] ?? 8;
  const tomorrow = new Date(Date.parse(today) + 86_400_000).toISOString().slice(0, 10);

  return (
    <div className="pb-24">
      <header className="night">
        <div className="mx-auto max-w-[84rem] px-4 pb-6 pt-8 md:px-8 md:pt-10">
          <div className="mb-6 flex flex-wrap items-end justify-between gap-4">
            <h1 className="text-5xl md:text-6xl">{t("page_title")}</h1>
            <div className="flex w-full flex-wrap gap-2 sm:w-auto">
              {user && (
                <Link
                  href="/evenements/creer"
                  className="flex min-h-11 items-center gap-2 rounded-sm bg-primary px-4 font-semibold text-primary-foreground"
                >
                  <Plus className="size-4" aria-hidden="true" />
                  {tCreate("cta")}
                </Link>
              )}
              <div role="group" aria-label={t("period")} className="flex w-full border border-input sm:w-auto">
                {PERIODS.map(([value, key]) => (
                  <button
                    key={value}
                    type="button"
                    aria-pressed={period === value}
                    onClick={() => setPeriod(value)}
                    className={`h-[2.65rem] flex-1 whitespace-nowrap px-3 text-base sm:px-4 ${
                      period === value ? "bg-signal font-semibold text-signal-foreground" : "hover:bg-secondary"
                    }`}
                  >
                    {t(key)}
                  </button>
                ))}
              </div>
            </div>
          </div>
          {days > 1 && <NightStrip from={today} days={days} counts={counts} />}
        </div>
      </header>

      <div className="mx-auto max-w-[84rem] px-4 pt-6 md:px-8">
        <div className="mb-6 flex flex-wrap items-center gap-2">
          <p className="mr-auto w-full font-semibold sm:w-auto" aria-live="polite">
            {loading ? tCommon("loading") : !error && t("event_count", { count: events.length })}
          </p>
          <select
            aria-label={t("type_label")}
            value={typeFilter}
            onChange={(e) => setTypeFilter(e.target.value)}
            className={`${FIELD} pr-1`}
          >
            {EVENT_TYPES.map(([value, key]) => (
              <option key={value} value={value}>
                {t(key)}
              </option>
            ))}
          </select>
          <div className="relative min-w-40 flex-1 sm:max-w-72">
            <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
            <input
              type="search"
              aria-label={t("search_events")}
              placeholder={t("search_events")}
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className={`${FIELD} w-full pl-9 placeholder:text-muted-foreground`}
            />
          </div>
        </div>

        {loading && events.length === 0 ? (
          <LieuRowSkeletons count={8} />
        ) : error ? (
          <div role="alert" className="border-t-2 border-primary py-8">
            <p className="mb-3">{t("error_loading")}</p>
            <button
              type="button"
              onClick={() => setFetchKey((k) => k + 1)}
              className="min-h-11 rounded-sm bg-primary px-4 font-semibold text-primary-foreground"
            >
              {t("retry")}
            </button>
          </div>
        ) : events.length === 0 ? (
          <div className="border-t-2 border-primary py-8">
            <p className="mb-3">{t("no_events")}</p>
            <button
              type="button"
              onClick={() => {
                setPeriod("month");
                setTypeFilter("all");
                setSearchQuery("");
              }}
              className="min-h-11 rounded-sm border border-input px-4 font-semibold hover:bg-secondary"
            >
              {t("see_all_month")}
            </button>
          </div>
        ) : (
          <div className={`transition-opacity ${loading ? "opacity-50" : ""}`}>
            {agenda.map((day) => (
              <DayProgramme
                key={day.date}
                day={day}
                near={day.date === today ? t("today") : day.date === tomorrow ? t("tomorrow") : null}
              />
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
