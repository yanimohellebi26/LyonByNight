"use client";

import { LocateFixed, X } from "lucide-react";
import { useSearchParams } from "next/navigation";
import { useTranslations } from "next-intl";
import { useNearMe } from "@/hooks/useNearMe";
import { Link, useRouter } from "@/i18n/navigation";
import { PROPOSES } from "@/lib/soir/ou";

const CHIP = "inline-flex min-h-11 items-center gap-2 whitespace-nowrap rounded-full border px-4 text-[0.95rem] transition-colors";
const OFF = "border-border bg-card hover:border-foreground";
const ON = "border-foreground bg-foreground font-semibold text-background";

/** Where the evening is spent: asked, never required. The choice lives in the address. */
export function WherePicker({ quartier, pres, pinte }: { readonly quartier: string | null; readonly pres: string | null; readonly pinte: boolean }) {
  const t = useTranslations("tonight");
  const tGuide = useTranslations("guide");
  const router = useRouter();
  const params = useSearchParams();
  const href = (change: Record<string, string | null>) => {
    const next = new URLSearchParams(params);
    for (const [key, value] of Object.entries(change)) {
      if (value === null) next.delete(key);
      else next.set(key, value);
    }
    const query = next.toString();
    return `/ce-soir${query ? `?${query}` : ""}`;
  };
  const near = useNearMe((point) => router.replace(href({ pres: point, quartier: null }), { scroll: false }));
  const chosen = PROPOSES.find((q) => q.id === quartier);
  // The quarter in use comes first: on a phone the line slides and would hide it.
  const quarters = chosen ? [chosen, ...PROPOSES.filter((q) => q !== chosen)] : PROPOSES;

  return (
    <nav aria-label={t("where")} className="mb-10" data-testid="where">
      <h2 className="mb-2 font-sans text-lg font-semibold">{t("where")}</h2>
      <ul className="scrollbar-hide -mx-4 flex gap-2 overflow-x-auto px-4 pb-1 md:mx-0 md:flex-wrap md:px-0">
        <li>
          {pres ? (
            <Link href={href({ pres: null })} replace scroll={false} aria-current="true" className={`${CHIP} ${ON}`}>
              {t("around_me")}
              <X className="size-4" aria-hidden="true" />
              <span className="sr-only">{t("anywhere")}</span>
            </Link>
          ) : (
            <button type="button" onClick={near.locate} disabled={near.state === "asking"} className={`${CHIP} ${OFF}`}>
              <LocateFixed className="size-4" aria-hidden="true" />
              {near.state === "asking" ? tGuide("near_asking") : t("around_me")}
            </button>
          )}
        </li>
        {quarters.map(({ id, nom }) => {
          const on = id === quartier;
          return (
            <li key={id}>
              <Link
                href={href({ quartier: on ? null : id, pres: null })}
                replace
                scroll={false}
                aria-current={on ? "true" : undefined}
                className={`${CHIP} ${on ? ON : OFF}`}
              >
                {nom}
                {on && (
                  <>
                    <X className="size-4" aria-hidden="true" />
                    <span className="sr-only">{t("anywhere")}</span>
                  </>
                )}
              </Link>
            </li>
          );
        })}
      </ul>
      {(near.state === "refused" || near.state === "far") && (
        <p role="status" className="mt-2">
          {t(near.state === "far" ? "where_far" : "where_refused")}
        </p>
      )}
      <Link
        href={href({ pinte: pinte ? null : "1" })}
        replace
        scroll={false}
        aria-current={pinte ? "true" : undefined}
        className={`${CHIP} mt-3 ${pinte ? ON : OFF}`}
      >
        {tGuide("filter_pinte")}
        {pinte && <X className="size-4" aria-hidden="true" />}
      </Link>
    </nav>
  );
}
