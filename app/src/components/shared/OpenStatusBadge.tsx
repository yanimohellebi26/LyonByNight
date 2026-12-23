"use client";

import { useEffect, useState } from "react";
import { useTranslations } from "next-intl";
import type { Horaires } from "@/types";
import { getOpenStatus } from "@/lib/utils/horaires";

/** "Ouvert" / "Ferme bientôt" / "Fermé". Shows nothing when the hours are not known. */
export function OpenStatusBadge({ horaires }: { readonly horaires: Horaires | null }) {
  const t = useTranslations("lieu");
  const [status, setStatus] = useState<ReturnType<typeof getOpenStatus>>("unknown");

  useEffect(() => {
    // Only in the browser: the server does not share the visitor's clock.
    const update = () => setStatus(getOpenStatus(horaires));
    const first = requestAnimationFrame(update);
    const interval = setInterval(update, 5 * 60 * 1000);
    return () => {
      cancelAnimationFrame(first);
      clearInterval(interval);
    };
  }, [horaires]);

  if (status === "unknown") return null;

  return (
    <span className={`ml-2 inline-flex items-baseline gap-1.5 ${status === "closed" ? "text-muted-foreground" : "font-semibold"}`}>
      {status !== "closed" && <span className="size-2 rounded-full bg-signal" aria-hidden="true" />}
      {t(`status_${status}`)}
    </span>
  );
}
