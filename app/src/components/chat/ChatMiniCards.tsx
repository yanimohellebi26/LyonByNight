"use client";

import { useEffect, useMemo, useState } from "react";
import { MapPin } from "lucide-react";
import { useTranslations } from "next-intl";
import { Link } from "@/i18n/navigation";
import { CityPlan } from "@/components/plan/CityPlan";
import { PlacePicture } from "@/components/guide/PlacePicture";
import { isOnPlan } from "@/lib/geo/lyon-plan";
import { boxOfVenues } from "@/lib/geo/plan-view";
import { useAssistant } from "./ChatProvider";
import { useLabels } from "@/components/guide/useLabels";
import { placeLine } from "@/lib/guide/line";
import type { LieuListe } from "@/types/guide";

interface ChatMiniCardsProps {
  readonly lieuIds: readonly string[];
  /** They load after the text, and make the conversation longer */
  readonly onShown: () => void;
}

/** The venues of an answer, each with its page and its place on the map. */
export function ChatMiniCards({ lieuIds, onShown }: ChatMiniCardsProps) {
  const [lieux, setLieux] = useState<LieuListe[]>([]);
  const labels = useLabels();
  const t = useTranslations("chat");
  const { close } = useAssistant();
  const ids = [...new Set(lieuIds)].slice(0, 4).join(",");

  useEffect(() => {
    let cancelled = false;
    async function load() {
      try {
        const res = await fetch(`/api/guide?ids=${encodeURIComponent(ids)}`);
        const { data } = (await res.json()) as { data?: LieuListe[] };
        // In the order of the answer
        const found = ids.split(",").flatMap((id) => data?.find((l) => l.id === id) ?? []);
        if (!cancelled) setLieux(found);
      } catch {
        // The answer reads well without them
      }
    }
    void load();
    return () => {
      cancelled = true;
    };
  }, [ids]);

  useEffect(() => {
    if (lieux.length > 0) onShown();
  }, [lieux, onShown]);

  const located = useMemo(() => lieux.filter((l) => isOnPlan(l.coordonnees)), [lieux]);
  const box = useMemo(() => boxOfVenues(located, { margin: 60, min: 200 }), [located]);

  if (lieux.length === 0) return null;

  return (
    <div>
      {/* One venue has its own small plan; several are easier to place together. */}
      {located.length > 1 && (
        <CityPlan
          stops={located}
          box={box}
          small
          label={t("plan", { names: located.map((l) => l.nom).join(", ") })}
          className="night h-44 w-full"
        />
      )}
      <ul className={located.length > 1 ? "" : "border-t border-border"} data-testid="chat-venues">
        {lieux.map((lieu) => (
          <li key={lieu.id} className="flex items-center gap-3 border-b py-2">
            {located.length > 1 ? (
              located.includes(lieu) && (
                <span
                  className="grid size-8 shrink-0 place-items-center rounded-full bg-signal font-bold text-signal-foreground"
                  aria-hidden="true"
                >
                  {located.indexOf(lieu) + 1}
                </span>
              )
            ) : (
              <PlacePicture
                photo={lieu.photo}
                univers={lieu.univers}
                sizes="5rem"
                className="size-16 shrink-0 rounded-lg"
              />
            )}
            <Link href={`/lieu/${lieu.slug}`} className="group min-w-0 flex-1">
              <span className="block font-display text-2xl font-extrabold leading-none decoration-signal decoration-[3px] underline-offset-4 group-hover:underline">
                {lieu.nom}
              </span>
              <span className="mt-0.5 block text-sm text-muted-foreground">
                {[labels.kind(lieu), placeLine(lieu), labels.price(lieu)].filter(Boolean).join(", ")}
              </span>
            </Link>
            <Link
              href={`/carte?lieu=${lieu.slug}`}
              onClick={() => {
                // The panel would hide the venue on a phone or a tablet
                if (window.innerWidth < 1100) close();
              }}
              className="flex min-h-10 shrink-0 items-center gap-1.5 rounded-sm border border-input px-3 text-sm font-semibold hover:bg-secondary"
            >
              <MapPin className="size-4 text-signal" aria-hidden="true" />
              {t("on_map")}
            </Link>
          </li>
        ))}
      </ul>
    </div>
  );
}
