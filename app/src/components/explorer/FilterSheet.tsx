"use client";

import { useEffect, useRef } from "react";
import { X } from "lucide-react";
import { useTranslations } from "next-intl";

interface FilterSheetProps {
  /** Places that match the choices so far; null until known */
  readonly count: number | null;
  readonly onClose: () => void;
  readonly children: React.ReactNode;
}

/** All the filters of the guide over the list, on a phone: chosen there, seen behind. */
export function FilterSheet({ count, onClose, children }: FilterSheetProps) {
  const t = useTranslations("guide");
  const tCommon = useTranslations("common");
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const before = document.activeElement as HTMLElement | null;
    ref.current?.focus();
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = "";
      before?.focus({ preventScroll: true });
    };
  }, []);

  return (
    <div
      ref={ref}
      role="dialog"
      aria-modal="true"
      aria-label={t("filters")}
      tabIndex={-1}
      onKeyDown={(e) => e.key === "Escape" && onClose()}
      className="fixed inset-0 z-[60] flex flex-col bg-background outline-none md:hidden"
    >
      <div className="flex h-16 shrink-0 items-center justify-between border-b border-border pl-4 pr-2">
        <h2 className="text-3xl">{t("filters")}</h2>
        <button
          type="button"
          onClick={onClose}
          aria-label={t("close_filters")}
          className="grid size-11 place-items-center rounded-full hover:bg-secondary"
        >
          <X className="size-5" />
        </button>
      </div>
      <div className="min-h-0 flex-1 space-y-4 overflow-y-auto p-4">{children}</div>
      <div className="shrink-0 border-t border-border p-3">
        <button
          type="button"
          onClick={onClose}
          className="min-h-12 w-full rounded-full bg-primary font-semibold text-primary-foreground"
        >
          {count === null ? tCommon("loading") : t("see", { count })}
        </button>
      </div>
    </div>
  );
}
