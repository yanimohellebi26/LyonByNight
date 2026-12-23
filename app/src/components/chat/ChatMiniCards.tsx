"use client";

import { useEffect, useRef, useState } from "react";
import { MapPin } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import { Link } from "@/i18n/navigation";
import { useAssistant } from "./ChatProvider";
import { cityOf, drinkPrice, streetOf } from "@/lib/utils/lieu-line";
import { translateLieu } from "@/lib/utils/translations";
import type { Lieu } from "@/types";

/** The venues of an answer, each with its page and its place on the map. */
export function ChatMiniCards({ lieuIds }: { readonly lieuIds: readonly string[] }) {
  const [lieux, setLieux] = useState<Lieu[]>([]);
  const locale = useLocale();
  const t = useTranslations("chat");
  const { close } = useAssistant();
  const listRef = useRef<HTMLUListElement>(null);
  const ids = [...new Set(lieuIds)].slice(0, 4).join("|");

  useEffect(() => {
    let cancelled = false;
    async function load() {
      const found = await Promise.all(
        ids.split("|").map(async (id) => {
          try {
            const res = await fetch(`/api/lieux/${encodeURIComponent(id)}`);
            const json = await res.json();
            return json.success && json.data ? translateLieu(json.data, locale) : null;
          } catch {
            return null;
          }
        })
      );
      if (!cancelled) setLieux(found.filter((l): l is Lieu => l !== null));
    }
    void load();
    return () => {
      cancelled = true;
    };
  }, [ids, locale]);

  // They load after the text: bring them into view
  useEffect(() => {
    if (lieux.length > 0) listRef.current?.scrollIntoView({ block: "nearest" });
  }, [lieux]);

  if (lieux.length === 0) return null;

  return (
    <ul ref={listRef} className="border-t-2 border-primary" data-testid="chat-venues">
      {lieux.map((lieu) => (
        <li key={lieu.id} className="flex items-center gap-3 border-b py-2">
          <Link href={`/lieu/${lieu.slug}`} className="group min-w-0 flex-1">
            <span className="block font-display text-2xl font-extrabold leading-none decoration-signal decoration-[3px] underline-offset-4 group-hover:underline">
              {lieu.nom}
            </span>
            <span className="mt-0.5 block text-sm text-muted-foreground">
              {[streetOf(lieu.adresse), cityOf(lieu.arrondissement), lieu.prix.fourchette, drinkPrice(lieu.prix, locale)]
                .filter(Boolean)
                .join(", ")}
            </span>
          </Link>
          {lieu.coordonnees && (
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
          )}
        </li>
      ))}
    </ul>
  );
}
