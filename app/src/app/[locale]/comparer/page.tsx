"use client";

import { useEffect, useMemo, useState } from "react";
import { useLocale, useTranslations } from "next-intl";
import { parseAsArrayOf, parseAsString, useQueryState } from "nuqs";
import { Search, X } from "lucide-react";
import { NightBar } from "@/components/night/NightBar";
import { CityPlan } from "@/components/plan/CityPlan";
import { DistrictStamp } from "@/components/plan/DistrictStamp";
import { ShareButton } from "@/components/shared/ShareButton";
import { Link } from "@/i18n/navigation";
import { isOnPlan } from "@/lib/geo/lyon-plan";
import { boxOfVenues } from "@/lib/geo/plan-view";
import { distanceBetween, formatDistance } from "@/lib/geo/route";
import { openingHours } from "@/lib/utils/horaires";
import { cityOf, describe, euros, rating, streetOf } from "@/lib/utils/lieu-line";
import { translateLieu } from "@/lib/utils/translations";
import type { Lieu } from "@/types";

const MAX = 4;
const PRICES = ["€", "€€", "€€€"];

/** Ids of the venues with the lowest score, unless they all share it or one of them is not known. */
function best(lieux: readonly Lieu[], score: (l: Lieu) => number): ReadonlySet<string> {
  const scores = lieux.map(score);
  if (scores.includes(Infinity)) return new Set();
  const min = Math.min(...scores);
  const ids = lieux.filter((l) => score(l) === min).map((l) => l.id);
  return new Set(ids.length === lieux.length ? [] : ids);
}

/** What is offered before a name is typed: the best rated, or the neighbours of the first choice. */
function suggestions(lieux: readonly Lieu[], first: Lieu | undefined): readonly Lieu[] {
  if (!first || !isOnPlan(first.coordonnees)) return lieux;
  return lieux
    .filter((l) => l.type === first.type && isOnPlan(l.coordonnees))
    .sort((a, b) => distanceBetween(first, a)! - distanceBetween(first, b)!);
}

interface Row {
  readonly label: string;
  /** Null when the venue does not say; a row nobody fills is not shown. */
  readonly value: (l: Lieu) => React.ReactNode;
  readonly best?: ReadonlySet<string>;
  /** Drawn under the value */
  readonly drawing?: (l: Lieu, mirrored: boolean) => React.ReactNode;
}

/** A share of a whole. Face to face, the left one grows leftwards. */
function Bar({ share, mirrored }: { readonly share: number; readonly mirrored: boolean }) {
  return (
    <span className={`mt-2 flex h-2.5 bg-secondary ${mirrored ? "justify-end" : ""}`} aria-hidden="true">
      <span className="bg-primary" style={{ width: `${share * 100}%` }} />
    </span>
  );
}

