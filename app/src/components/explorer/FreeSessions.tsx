"use client";

import { useEffect, useState } from "react";
import { useTranslations } from "next-intl";
import { Link } from "@/i18n/navigation";
import { adresseFiltres } from "@/lib/agenda/filtres";

const AGENDA = adresseFiltres({ categories: ["sport"], gratuit: true });

/** A free gymnasium is not always open to all: the sessions of the agenda are. Nothing when there are none. */
export function FreeSessions() {
  const t = useTranslations("guide");
  const [count, setCount] = useState(0);
  useEffect(() => {
    const controller = new AbortController();
    fetch(`/api/events/compte${AGENDA}`, { signal: controller.signal })
      .then((r) => r.json())
      .then((json) => json.success && setCount(json.data.total))
      .catch(() => {});
    return () => controller.abort();
  }, []);
  if (count === 0) return null;

  return (
    <p className="mb-3" data-testid="free-sessions">
      <Link
        href={`/evenements${AGENDA}`}
        className="inline-flex min-h-9 items-center font-semibold underline decoration-signal decoration-[3px] underline-offset-4 hover:decoration-primary"
      >
        {t("free_sessions", { count })}
      </Link>
    </p>
  );
}
