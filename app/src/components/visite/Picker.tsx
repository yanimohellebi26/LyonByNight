"use client";

import { useEffect, useRef } from "react";
import { useLocale, useTranslations } from "next-intl";
import type { Alternative } from "@/lib/visite/generate";
import { clock } from "@/lib/utils/night";
import { legText, priceText } from "./format";

interface PickerProps {
  readonly title: string;
  readonly options: readonly Alternative[];
  readonly onPick: (id: string) => void;
  readonly onClose: () => void;
  readonly onActive: (id: string | null) => void;
}

/** Places that fit at that hour, near the stops around. */
export function Picker({ title, options, onPick, onClose, onActive }: PickerProps) {
  const t = useTranslations("visiter");
  const locale = useLocale();
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    ref.current?.focus({ preventScroll: true });
    ref.current?.scrollIntoView({ block: "nearest" });
  }, []);

  return (
    <div
      ref={ref}
      tabIndex={-1}
      role="group"
      aria-label={title}
      data-testid="picker"
      onKeyDown={(e) => e.key === "Escape" && onClose()}
      className="mt-3 border-2 border-primary bg-card outline-none"
    >
      <div className="flex items-center justify-between gap-3 border-b pl-3">
        <p className="font-semibold">{title}</p>
        <button type="button" onClick={onClose} className="min-h-11 px-3 underline underline-offset-4 hover:bg-secondary">
          {t("close")}
        </button>
      </div>
      {options.length === 0 && <p className="p-3">{t("no_alternative")}</p>}
      <ul>
        {options.map(({ place, stop }) => (
          <li key={place.id} className="border-b last:border-b-0">
            <button
              type="button"
              onClick={() => onPick(place.id)}
              onMouseEnter={() => onActive(place.id)}
              onMouseLeave={() => onActive(null)}
              className="block w-full px-3 py-2.5 text-left hover:bg-secondary"
            >
              <span className="block font-display text-2xl font-extrabold leading-none">{place.nom}</span>
              <span className="mt-1 block text-[0.95rem] text-muted-foreground">
                {[clock(stop.start, locale), legText(stop, t, locale), priceText(place, stop, t, locale)].filter(Boolean).join(" · ")}
              </span>
            </button>
          </li>
        ))}
      </ul>
    </div>
  );
}
