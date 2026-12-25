"use client";

import { useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";
import { flushSync } from "react-dom";
import { useLocale, useTranslations } from "next-intl";
import { CalendarPlus, Check, Copy, History, MapPinned, Play, Plus, Printer, RefreshCw, Share2, Shuffle } from "lucide-react";
import { StreetPlan } from "@/components/map/StreetPlan";
import { Button } from "@/components/ui/button";
import { useWeekMinute } from "@/hooks/useWeekMinute";
import { usePathname } from "@/i18n/navigation";
import { boxOfVenues } from "@/lib/geo/plan-view";
import { formatDistance } from "@/lib/geo/route";
import { clock, euros } from "@/lib/guide/line";
import { DEFAULTS, encodeTrip, type Trip } from "@/lib/visite/address";
import { keepTrip, parseLast, readLast } from "@/lib/visite/last";
import { addDays } from "@/lib/visite/calendar";
import { dayCalendar, mapsRoute } from "@/lib/visite/export";
import { alternatives, generateTrip, reorderDay } from "@/lib/visite/generate";
import { PhotoBand } from "@/components/shared/PhotoBand";
import type { PlacePhoto } from "@/types/guide";
import { highlightsDuring, type Highlight } from "@/lib/visite/highlights";
import { progressOf, type Progress } from "@/lib/visite/now";
import { dayContext, scheduleDay, totalsOf } from "@/lib/visite/schedule";
import type { Choices, Place, Stop, TimedStop } from "@/lib/visite/types";
import type { Coordonnees } from "@/types";
import { Outings } from "./Outings";
import { dayLabel, dayZones, priceText, scrollBehavior, span } from "./format";
import { NowBar } from "./NowBar";
import { Picker } from "./Picker";
import { PresetList, type PresetTrip } from "./PresetList";
import { PrintSheets } from "./PrintSheets";
import { TripChoices } from "./TripChoices";
import { TripStep } from "./TripStep";
import { useReorder } from "./useReorder";
import { useTripPlaces } from "./useTripPlaces";

interface TripPlannerProps {
  /** Those of the first trip and of the ready-made ones; the others follow. */
  readonly places: readonly Place[];
  readonly initial: Trip;
  /** The address asked for no trip: the last one can be offered. */
  readonly fresh: boolean;
  /** Stops of the address the guide no longer has. */
  readonly missing: number;
  /** In Lyon, as YYYY-MM-DD. */
  readonly today: string;
  readonly presets: readonly PresetTrip[];
  readonly highlights: readonly Highlight[];
  /** The photograph at the top of the page */
  readonly cover: PlacePhoto;
  readonly children?: React.ReactNode;
}

interface Live {
  readonly day: number;
  readonly startsAt: number | null;
  readonly manual: number | null;
  readonly position: Coordonnees | null;
}

const never = () => () => {};

const move = <X,>(list: readonly X[], from: number, to: number): X[] => {
  const next = [...list];
  next.splice(to, 0, ...next.splice(from, 1));
  return next;
};

export function TripPlanner({
  places: given,
  initial,
  fresh,
  missing,
  today,
  presets,
  highlights,
  cover,
  children,
}: TripPlannerProps) {
  const t = useTranslations("visiter");
  const locale = useLocale();
  const pathname = usePathname();
  const week = useWeekMinute();
  // Minutes of the day in Lyon; before six in the morning, it is still the evening before.
  const now = week && (week.minute % 1440 < 360 ? (week.minute % 1440) + 1440 : week.minute % 1440);
  const { places, withAll } = useTripPlaces(given, locale);
  const byId = useMemo(() => new Map(places.map((p) => [p.id, p])), [places]);

  const [trip, setTrip] = useState(initial);
  const [undo, setUndo] = useState<Trip | null>(null);
  const [message, setMessage] = useState("");
  const [shown, setShown] = useState(0);
  const [picking, setPicking] = useState<number | "add" | null>(null);
  const [activeId, setActiveId] = useState<string | null>(null);
  const [live, setLive] = useState<Live | null>(null);
  const [copied, setCopied] = useState(false);
  const [printing, setPrinting] = useState(false);
  const refocus = useRef<string | null>(null);
  const [settings, setSettings] = useState(false);
  /** On a phone the programme is below the questions: said after an answer, until it comes in sight. */
  const [answered, setAnswered] = useState(false);
  const stored = useSyncExternalStore(never, readLast, () => null);
  // From the first change on, what is stored is this trip: the one before it stays on offer.
  const [before, setBefore] = useState<{ readonly text: string | null } | null>(null);
  const last = fresh ? parseLast(before ? before.text : stored, today) : null;

  const { choices, days, removed } = trip;
  const dayIndex = Math.min(shown, days.length - 1);
  const day = days[dayIndex];

  /* ── The days on the clock ─────────────────────────────── */

  const liveDay = live?.day ?? null;
  const liveStart = live?.startsAt ?? null;
  const timed = useMemo(
    () =>
      days.map((stops, i) => {
        const context = dayContext(choices, i);
        const startsAt = liveDay === i && liveStart !== null ? liveStart : context.startsAt;
        return scheduleDay(
          stops.flatMap((s) => byId.get(s.id) ?? []),
          { ...context, startsAt },
        );
      }),
    [days, choices, byId, liveDay, liveStart],
  );
  const stops = timed[dayIndex];
  const lateStart = liveDay === dayIndex ? liveStart : null;
  const totals = totalsOf(stops, choices.student);
  const whole = {
    stops: timed.flat().length,
    walkMeters: timed.reduce((sum, list) => sum + totalsOf(list, choices.student).walkMeters, 0),
  };

  const dayName = useCallback(
    (i: number, long = false) => {
      const { date, weekday } = dayContext(choices, i);
      if (date)
        return dayLabel(
          date,
          locale,
          long ? { weekday: "long", day: "numeric", month: "long" } : { weekday: "short", day: "numeric" },
        );
      if (weekday !== null)
        return dayLabel(`2027-01-${String(4 + weekday).padStart(2, "0")}`, locale, { weekday: "long" });
      return t("day_n", { n: i + 1 });
    },
    [choices, locale, t],
  );
  const zones = (list: readonly TimedStop[]) =>
    dayZones(list)
      .map((z) => t(`zone_${z}`))
      .join(t("and"));

  /* ── Changes ───────────────────────────────────────────── */

  function commit(next: Trip, said = "", undoable = false) {
    setUndo(undoable ? trip : null);
    setTrip(next);
    setMessage(said);
    setPicking(null);
    setBefore((kept) => kept ?? { text: stored });
    keepTrip(next);
    // The address follows the trip, without a new page in the history.
    window.history.replaceState(null, "", `${window.location.pathname}?${encodeTrip(next)}`);
  }

  function regenerate(partial: Partial<Choices>, said = "") {
    const next = { ...choices, ...partial };
    const locked = days.map((d) => d.filter((s) => s.locked).map((s) => s.id));
    setLive(null);
    // The answer shows at once, even when the places are still on their way.
    setTrip({ ...trip, choices: next });
    withAll((all) => commit({ choices: next, days: generateTrip(all, next, { locked, removed }), removed }, said));
  }

  const setDay = (stopsOfDay: readonly Stop[]) => days.map((d, i) => (i === dayIndex ? stopsOfDay : d));

  function moveStop(from: number, to: number) {
    if (to < 0 || to >= day.length || to === from) return;
    refocus.current = day[from].id;
    commit(
      { ...trip, days: setDay(move(day, from, to)) },
      t("moved", { name: byId.get(day[from].id)?.nom ?? "", position: to + 1, count: day.length }),
      true,
    );
  }

  function toOtherDay(index: number, target: number) {
    const stop = day[index];
    commit(
      {
        ...trip,
        days: days.map((d, i) =>
          i === dayIndex ? d.filter((s) => s.id !== stop.id) : i === target ? [...d, { ...stop, locked: true }] : d,
        ),
      },
      t("moved_day", { name: byId.get(stop.id)?.nom ?? "", day: dayName(target) }),
      true,
    );
  }

  function removeStop(index: number) {
    const { id } = day[index];
    commit(
      { ...trip, days: setDay(day.filter((s) => s.id !== id)), removed: [...removed, id] },
      t("removed", { name: byId.get(id)?.nom ?? "" }),
      true,
    );
  }

  /** The list of other places opens once they are all here: usually at once. */
  const openPicker = (at: number | "add") => withAll(() => setPicking(at));

  /** What the visitor picks is theirs: it stays when the answers change. */
  function pick(id: string) {
    const name = byId.get(id)?.nom ?? "";
    const back = removed.filter((r) => r !== id);
    if (picking === "add") {
      const at = addAt();
      commit(
        { ...trip, removed: back, days: setDay([...day.slice(0, at), { id, locked: true }, ...day.slice(at)]) },
        t("added", { name }),
        true,
      );
    } else if (picking !== null) {
      commit(
        { ...trip, removed: back, days: setDay(day.map((s, i) => (i === picking ? { id, locked: true } : s))) },
        t("replaced", { name }),
        true,
      );
    }
    refocus.current = id;
  }

  /** A new stop goes after the last visit: before dinner, before the bars. */
  function addAt(): number {
    const dinner = stops.findIndex((s) => s.meal === "dinner");
    return dinner >= 0 ? dinner : day.length;
  }

  const options = useMemo(() => {
    if (picking === null) return [];
    const used = new Set(days.flat().map((s) => s.id));
    const ids = day.map((s) => s.id);
    const dinner = stops.findIndex((s) => s.meal === "dinner");
    return picking === "add"
      ? alternatives(places, ids, dinner >= 0 ? dinner : ids.length, choices, dayIndex, used, false, 6, lateStart)
      : alternatives(places, ids, picking, choices, dayIndex, used, true, 5, lateStart);
  }, [picking, places, days, day, stops, choices, dayIndex, lateStart]);

  const during = useMemo(
    () => (choices.date ? highlightsDuring(highlights, choices.date, days.length) : []),
    [choices.date, highlights, days.length],
  );

  const { listRef, drag, handle } = useReorder(moveStop);

  // A moved stop keeps the keyboard focus on its handle.
  useEffect(() => {
    const id = refocus.current;
    refocus.current = null;
    if (id)
      listRef.current?.querySelector<HTMLElement>(`[data-handle="${CSS.escape(id)}"]`)?.focus({ preventScroll: true });
  }, [trip, listRef]);

  /* ── Now ───────────────────────────────────────────────── */

  const progress: Progress | null = useMemo(() => {
    if (!live || now === null || live.day !== dayIndex) return null;
    const read = progressOf(stops, now, live.position);
    if (live.manual === null || (read.current ?? -1) >= live.manual) return read;
    return { current: live.manual, next: live.manual + 1 < stops.length ? live.manual + 1 : null };
  }, [live, now, dayIndex, stops]);

  function startNow() {
    if (now === null) return;
    // After midnight the evening is still the day before's.
    const date = now >= 1440 ? addDays(today, -1) : today;
    const next = { ...choices, date: addDays(date, -dayIndex) };
    const planned = dayContext(next, dayIndex).startsAt;
    commit({ ...trip, choices: next });
    setLive({
      day: dayIndex,
      startsAt: now > planned + 30 ? 5 * Math.ceil(now / 5) : null,
      manual: null,
      position: null,
    });
  }

  /* ── Keep and share ────────────────────────────────────── */

  const address = () => `${window.location.origin}${window.location.pathname}?${encodeTrip(trip)}`;
  const title = `${t("share_title")}, ${t(`duration_${choices.duration}`).toLowerCase()}`;

  async function copy() {
    try {
      await navigator.clipboard.writeText(address());
      setCopied(true);
      setMessage(t("copied"));
      setTimeout(() => setCopied(false), 2500);
    } catch {
      setMessage(t("copy_failed"));
      window.history.replaceState(null, "", address());
    }
  }

  async function share() {
    if (navigator.share) {
      try {
        await navigator.share({ title, url: address() });
        return;
      } catch (e) {
        if ((e as Error).name === "AbortError") return;
      }
    }
    await copy();
  }

  function calendar() {
    const { date } = dayContext(choices, dayIndex);
    if (!date) {
      setMessage(t("calendar_needs_date"));
      flushSync(() => setSettings(true));
      document.getElementById("visite-date")?.focus();
      return;
    }
    const file = dayCalendar(stops, date, {
      title: `${t("share_title")}, ${dayName(dayIndex, true)}`,
      url: address(),
      describe: (s) => [s.place.why, priceText(s.place, s, t, locale), s.place.tip].filter(Boolean).join("\n"),
    });
    const link = document.createElement("a");
    link.href = URL.createObjectURL(new Blob([file], { type: "text/calendar;charset=utf-8" }));
    link.download = `lyon-${date}.ics`;
    link.click();
    setTimeout(() => URL.revokeObjectURL(link.href), 1000);
  }

  useEffect(() => {
    const programme = document.getElementById("programme");
    if (!answered || !programme) return;
    const watch = new IntersectionObserver(([entry]) => entry.isIntersecting && setAnswered(false), {
      rootMargin: "0px 0px -25% 0px",
    });
    watch.observe(programme);
    return () => watch.disconnect();
  }, [answered]);

  // The sheets are drawn only for the printer, whichever way printing starts.
  useEffect(() => {
    const before = () => flushSync(() => setPrinting(true));
    const after = () => setPrinting(false);
    window.addEventListener("beforeprint", before);
    window.addEventListener("afterprint", after);
    return () => {
      window.removeEventListener("beforeprint", before);
      window.removeEventListener("afterprint", after);
    };
  }, []);

  const summary = (list: readonly TimedStop[]) => {
    const sums = totalsOf(list, choices.student);
    return [
      t("sum_stops", { count: list.length }),
      sums.walkMeters > 0 &&
        t("sum_walk", { distance: formatDistance(sums.walkMeters / 1000, locale), time: span(sums.walkMinutes) }),
      sums.transit > 0 && t("sum_transit", { count: sums.transit }),
      sums.entries > 0 && t("sum_entries", { price: euros(sums.entries, locale) }),
    ]
      .filter(Boolean)
      .join(" · ");
  };

  // On the plan, a name without what it holds between brackets.
  const plan = useMemo(() => stops.map((s) => ({ ...s.place, nom: s.place.nom.replace(/\s*\(.*\)$/, "") })), [stops]);
  const box = useMemo(() => (plan.length > 0 ? boxOfVenues(plan, { margin: 60, min: 240 }) : undefined), [plan]);
  const route = mapsRoute(stops, dayContext(choices, dayIndex).from);
  const troubled = stops.some((s) => s.issues.some((i) => i === "closed" || i === "short"));
  const thin = !stops.some((s) => s.place.roles.includes("visit"));

  function tabKey(e: React.KeyboardEvent) {
    const step = e.key === "ArrowRight" ? 1 : e.key === "ArrowLeft" ? -1 : 0;
    if (!step) return;
    e.preventDefault();
    const to = (dayIndex + step + days.length) % days.length;
    showDay(to);
    document.getElementById(`jour-${to}`)?.focus();
  }
  function showDay(i: number) {
    setShown(i);
    setPicking(null);
    setActiveId(null);
  }

  return (
    <>
      <PhotoBand photo={cover}>
        <h1 className="text-5xl md:text-6xl">{t("title")}</h1>
        <p className="mt-2 max-w-[52ch] text-lg">
          {t("intro")}{" "}
          <a
            href="#parcours-prets"
            className="whitespace-nowrap underline decoration-signal decoration-[3px] underline-offset-4"
          >
            {t("intro_presets")}
          </a>
        </p>
      </PhotoBand>
      <div className="flex flex-col lg:grid lg:grid-cols-[minmax(0,1fr)_minmax(24rem,44vw)] lg:grid-rows-[auto_1fr]">
        <div className="px-4 pb-8 pt-7 md:px-8 md:pt-10 lg:pl-[max(2rem,calc((100vw-84rem)/2+2rem))] lg:pr-10">
          {last && (
            // A whole page load: the planner starts from its address.
            <a
              href={`?${last.query}`}
              data-testid="resume-trip"
              className="mb-6 flex min-h-12 w-fit max-w-full items-center gap-2.5 rounded-sm border-2 border-primary px-4 py-2 font-semibold hover:bg-secondary"
            >
              <History className="size-5 shrink-0" aria-hidden="true" />
              {t("resume", {
                duration: t(`duration_${last.duration}`).toLowerCase(),
                stops: t("sum_stops", { count: last.stops }),
              })}
            </a>
          )}
          <TripChoices
            choices={choices}
            today={today}
            settings={settings}
            onSettings={setSettings}
            onChange={(next) => {
              regenerate(next, t("updated"));
              setAnswered(true);
            }}
          />
        </div>

        <aside className="night flex h-80 flex-col md:h-[28rem] lg:sticky lg:top-16 lg:col-start-2 lg:row-span-2 lg:row-start-1 lg:h-[calc(100dvh-4rem)]">
          <StreetPlan
            stops={plan}
            route
            box={box}
            activeId={activeId}
            onActive={setActiveId}
            onPick={(id) =>
              listRef.current
                ?.querySelector(`[data-id="${CSS.escape(id)}"]`)
                ?.scrollIntoView({ block: "center", behavior: scrollBehavior() })
            }
            label={t("plan_label", { stops: plan.map((p, i) => `${i + 1}. ${p.nom}`).join(", ") })}
            testId="trip-plan"
            className="min-h-0 w-full flex-1"
          />
          <p className="border-t px-4 py-3 md:px-6 md:text-lg" data-testid="trip-summary">
            {summary(stops)}
            {totals.unknownPrices > 0 && totals.entries > 0 && (
              <span className="text-muted-foreground"> {t("sum_unknown", { count: totals.unknownPrices })}</span>
            )}
          </p>
        </aside>

        <div className="min-w-0 px-4 pb-14 pt-6 md:px-8 lg:pb-24 lg:pl-[max(2rem,calc((100vw-84rem)/2+2rem))] lg:pr-10">
          {missing > 0 && <p className="mb-4 border-2 border-primary p-3">{t("missing", { count: missing })}</p>}

          {days.length > 1 && (
            <div
              role="tablist"
              aria-label={t("days")}
              onKeyDown={tabKey}
              className="scrollbar-hide -mx-4 mb-5 flex overflow-x-auto border-b border-border px-4 md:mx-0 md:px-0"
            >
              {days.map((_, i) => (
                <button
                  key={i}
                  id={`jour-${i}`}
                  type="button"
                  role="tab"
                  aria-selected={i === dayIndex}
                  aria-controls="programme"
                  tabIndex={i === dayIndex ? 0 : -1}
                  onClick={() => showDay(i)}
                  className={`min-h-12 flex-1 whitespace-nowrap border-b-4 px-3 first-letter:uppercase ${
                    i === dayIndex
                      ? "border-signal font-semibold"
                      : "border-transparent text-muted-foreground hover:border-border"
                  }`}
                >
                  {dayName(i)}
                </button>
              ))}
            </div>
          )}

          <div
            id="programme"
            className="scroll-mt-20"
            role={days.length > 1 ? "tabpanel" : undefined}
            aria-labelledby={days.length > 1 ? `jour-${dayIndex}` : undefined}
          >
            <div className="mb-5 flex flex-wrap items-end justify-between gap-x-6 gap-y-3">
              <h2 className="text-4xl md:text-5xl">
                {stops.length > 0 ? zones(stops) : dayName(dayIndex, true)}
                {choices.date && stops.length > 0 && (
                  <span className="mt-1 block font-sans text-lg font-normal first-letter:uppercase">
                    {dayName(dayIndex, true)}
                  </span>
                )}
              </h2>
              {!live && stops.length > 0 && (
                <div className="flex gap-2">
                  <Button onClick={startNow} disabled={now === null}>
                    <Play aria-hidden="true" />
                    {t("start_now")}
                  </Button>
                  <Button variant="outline" onClick={share}>
                    <Share2 aria-hidden="true" />
                    {t("share")}
                  </Button>
                </div>
              )}
            </div>

            {live?.day === dayIndex && progress && (
              <div className="mb-6 contents">
                <NowBar
                  stops={stops}
                  progress={progress}
                  located={live.position !== null}
                  shiftedTo={live.startsAt}
                  onPosition={(position) => setLive({ ...live, position, manual: null })}
                  onNext={() => progress.next !== null && setLive({ ...live, manual: progress.next, position: null })}
                  onStop={() => setLive(null)}
                />
                <div className="h-6" />
              </div>
            )}

            <div aria-live="polite" className="contents">
              {message && (
                <p className="mb-4 flex flex-wrap items-center gap-x-3 text-[0.95rem]" data-testid="trip-message">
                  {message}
                  {undo && (
                    <button
                      type="button"
                      onClick={() => commit(undo, t("undone"))}
                      className="min-h-11 font-semibold underline decoration-signal decoration-[3px] underline-offset-4"
                    >
                      {t("undo")}
                    </button>
                  )}
                </p>
              )}
            </div>

            {troubled && (
              <div className="mb-5 flex flex-wrap items-center gap-3 border-2 border-primary p-3">
                <p className="min-w-0 flex-1 basis-60">{t("troubled")}</p>
                <Button
                  variant="outline"
                  onClick={() => {
                    const ids = reorderDay(
                      places,
                      day.map((s) => s.id),
                      choices,
                      dayIndex,
                      lateStart,
                    );
                    commit(
                      { ...trip, days: setDay(ids.map((id) => day.find((s) => s.id === id)!)) },
                      t("reordered"),
                      true,
                    );
                  }}
                >
                  <Shuffle aria-hidden="true" />
                  {t("fix_order")}
                </Button>
              </div>
            )}

            {dayContext(choices, dayIndex).holiday && stops.length > 0 && (
              <p className="mb-5 border-2 border-primary p-3" data-testid="holiday">
                {t("holiday_day")}
              </p>
            )}

            {during.length > 0 && (
              <ul className="mb-6 border-t border-border" data-testid="highlights">
                {during.map(({ highlight: h, range }) => (
                  <li key={h.nom} className="border-b py-3">
                    <p>
                      <a
                        href={h.sources[0]}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="font-semibold underline decoration-signal decoration-[3px] underline-offset-4"
                      >
                        {h.nom}
                      </a>{" "}
                      {range
                        ? t("highlight_dates", {
                            from: dayLabel(range.from, locale, { day: "numeric", month: "long" }),
                            to: dayLabel(range.to, locale, { day: "numeric", month: "long" }),
                          })
                        : t("highlight_season")}
                    </p>
                    <p className="text-[0.95rem] text-muted-foreground">{h.pourquoi[locale === "en" ? "en" : "fr"]}</p>
                  </li>
                ))}
              </ul>
            )}

            {thin && <p className="mb-5 border-t border-border py-3">{t("thin")}</p>}

            <ol ref={listRef} data-testid="trip-steps">
              {stops.map((stop, i) => (
                <TripStep
                  key={stop.place.id}
                  stop={stop}
                  index={i}
                  count={stops.length}
                  locked={day[i].locked}
                  state={
                    !progress
                      ? null
                      : i === progress.current
                        ? "current"
                        : i === progress.next
                          ? "next"
                          : i < (progress.current ?? progress.next ?? stops.length)
                            ? "past"
                            : null
                  }
                  days={days.map((_, d) => dayName(d))}
                  dayIndex={dayIndex}
                  handle={handle(i)}
                  dragged={drag?.from === i ? drag.dy : null}
                  landing={drag && drag.to === i && drag.from !== i ? (drag.to < drag.from ? "before" : "after") : null}
                  onActive={setActiveId}
                  onLock={() =>
                    commit({ ...trip, days: setDay(day.map((s, j) => (j === i ? { ...s, locked: !s.locked } : s))) })
                  }
                  onReplace={() => (picking === i ? setPicking(null) : openPicker(i))}
                  onRemove={() => removeStop(i)}
                  onMove={(to) => moveStop(i, to)}
                  onDay={(d) => toOtherDay(i, d)}
                >
                  {picking === i && (
                    <Picker
                      title={t("replace_by", { name: stop.place.nom })}
                      options={options}
                      onPick={pick}
                      onClose={() => {
                        setPicking(null);
                        listRef.current
                          ?.querySelector<HTMLElement>(`[data-replace="${CSS.escape(stop.place.id)}"]`)
                          ?.focus();
                      }}
                      onActive={() => {}}
                    />
                  )}
                </TripStep>
              ))}
            </ol>

            <div className="mt-6 flex flex-wrap gap-2 border-t border-border pt-4">
              <Button
                variant="outline"
                onClick={() => (picking === "add" ? setPicking(null) : openPicker("add"))}
                aria-expanded={picking === "add"}
              >
                <Plus aria-hidden="true" />
                {t("add")}
              </Button>
              <Button
                variant="outline"
                onClick={() => regenerate({ variant: (choices.variant + 1) % 1000 }, t("another_done"))}
              >
                <RefreshCw aria-hidden="true" />
                {t("another")}
              </Button>
            </div>
            {picking === "add" && (
              <Picker
                title={t("add")}
                options={options}
                onPick={pick}
                onClose={() => setPicking(null)}
                onActive={() => {}}
              />
            )}
            <p className="mt-2 max-w-[58ch] text-[0.95rem] text-muted-foreground">{t("lock_hint")}</p>

            <h3 className="mb-3 mt-10 text-lg font-semibold">{t("take_away")}</h3>
            <div className="flex flex-wrap gap-2">
              <Button variant="outline" onClick={copy}>
                {copied ? <Check aria-hidden="true" /> : <Copy aria-hidden="true" />}
                {copied ? t("copied_short") : t("copy")}
              </Button>
              {route && (
                <a
                  href={route}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex h-11 items-center gap-2 rounded-sm border border-input px-4 font-semibold hover:bg-muted"
                >
                  <MapPinned className="size-4" aria-hidden="true" />
                  {t("maps")}
                </a>
              )}
              <Button variant="outline" onClick={calendar}>
                <CalendarPlus aria-hidden="true" />
                {t("calendar")}
              </Button>
              <Button variant="outline" onClick={() => window.print()}>
                <Printer aria-hidden="true" />
                {t("print")}
              </Button>
            </div>
            <p className="mt-3 max-w-[58ch] text-[0.95rem] text-muted-foreground">{t("keep_hint")}</p>
            <p className="mt-8 max-w-[62ch] text-[0.95rem] text-muted-foreground">
              {t(choices.date ? "assumptions_dated" : "assumptions", {
                sunset: clock(dayContext(choices, dayIndex).sunset, locale),
              })}
            </p>
          </div>
        </div>
      </div>

      {answered && whole.stops > 0 && (
        <div className="fixed inset-x-0 bottom-16 z-40 border-t border-border bg-background p-3 lg:hidden md:bottom-0">
          <a
            href="#programme"
            data-testid="see-programme"
            className="flex min-h-12 items-center justify-center rounded-full bg-primary px-4 text-center font-semibold text-primary-foreground"
          >
            {t("see_programme", {
              stops: t("sum_stops", { count: whole.stops }),
              distance: formatDistance(whole.walkMeters / 1000, locale),
            })}
          </a>
        </div>
      )}

      <PresetList
        presets={presets}
        places={byId}
        pathname={pathname}
        onChoose={(preset) => {
          setLive(null);
          showDay(0);
          // Date, starting point and student rate stay: they are the visitor's, not the preset's.
          const next = { ...DEFAULTS, ...preset.choices, date: choices.date, start: choices.start };
          withAll((all) => commit({ choices: next, days: generateTrip(all, next), removed: [] }, t("updated")));
          window.scrollTo({ top: 0, behavior: scrollBehavior() });
        }}
      />
      {choices.duration !== "jour" && <Outings places={places} />}
      {children}

      {printing && (
        <PrintSheets
          printedOn={dayLabel(today, locale, { day: "numeric", month: "long", year: "numeric" })}
          sheets={timed.flatMap((list, i) =>
            list.length
              ? [{ title: zones(list), subtitle: dayName(i, true), summary: summary(list), stops: list }]
              : [],
          )}
        />
      )}
    </>
  );
}
