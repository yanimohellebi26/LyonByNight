"use client";

import { useEffect, useState } from "react";
import { useLocale, useTranslations } from "next-intl";
import { parseAsArrayOf, parseAsString, useQueryState } from "nuqs";
import { Search, X } from "lucide-react";
import { ShareButton } from "@/components/shared/ShareButton";
import { Link } from "@/i18n/navigation";
import { cityOf, describe, euros, rating, streetOf } from "@/lib/utils/lieu-line";
import { translateLieu } from "@/lib/utils/translations";
import type { Lieu } from "@/types";

const MAX = 4;
const PRICES = ["€", "€€", "€€€"];

/** Ids of the venues with the lowest score, unless they all share it. */
function best(lieux: readonly Lieu[], score: (l: Lieu) => number): ReadonlySet<string> {
  const min = Math.min(...lieux.map(score));
  const ids = lieux.filter((l) => score(l) === min).map((l) => l.id);
  return new Set(min === Infinity || ids.length === lieux.length ? [] : ids);
}

export default function ComparerPage() {
  const t = useTranslations("compare");
  const tLieu = useTranslations("lieu");
  const tCommon = useTranslations("common");
  const locale = useLocale();
  // The address holds the selection: a comparison is shared as a link.
  const [ids, setIds] = useQueryState("ids", parseAsArrayOf(parseAsString).withDefault([]));
  const [lieux, setLieux] = useState<Lieu[]>([]);
  const [query, setQuery] = useState("");

  useEffect(() => {
    fetch("/api/lieux?limit=1000")
      .then((r) => r.json())
      .then((json) => {
        if (json.success) setLieux((json.data as Lieu[]).map((l) => translateLieu(l, locale)));
      })
      .catch(() => setLieux([]));
  }, [locale]);

  const selected = ids.flatMap((id) => lieux.find((l) => l.id === id) ?? []).slice(0, MAX);
  const term = query.trim().toLowerCase();
  const matches = lieux.filter((l) => !ids.includes(l.id) && l.nom.toLowerCase().includes(term)).slice(0, 6);
  // Nothing typed and nothing chosen: offer the first venues of the list.
  const showMatches = term !== "" || selected.length === 0;

  const cheapest = best(selected, (l) => PRICES.indexOf(l.prix.fourchette));
  const topRated = best(selected, (l) => (l.note === null ? Infinity : -l.note));

  const mark = (isBest: boolean, value: React.ReactNode) =>
    isBest ? (
      <span className="bg-signal px-1.5 py-0.5 font-bold text-signal-foreground">
        {value}
        <span className="sr-only"> ({t("best")})</span>
      </span>
    ) : (
      <span className="font-semibold">{value}</span>
    );
  const unknown = <span className="text-muted-foreground">{t("unknown")}</span>;

  const rows: [string, (l: Lieu) => React.ReactNode][] = [
    [tLieu("rating"), (l) => (l.note === null ? unknown : mark(topRated.has(l.id), `${rating(l.note, locale)}/5`))],
    [tLieu("price"), (l) => mark(cheapest.has(l.id), l.prix.fourchette)],
    [t("pint"), (l) => (l.prix.pinte_moy ? euros(l.prix.pinte_moy, locale) : unknown)],
    [t("cocktail"), (l) => (l.prix.cocktail_moy ? euros(l.prix.cocktail_moy, locale) : unknown)],
    [tLieu("music"), (l) => l.musique.join(", ") || unknown],
    [tLieu("address"), (l) => [streetOf(l.adresse), cityOf(l.arrondissement)].filter(Boolean).join(", ") || "Lyon"],
    [tLieu("features"), (l) => l.specificites.slice(0, 4).map((s) => describe(s)).join(", ") || unknown],
  ];

  return (
    <div className="mx-auto max-w-[84rem] px-4 pb-24 pt-8 md:px-8 md:pt-10">
      <div className="mb-6 flex items-end justify-between gap-4">
        <h1 className="text-5xl md:text-6xl">{t("title")}</h1>
        {selected.length >= 2 && <ShareButton title={t("title")} />}
      </div>

      {selected.length < MAX && (
        <div className="mb-8 max-w-xl">
          <label htmlFor="compare-search" className="mb-2 block text-lg">
            {selected.length === 0 ? t("empty") : t("add")}
          </label>
          <div className="relative">
            <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
            <input
              id="compare-search"
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder={t("search")}
              autoComplete="off"
              className="h-11 w-full rounded-sm border border-input bg-card pl-9 pr-3 text-base placeholder:text-muted-foreground"
            />
          </div>
          {showMatches && lieux.length > 0 && (
            <ul className="mt-2 border-t-2 border-primary" data-testid="compare-matches">
              {matches.map((l) => (
                <li key={l.id}>
                  <button
                    type="button"
                    onClick={() => {
                      void setIds([...selected.map((s) => s.id), l.id]);
                      setQuery("");
                    }}
                    className="flex min-h-12 w-full items-baseline justify-between gap-4 border-b px-1 py-2 text-left hover:bg-secondary"
                  >
                    <span className="font-display text-2xl font-extrabold leading-none">{l.nom}</span>
                    <span className="shrink-0 text-[0.95rem] text-muted-foreground">
                      {[cityOf(l.arrondissement), l.prix.fourchette].filter(Boolean).join(", ")}
                    </span>
                  </button>
                </li>
              ))}
              {matches.length === 0 && <li className="py-3">{tCommon("no_results")}</li>}
            </ul>
          )}
        </div>
      )}

      {selected.length > 0 && (
        <div className="overflow-x-auto">
          <table className="border-collapse border-t-2 border-t-primary text-left align-top" data-testid="compare-table">
            <thead>
              <tr className="border-b">
                <td className="sticky left-0 z-10 w-24 min-w-24 bg-background md:w-36" />
                {selected.map((l) => (
                  <th key={l.id} scope="col" className="w-72 min-w-44 py-3 pr-4 align-top font-normal">
                    <div className="flex items-start justify-between gap-2">
                      <Link
                        href={`/lieu/${l.slug}`}
                        className="font-display text-3xl font-extrabold leading-none decoration-signal decoration-[3px] underline-offset-4 hover:underline"
                      >
                        {l.nom}
                      </Link>
                      <button
                        type="button"
                        onClick={() => setIds(selected.filter((s) => s.id !== l.id).map((s) => s.id))}
                        aria-label={`${tLieu("remove_compare")} : ${l.nom}`}
                        className="grid size-8 shrink-0 place-items-center rounded-sm hover:bg-secondary"
                      >
                        <X className="size-4" />
                      </button>
                    </div>
                    <p className="mt-1 text-[0.95rem] text-muted-foreground">
                      {l.type === "club" ? tLieu("type_club") : tLieu("type_bar")}
                    </p>
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {rows.map(([label, render]) => (
                <tr key={label} className="border-b">
                  <th scope="row" className="sticky left-0 z-10 bg-background py-3 pr-3 align-top font-normal text-muted-foreground">
                    {label}
                  </th>
                  {selected.map((l) => (
                    <td key={l.id} className="py-3 pr-4 align-top">
                      {render(l)}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
