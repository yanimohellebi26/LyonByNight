"use client";

import { usePathname, useSearchParams } from "next/navigation";
import { useEffect, useState } from "react";
import { useTranslations } from "next-intl";

/** A page that never comes must not leave the line there. */
const GIVE_UP = 15_000;

/**
 * A line under the header from the click on a link until its page is there.
 * Not a `loading.tsx`: with one, the server answers 200 before it knows that an address does not exist.
 */
export function Opening() {
  const t = useTranslations("common");
  const here = `${usePathname()}?${useSearchParams()}`;
  const [left, setLeft] = useState<string | null>(null);

  useEffect(() => {
    function onClick(e: MouseEvent) {
      if (e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
      const link = e.target instanceof Element ? e.target.closest("a") : null;
      if (!link?.href || (link.target && link.target !== "_self") || link.hasAttribute("download")) return;
      const to = new URL(link.href);
      const from = window.location;
      if (to.origin !== from.origin || to.pathname.startsWith("/api/")) return;
      if (to.pathname + to.search !== from.pathname + from.search) setLeft(here);
    }
    document.addEventListener("click", onClick);
    return () => document.removeEventListener("click", onClick);
  }, [here]);

  useEffect(() => {
    if (left === null) return;
    const timer = setTimeout(() => setLeft(null), GIVE_UP);
    return () => clearTimeout(timer);
  }, [left]);

  // The address changes at the same time as the page.
  if (left !== null && left !== here) setLeft(null);
  if (left !== here) return null;
  return (
    <div role="status" data-testid="opening" className="opening-line pointer-events-none absolute inset-x-0 top-full h-1">
      <span className="sr-only">{t("loading")}</span>
      <span className="block h-full origin-left bg-primary" aria-hidden="true" />
    </div>
  );
}
