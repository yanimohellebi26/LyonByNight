"use client";

import { useId, useState } from "react";
import { useLocale, useTranslations } from "next-intl";
import { ChevronDown, GripVertical, Lock, LockOpen, ArrowLeftRight, TriangleAlert, X } from "lucide-react";
import { PlacePicture } from "@/components/guide/PlacePicture";
import { Link } from "@/i18n/navigation";
import { clock } from "@/lib/guide/line";
import { mapsLeg } from "@/lib/visite/export";
import type { Place, TimedStop } from "@/lib/visite/types";
import { dayLabel, legText, priceText, span } from "./format";

interface TripStepProps {
  readonly stop: TimedStop;
  readonly index: number;
  readonly count: number;
  readonly locked: boolean;
  readonly state: "current" | "next" | "past" | null;
  readonly days: readonly string[];
  readonly dayIndex: number;
  readonly handle: React.ComponentProps<"button">;
  readonly dragged: number | null;
  /** The dragged stop would land just before or after this one. */
  readonly landing: "before" | "after" | null;
  readonly onActive: (id: string | null) => void;
  readonly onLock: () => void;
  readonly onReplace: () => void;
  readonly onRemove: () => void;
  readonly onMove: (to: number) => void;
  readonly onDay: (day: number) => void;
  readonly children?: React.ReactNode;
}

const ACTION =
  "inline-flex min-h-11 items-center gap-1.5 rounded-sm px-2 text-[0.95rem] text-muted-foreground transition-colors hover:bg-secondary hover:text-foreground";

