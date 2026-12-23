"use client";

import { useEffect, useState } from "react";
import { useLocale, useTranslations } from "next-intl";
import { Agenda } from "@/components/events/Agenda";
import { translateEvent } from "@/lib/utils/translations";
import type { Evenement } from "@/types";

/** The venue's events of the month; nothing at all when there are none. */
export function LieuEvents({ lieuId }: { readonly lieuId: string }) {
  const t = useTranslations("lieu");
  const locale = useLocale();
  const [events, setEvents] = useState<Evenement[]>([]);
  const [today] = useState(() => new Date().toISOString().slice(0, 10));

  useEffect(() => {
    fetch(`/api/events?lieu_id=${encodeURIComponent(lieuId)}&period=month`)
      .then((r) => r.json())
      .then((json) => {
        if (json.success) setEvents((json.data as Evenement[]).map((e) => translateEvent(e, locale)));
      })
      .catch(() => setEvents([]));
  }, [lieuId, locale]);

  if (events.length === 0) return null;

  return (
    <section className="mb-12">
      <h2 className="mb-4 text-4xl">{t("upcoming_events")}</h2>
      <Agenda events={events.slice(0, 6)} today={today} />
    </section>
  );
}