export default function ComparerPage() {
  const t = useTranslations("compare");
  const tLieu = useTranslations("lieu");
  const tNight = useTranslations("night");
  const tCommon = useTranslations("common");
  const locale = useLocale();
  // The address holds the selection: a comparison is shared as a link.
  const [ids, setIds] = useQueryState("ids", parseAsArrayOf(parseAsString).withDefault([]));
  const [lieux, setLieux] = useState<Lieu[]>([]);
  const [query, setQuery] = useState("");
  const [activeId, setActiveId] = useState<string | null>(null);

  useEffect(() => {
    fetch("/api/lieux?limit=1000")
      .then((r) => r.json())
      .then((json) => {
        if (json.success) setLieux((json.data as Lieu[]).map((l) => translateLieu(l, locale)));
      })
      .catch(() => setLieux([]));
  }, [locale]);

  const selected = useMemo(() => ids.flatMap((id) => lieux.find((l) => l.id === id) ?? []).slice(0, MAX), [ids, lieux]);
  const facing = selected.length >= 2;
  const duel = selected.length === 2;
  const term = query.trim().toLowerCase();
  const matches = useMemo(() => {
    const free = lieux.filter((l) => !ids.includes(l.id));
    const found = term ? free.filter((l) => l.nom.toLowerCase().includes(term)) : suggestions(free, selected[0]);
    return found.slice(0, 6);
  }, [lieux, ids, term, selected]);

  const box = useMemo(() => boxOfVenues(selected, { margin: 90, min: 300 }), [selected]);
  const apart = duel ? distanceBetween(selected[0], selected[1]) : null;

  function add(id: string) {
    void setIds([...selected.map((s) => s.id), id]);
    setQuery("");
    setActiveId(null);
  }

  const rows: Row[] = [
    {
      label: tLieu("rating"),
      value: (l) => l.note !== null && `${rating(l.note, locale)}/5`,
      best: best(selected, (l) => (l.note === null ? Infinity : -l.note)),
      drawing: (l, mirrored) => l.note !== null && <Bar share={l.note / 5} mirrored={mirrored} />,
    },
    {
      label: tLieu("price"),
      value: (l) => l.prix.fourchette,
      best: best(selected, (l) => PRICES.indexOf(l.prix.fourchette)),
      drawing: (l, mirrored) => <Bar share={(PRICES.indexOf(l.prix.fourchette) + 1) / 3} mirrored={mirrored} />,
    },
    {
      label: t("pint"),
      value: (l) => l.prix.pinte_moy && euros(l.prix.pinte_moy, locale),
      best: best(selected, (l) => l.prix.pinte_moy ?? Infinity),
    },
    {
      label: t("cocktail"),
      value: (l) => l.prix.cocktail_moy && euros(l.prix.cocktail_moy, locale),
      best: best(selected, (l) => l.prix.cocktail_moy ?? Infinity),
    },
    {
      label: tLieu("hours"),
      value: (l) => !openingHours(l.horaires) && l.horaires?.texte,
      drawing: (l) =>
        openingHours(l.horaires) && (
          <NightBar
            horaires={l.horaires}
            fallback={<span className="font-semibold">{tNight("closed_tonight")}</span>}
          />
        ),
    },
    { label: tLieu("music"), value: (l) => l.musique.join(", ") },
    {
      label: tLieu("address"),
      value: (l) => [streetOf(l.adresse), cityOf(l.arrondissement)].filter(Boolean).join(", ") || "Lyon",
    },
    {
      label: tLieu("features"),
      value: (l) =>
        l.specificites
          .slice(0, 4)
          .map((s) => describe(s))
          .join(", "),
    },
  ];
  const known = rows.filter((row) => selected.some((l) => row.value(l) || row.drawing?.(l, false)));

  // Two venues face each other across the labels; three or four stand side by side.
  const columns = duel
    ? "grid-cols-2 md:grid-cols-[minmax(0,1fr)_minmax(16rem,30%)_minmax(0,1fr)]"
    : "grid-cols-[repeat(var(--n),minmax(9rem,1fr))] md:grid-cols-[8rem_repeat(var(--n),minmax(9rem,1fr))]";
  const side = (i: number) => (duel && i === 0 ? "order-1 md:text-right" : duel ? "order-3" : "");

  const plan = (
    <CityPlan
      stops={selected}
      route={duel}
      box={box}
      label={t("plan", { names: selected.map((l) => l.nom).join(", ") })}
      className="h-full w-full"
    />
  );

  const search = (
    <div>
      <label htmlFor="compare-search" className="mb-2 block text-lg">
        {selected.length === 0 ? t("empty") : selected.length === 1 ? t("second", { name: selected[0].nom }) : t("add")}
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
          className="h-12 w-full rounded-sm border border-input bg-card pl-9 pr-3 text-base placeholder:text-muted-foreground"
        />
      </div>
      {(term !== "" || !facing) && lieux.length > 0 && (
        <ul className="mt-3 border-t-2 border-primary" data-testid="compare-matches">
          {matches.map((l) => (
            <li key={l.id}>
              <button
                type="button"
                onClick={() => add(l.id)}
                onMouseEnter={() => setActiveId(l.id)}
                onMouseLeave={() => setActiveId(null)}
                onFocus={() => setActiveId(l.id)}
                onBlur={() => setActiveId(null)}
                className="flex w-full items-center gap-4 border-b py-2 text-left hover:bg-card"
              >
                <DistrictStamp arrondissement={l.arrondissement} coordonnees={l.coordonnees} className="size-16" />
                <span className="min-w-0 flex-1">
                  <span className="block font-display text-[1.75rem] font-extrabold leading-none">{l.nom}</span>
                  <span className="mt-1 block text-[0.95rem] text-muted-foreground">
                    {[streetOf(l.adresse), cityOf(l.arrondissement)].filter(Boolean).join(", ") || "Lyon"}
                  </span>
                </span>
                <span className="shrink-0 pr-1 text-right">
                  <span className="block font-semibold">{l.prix.fourchette}</span>
                  {l.note !== null && (
                    <span className="block text-[0.95rem] tabular-nums">{rating(l.note, locale)}/5</span>
                  )}
                </span>
              </button>
            </li>
          ))}
          {matches.length === 0 && <li className="py-3">{tCommon("no_results")}</li>}
        </ul>
      )}
    </div>
  );

  if (!facing) {
    return (
      <div className="lg:grid lg:min-h-[calc(100dvh-4rem)] lg:grid-cols-[minmax(0,1fr)_minmax(24rem,46vw)]">
        <div className="px-4 pb-16 pt-8 md:px-8 md:pt-10 lg:pl-[max(2rem,calc((100vw-84rem)/2+2rem))] lg:pr-10">
          <h1 className="mb-6 text-5xl md:text-6xl">{t("title")}</h1>
          {selected[0] && (
            <p className="night mb-6 flex items-center gap-4 pr-2">
              <DistrictStamp
                arrondissement={selected[0].arrondissement}
                coordonnees={selected[0].coordonnees}
                className="size-20"
              />
              <span className="min-w-0 flex-1 font-display text-3xl font-extrabold leading-none">
                {selected[0].nom}
              </span>
              <button
                type="button"
                onClick={() => setIds([])}
                aria-label={`${tLieu("remove_compare")} : ${selected[0].nom}`}
                className="grid size-11 shrink-0 place-items-center rounded-sm hover:bg-secondary"
              >
                <X className="size-5" />
              </button>
            </p>
          )}
          {search}
        </div>
        <aside className="night h-80 md:h-[30rem] lg:sticky lg:top-16 lg:h-[calc(100dvh-4rem)]">
          <CityPlan
            venues={matches}
            others={lieux}
            stops={selected}
            box={selected.length > 0 ? boxOfVenues([...selected, ...matches], { margin: 40, min: 220 }) : undefined}
            activeId={activeId}
            onActive={setActiveId}
            onPick={add}
            label={t("plan_pick")}
            className="h-full w-full"
          />
        </aside>
      </div>
    );
  }

  return (
    <div className="pb-24" style={{ "--n": selected.length } as React.CSSProperties}>
      <div className="mx-auto flex max-w-[84rem] items-end justify-between gap-4 px-4 pb-6 pt-8 md:px-8 md:pt-10">
        <h1 className="text-5xl md:text-6xl">{t("title")}</h1>
        <ShareButton title={t("title")} />
      </div>

      <div className="overflow-x-auto">
        <table className="block" data-testid="compare-table">
          <thead className="night block">
            {!duel && (
              <tr className="block h-64 md:h-80" aria-hidden="true">
                <td className="block h-full">{plan}</td>
              </tr>
            )}
            <tr className={`mx-auto grid max-w-[84rem] gap-x-4 px-4 md:gap-x-8 md:px-8 ${columns}`}>
              <td
                className={duel ? "order-first col-span-full h-64 md:order-2 md:col-span-1 md:h-96" : "hidden md:block"}
              >
                {duel && plan}
              </td>
              {selected.map((l, i) => (
                <th
                  key={l.id}
                  scope="col"
                  className={`flex flex-col py-5 text-left font-normal md:justify-center md:py-8 ${side(i)}`}
                >
                  <span className={`flex items-center gap-2 ${duel && i === 0 ? "md:flex-row-reverse" : ""}`}>
                    <span
                      className="grid size-8 place-items-center rounded-full bg-signal font-bold text-signal-foreground"
                      aria-hidden="true"
                    >
                      {i + 1}
                    </span>
                    <button
                      type="button"
                      onClick={() => setIds(selected.filter((s) => s.id !== l.id).map((s) => s.id))}
                      aria-label={`${tLieu("remove_compare")} : ${l.nom}`}
                      className="grid size-9 place-items-center rounded-sm hover:bg-secondary"
                    >
                      <X className="size-4" />
                    </button>
                  </span>
                  <Link
                    href={`/lieu/${l.slug}`}
                    className={`mt-2 font-display font-extrabold leading-[0.95] decoration-signal decoration-[3px] underline-offset-4 hover:underline ${
                      duel ? "text-4xl md:text-6xl" : "text-3xl md:text-4xl"
                    }`}
                  >
                    {l.nom}
                  </Link>
                  <span className="mt-2 text-muted-foreground">
                    {[l.type === "club" ? tLieu("type_club") : tLieu("type_bar"), cityOf(l.arrondissement)]
                      .filter(Boolean)
                      .join(", ")}
                  </span>
                </th>
              ))}
            </tr>
          </thead>
          <tbody className="mx-auto block max-w-[84rem] px-4 md:px-8">
            {apart !== null && (
              <tr className="block border-b py-3 text-center">
                <td className="block">{t("apart", { distance: formatDistance(apart, locale) })}</td>
              </tr>
            )}
            {known.map(({ label, value, best: winners, drawing }) => (
              <tr key={label} className={`grid items-start gap-x-4 gap-y-1 border-b py-4 md:gap-x-8 ${columns}`}>
                <th
                  scope="row"
                  className={`col-span-full font-normal text-muted-foreground md:col-span-1 ${duel ? "text-center md:order-2" : "text-left"}`}
                >
                  {label}
                </th>
                {selected.map((l, i) => {
                  const text = value(l);
                  const drawn = drawing?.(l, duel && i === 0);
                  return (
                    <td key={l.id} className={`min-w-0 ${side(i)}`}>
                      {text && (
                        <span
                          className={
                            winners?.has(l.id)
                              ? "bg-signal px-1.5 py-0.5 font-bold text-signal-foreground"
                              : "font-semibold"
                          }
                        >
                          {text}
                          {winners?.has(l.id) && <span className="sr-only"> ({t("best")})</span>}
                        </span>
                      )}
                      {drawn}
                      {!text && !drawn && <span className="text-muted-foreground">{t("unknown")}</span>}
                    </td>
                  );
                })}
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {selected.length < MAX && <div className="mx-auto mt-10 max-w-2xl px-4 md:px-8">{search}</div>}
    </div>
  );
}