/** One stop of the day: when, what, why, how much, and what can be changed. */
export function TripStep({
  stop,
  index,
  count,
  locked,
  state,
  days,
  dayIndex,
  handle,
  dragged,
  landing,
  onActive,
  onLock,
  onReplace,
  onRemove,
  onMove,
  onDay,
  children,
}: TripStepProps) {
  const t = useTranslations("visiter");
  const locale = useLocale();
  const [open, setOpen] = useState(false);
  const detailsId = useId();
  const { place } = stop;
  const leg = legText(stop, t, locale);
  const wait = stop.start - stop.arrive;
  const weekdays = place.closed.weekdays.map((d) =>
    dayLabel(`2027-01-${String(4 + d).padStart(2, "0")}`, locale, { weekday: "long" }),
  );

  const facts = [
    priceText(place, stop, t, locale),
    place.booking && bookingText(place.booking, t),
    weekdays.length > 0 && weekdays.length < 7 && t("closed_on", { days: weekdays.join(", ") }),
  ].filter(Boolean);

  const warnings = stop.issues.flatMap((issue) => {
    // The holiday is said once, above the day.
    if (issue === "some-days" || issue === "holiday") return [];
    if (issue === "works") return [worksText(place, t, locale)];
    if (issue === "unknown") return [place.interior === false ? t("issue_unknown_outdoor") : t("issue_unknown")];
    return [t(`issue_${issue.replace("-", "_") as "closed" | "short" | "disputed" | "dark" | "season"}`)];
  });
  const serious = stop.issues.some((i) => i === "closed" || i === "short" || i === "season");

  return (
    <li
      data-reorder
      data-testid="trip-step"
      data-id={place.id}
      onMouseEnter={() => onActive(place.id)}
      onMouseLeave={() => onActive(null)}
      style={dragged !== null ? { transform: `translateY(${dragged}px)` } : undefined}
      className={`relative ${dragged !== null ? "z-20 bg-card opacity-95 outline-2 outline-primary" : ""} ${
        landing === "before"
          ? "before:absolute before:inset-x-0 before:top-0 before:z-10 before:h-1 before:bg-signal"
          : ""
      } ${landing === "after" ? "after:absolute after:inset-x-0 after:bottom-0 after:z-10 after:h-1 after:bg-signal" : ""}`}
    >
      {(leg || wait >= 20) && (
        <div className="ml-[1.25rem] border-l-4 border-signal py-2.5 pl-[1.9rem] text-[0.95rem] text-muted-foreground">
          {leg && (
            <p>
              {leg}
              {stop.leg?.climb && place.funicular.length > 0 && !stop.issues.includes("works") && (
                <> {t("leg_funicular", { line: openLine(stop) })}</>
              )}
              {stop.leg!.meters >= 400 && (
                <>
                  {" "}
                  <a
                    href={mapsLeg(place.coordonnees, stop.leg!.mode)}
                    target="_blank"
                    rel="noopener noreferrer"
                    aria-label={t("directions_to", { name: place.nom })}
                    className="inline-flex min-h-6 items-center whitespace-nowrap underline underline-offset-4 hover:text-foreground"
                  >
                    {t("directions")}
                  </a>
                </>
              )}
            </p>
          )}
          {wait >= 20 && <p>{t("free_time", { time: span(wait) })}</p>}
        </div>
      )}

      <div className="grid grid-cols-[2.75rem_minmax(0,1fr)_2.75rem] gap-x-3">
        <span
          aria-hidden="true"
          className={`grid size-11 place-items-center rounded-full text-xl font-bold ${
            state === "past" ? "border-2 border-input text-muted-foreground" : "bg-signal text-signal-foreground"
          } ${state === "current" ? "outline-3 outline-offset-2 outline-primary" : ""}`}
        >
          {index + 1}
        </span>

        <div className="min-w-0">
          <p className="text-[1.05rem] tabular-nums">
            <strong className="font-semibold">
              {clock(stop.start, locale)}
              {" – "}
              {clock(stop.end, locale)}
            </strong>{" "}
            <span className="text-muted-foreground">
              {stop.meal
                ? t(stop.meal)
                : place.minutesKnown
                  ? span(place.minutes)
                  : t("about", { time: span(place.minutes) })}
            </span>
          </p>
          <h3 className="mt-0.5 font-display text-[2rem] font-extrabold leading-[0.95] sm:text-4xl">
            <Link
              href={`/lieu/${place.slug}`}
              className="decoration-signal decoration-[3px] underline-offset-4 hover:underline"
            >
              {place.nom}
            </Link>
          </h3>
          {place.photo && (
            <PlacePicture
              photo={place.photo}
              univers="patrimoine"
              sizes="(min-width: 640px) 24rem, 80vw"
              className="mt-2.5 aspect-[2/1] w-full max-w-sm rounded-lg"
            />
          )}
          {place.why && <p className="mt-1.5 max-w-[58ch]">{place.why}</p>}
          <p className="mt-1.5 max-w-[58ch] text-[0.95rem] text-muted-foreground">{facts.join(" · ")}</p>
          {warnings.map((w) => (
            <p
              key={w}
              className={`mt-1 flex max-w-[58ch] gap-1.5 text-[0.95rem] ${serious ? "font-semibold text-destructive" : ""}`}
            >
              <TriangleAlert className="mt-[0.2rem] size-4 shrink-0" aria-hidden="true" />
              {w}
            </p>
          ))}
        </div>

        <button
          type="button"
          {...handle}
          aria-label={t("move", { name: place.nom, position: index + 1, count })}
          title={t("move_title")}
          data-handle={place.id}
          className="grid size-11 cursor-grab touch-none place-items-center rounded-sm text-muted-foreground hover:bg-secondary hover:text-foreground active:cursor-grabbing"
        >
          <GripVertical className="size-5" aria-hidden="true" />
        </button>

        <div className="col-span-2 col-start-2 -ml-2 mt-1 flex flex-wrap items-center">
          <button type="button" onClick={onReplace} data-replace={place.id} className={ACTION}>
            <ArrowLeftRight className="hidden size-4 sm:block" aria-hidden="true" />
            {t("replace")}
            <span className="sr-only">{place.nom}</span>
          </button>
          <button
            type="button"
            onClick={onLock}
            aria-pressed={locked}
            aria-label={t("lock_name", { name: place.nom })}
            className={`${ACTION} ${locked ? "font-semibold text-foreground" : ""}`}
          >
            {locked ? (
              <Lock className="hidden size-4 text-foreground sm:block" aria-hidden="true" />
            ) : (
              <LockOpen className="hidden size-4 sm:block" aria-hidden="true" />
            )}
            {locked ? t("locked") : t("lock")}
          </button>
          <button
            type="button"
            onClick={onRemove}
            aria-label={t("remove_name", { name: place.nom })}
            className={ACTION}
          >
            <X className="hidden size-4 sm:block" aria-hidden="true" />
            {t("remove")}
          </button>
          <button
            type="button"
            onClick={() => setOpen(!open)}
            aria-expanded={open}
            aria-controls={detailsId}
            className={ACTION}
          >
            <ChevronDown className={`size-4 transition-transform ${open ? "rotate-180" : ""}`} aria-hidden="true" />
            {t("details")}
            <span className="sr-only">{place.nom}</span>
          </button>
        </div>

        <div className="col-span-2 col-start-2 min-w-0">
          {open && (
            <div id={detailsId} className="mb-4 mt-2 max-w-[62ch] space-y-3 border-t pt-3 text-[0.95rem]">
              {place.tip && <p>{place.tip}</p>}
              <dl className="grid grid-cols-[auto_minmax(0,1fr)] gap-x-4 gap-y-1.5">
                {(
                  [
                    ["address", place.adresse],
                    ["transport", place.transport],
                    ["closures", place.closures],
                    ["hours", place.hoursText],
                    ["price_note", place.priceNote],
                    ["season", place.season],
                  ] as const
                ).map(([key, value]) =>
                  value ? (
                    <div key={key} className="contents">
                      <dt className="text-muted-foreground">{t(`detail_${key}`)}</dt>
                      {/* Only the hours stay as their source writes them. */}
                      <dd lang={key === "hours" ? "fr" : undefined}>{value}</dd>
                    </div>
                  ) : null,
                )}
                <dt className="text-muted-foreground">{t("detail_sources")}</dt>
                <dd>
                  {place.sources.map((s, i) => (
                    <span key={s.url}>
                      {i > 0 && ", "}
                      <a
                        href={s.url}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="underline underline-offset-2"
                      >
                        {s.nom}
                      </a>
                      {s.date &&
                        ` (${/^\d{4}-\d\d-\d\d$/.test(s.date) ? dayLabel(s.date, locale, { month: "long", year: "numeric" }) : s.date})`}
                    </span>
                  ))}
                </dd>
              </dl>
              {place.website && (
                <p>
                  <a
                    href={place.website}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex min-h-11 items-center font-semibold underline decoration-signal decoration-[3px] underline-offset-4"
                  >
                    {t("website")}
                  </a>
                </p>
              )}
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  disabled={index === 0}
                  onClick={() => onMove(index - 1)}
                  className="min-h-11 rounded-sm border border-input px-3 hover:bg-secondary disabled:opacity-50"
                >
                  {t("earlier")}
                </button>
                <button
                  type="button"
                  disabled={index === count - 1}
                  onClick={() => onMove(index + 1)}
                  className="min-h-11 rounded-sm border border-input px-3 hover:bg-secondary disabled:opacity-50"
                >
                  {t("later")}
                </button>
                {days.length > 1 && (
                  <select
                    aria-label={t("change_day", { name: place.nom })}
                    value={dayIndex}
                    onChange={(e) => onDay(Number(e.target.value))}
                    className="h-11 rounded-sm border border-input bg-card px-2 text-base"
                  >
                    {days.map((d, i) => (
                      <option key={d} value={i}>
                        {d}
                      </option>
                    ))}
                  </select>
                )}
              </div>
            </div>
          )}
          {children}
        </div>
      </div>
    </li>
  );
}

/** The funicular that runs, F2 when both do: it stops at the basilica. */
const openLine = ({ place }: TimedStop) =>
  (place.funicular.find((f) => !f.works) ?? place.funicular[place.funicular.length - 1]).line;

function worksText(place: Place, t: ReturnType<typeof useTranslations<"visiter">>, locale: string): string {
  const { line, works } = place.funicular[place.funicular.length - 1];
  const day = (d: string) => dayLabel(d, locale, { day: "numeric", month: "long" });
  return t("issue_works", { line, from: day(works!.from), to: day(works!.to) });
}

/** The sources say it in a word ("conseillée") or in a sentence. */
function bookingText(booking: string, t: ReturnType<typeof useTranslations<"visiter">>): string | null {
  const b = booking.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase().trim();
  if (/^(non|aucune|inutile|pas necessaire|sans)\b/.test(b)) return null;
  if (/^(oui|obligatoire)$/.test(b)) return t("booking_required");
  if (/^(conseillee?|recommandee?)$/.test(b)) return t("booking_advised");
  return booking;
}
