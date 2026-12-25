"use client";

import { useEffect, useRef, useState } from "react";
import { useLocale, useTranslations } from "next-intl";
import { CalendarPlus } from "lucide-react";
import { googleUrl, outlookUrl, type CalendarEntry } from "@/lib/calendar/ics";
import { eventEntry, isCityName } from "@/lib/sorties/calendrier";
import type { SortieLieu } from "@/lib/sorties/types";
import type { Evenement } from "@/types";

interface CalendarLinksProps {
  readonly entry: CalendarEntry;
  /** Address of the .ics file */
  readonly file: string;
  readonly className: string;
}

/** The three ways into a calendar: Google and Outlook by a link, Apple and the others by a file. */
export function CalendarLinks({ entry, file, className }: CalendarLinksProps) {
  const t = useTranslations("calendar");
  const links = [
    { label: "Google Agenda", href: googleUrl(entry), away: true },
    { label: t("file"), href: file, away: false },
    { label: "Outlook", href: outlookUrl(entry), away: true },
  ];
  return (
    <>
      {links.map(({ label, href, away }) => (
        <a
          key={label}
          href={href}
          {...(away && { target: "_blank", rel: "noopener noreferrer" })}
          className={className}
        >
          {label}
        </a>
      ))}
    </>
  );
}

interface AddToCalendarProps {
  readonly event: Evenement;
  readonly lieu?: SortieLieu | null;
  /** An icon alone, for the lines of the agenda */
  readonly compact?: boolean;
}

/** "Add to my calendar" for an event of the agenda. */
export function AddToCalendar({ event, lieu, compact = false }: AddToCalendarProps) {
  const t = useTranslations("calendar");
  const locale = useLocale();
  const [open, setOpen] = useState(false);
  const root = useRef<HTMLDivElement>(null);

  /* Only the floating menu closes when one leaves it: closing the other would move the page under the pointer. */
  useEffect(() => {
    if (!open || !compact) return;
    const close = (e: MouseEvent) => {
      if (!root.current?.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener("mousedown", close);
    return () => document.removeEventListener("mousedown", close);
  }, [open, compact]);

  function entry(): CalendarEntry {
    const nom = event.lieu_nom && !isCityName(event.lieu_nom) ? event.lieu_nom : null;
    const place = lieu ?? (nom ? { id: "", nom, adresse: null, coordonnees: null, slug: null } : null);
    return eventEntry(event, place, `${window.location.origin}/${locale}/evenement/${encodeURIComponent(event.id)}`);
  }

  return (
    <div
      ref={root}
      className="relative"
      onKeyDown={(e) => {
        if (e.key !== "Escape" || !open) return;
        setOpen(false);
        root.current?.querySelector("button")?.focus();
      }}
      onBlur={(e) => {
        if (compact && e.relatedTarget && !e.currentTarget.contains(e.relatedTarget)) setOpen(false);
      }}
    >
      {compact ? (
        <button
          type="button"
          aria-expanded={open}
          aria-label={t("add_named", { name: event.titre })}
          title={t("add")}
          onClick={() => setOpen(!open)}
          className="grid size-11 place-items-center rounded-sm hover:bg-secondary"
        >
          <CalendarPlus className="size-5" aria-hidden="true" />
        </button>
      ) : (
        <button
          type="button"
          aria-expanded={open}
          onClick={() => setOpen(!open)}
          className="flex h-12 w-full items-center justify-center gap-2 rounded-sm bg-primary px-6 text-lg font-semibold text-primary-foreground"
        >
          <CalendarPlus className="size-4" aria-hidden="true" />
          {t("add")}
        </button>
      )}
      {open && (
        <div
          className={`mt-1 rounded-sm border-2 border-primary bg-background text-left text-foreground ${compact ? "absolute right-0 top-full z-30 w-56" : ""}`}
          data-testid="calendar-menu"
        >
          <CalendarLinks
            entry={entry()}
            file={`/api/events/${encodeURIComponent(event.id)}/agenda.ics?lang=${locale}`}
            className="flex min-h-11 items-center px-3 text-base font-normal hover:bg-secondary"
          />
        </div>
      )}
    </div>
  );
}
