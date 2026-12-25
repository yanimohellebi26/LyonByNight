"use client";

import { useEffect, useMemo, useState } from "react";
import { useLocale, useTranslations } from "next-intl";
import { parseAsArrayOf, parseAsString, useQueryState } from "nuqs";
import { Search, X } from "lucide-react";
import { HoursBar, OpenState } from "@/components/guide/Hours";
import { useLabels } from "@/components/guide/useLabels";
import { StreetPlan } from "@/components/map/StreetPlan";
import { PlacePicture } from "@/components/guide/PlacePicture";
import { ShareButton } from "@/components/shared/ShareButton";
import { Link } from "@/i18n/navigation";
import { boxOfVenues } from "@/lib/geo/plan-view";
import { distanceBetween, formatDistance } from "@/lib/geo/route";
import { useDebounce } from "@/hooks/useDebounce";
import { useGuidePoints } from "@/hooks/useGuidePoints";
import { formatDay } from "@/lib/calendar/paris";
import { MAX, OFFERED, askFor } from "@/lib/guide/compare";
import { listInLanguage } from "@/lib/guide/english";
import { euros, placeLine } from "@/lib/guide/line";
import type { Lieu, LieuListe } from "@/types/guide";

/** The other places of the city are drawn from this zoom: from afar they would hide those offered. */
const OTHERS_ZOOM = 14;

/** Ids of the venues with the lowest score, unless they all share it or one of them is not known. */
function best(lieux: readonly Lieu[], score: (l: Lieu) => number): ReadonlySet<string> {
  const scores = lieux.map(score);
  if (scores.includes(Infinity)) return new Set();
  const min = Math.min(...scores);
  const ids = lieux.filter((l) => score(l) === min).map((l) => l.id);
  return new Set(ids.length === lieux.length ? [] : ids);
}

interface Row {
  readonly label: string;
  /** Null when the venue does not say; a row nobody fills is not shown. */
  readonly value: (l: Lieu) => React.ReactNode;
  readonly best?: ReadonlySet<string>;
  /** Drawn under the value */
  readonly drawing?: (l: Lieu) => React.ReactNode;
}

interface CompareProps {
  /** The places named in the address, whole, each under the id written there. */
  readonly named: readonly (readonly [id: string, lieu: Lieu])[];
  /** What is offered before anything is typed, and the search that gives it. */
  readonly first: { readonly asked: string; readonly lieux: readonly LieuListe[] };
}

export function Compare({ named, first: { asked: given, lieux: suggested } }: CompareProps) {
  const t = useTranslations("compare");
  const tLieu = useTranslations("lieu");
  const tGuide = useTranslations("guide");
  const tCommon = useTranslations("common");
  const locale = useLocale();
  const labels = useLabels();
  // The address holds the selection: a comparison is shared as a link.
  const [ids, setIds] = useQueryState("ids", parseAsArrayOf(parseAsString).withDefault([]));
  const [known, setKnown] = useState<ReadonlyMap<string, Lieu>>(() => new Map(named));
  const [query, setQuery] = useState("");
  const [matches, setMatches] = useState<{ readonly asked: string; readonly lieux: readonly LieuListe[] } | null>({
    asked: given,
    lieux: suggested,
  });
  const [activeId, setActiveId] = useState<string | null>(null);

  // Only the records compared are loaded, whole, and kept once they are.
  const missing = ids
    .slice(0, MAX)
    .filter((id) => !known.has(id))
    .join(",");
  useEffect(() => {
    if (!missing) return;
    const controller = new AbortController();
    Promise.all(
      missing.split(",").map((id) =>
        fetch(`/api/guide/${encodeURIComponent(id)}`, { signal: controller.signal })
          .then((r) => r.json())
          .then((json) => (json.success ? [[id, json.data as Lieu] as const] : [])),
      ),
    )
      .then((found) => setKnown((prev) => new Map([...prev, ...found.flat()])))
      .catch(() => {}); // Offline: the search stays, nothing to compare.
    return () => controller.abort();
  }, [missing]);

  const selected = useMemo(() => ids.slice(0, MAX).flatMap((id) => known.get(id) ?? []), [ids, known]);
  const facing = selected.length >= 2;
  const duel = selected.length === 2;

  const term = useDebounce(query.trim(), 250);
  const first = selected[0];
  const asked = askFor(term, first);
  const answered = matches?.asked === asked;
  useEffect(() => {
    if (answered) return;
    const controller = new AbortController();
    fetch(`/api/guide?${asked}`, { signal: controller.signal })
      .then((r) => r.json())
      .then((json) => setMatches({ asked, lieux: json.success ? json.data : [] }))
      .catch(() => {});
    return () => controller.abort();
  }, [asked, answered]);
  const offered = (matches?.lieux ?? []).filter((l) => !selected.some((s) => s.id === l.id)).slice(0, OFFERED);
  const [mapNear, setMapNear] = useState(false);
  const { points } = useGuidePoints(mapNear && !facing ? "" : null);

  const box = useMemo(() => boxOfVenues(selected, { margin: 90, min: 300 }), [selected]);
  const apart = duel ? distanceBetween(selected[0], selected[1]) : null;

  function add(id: string) {
    void setIds([...selected.map((s) => s.id), id]);
    setQuery("");
    setActiveId(null);
  }

  const pint = ({ tarif }: Lieu) =>
    tarif?.pinte &&
    `${euros(tarif.pinte, locale)} (${tGuide("read_on", { date: formatDay(tarif.releve_le, locale, { month: "long", year: "numeric" }) })})`;
  const yesNo = (value: boolean | null) => value !== null && tLieu(value ? "yes" : "no");
  const rows: Row[] = [
    {
      label: tLieu("cited_by"),
      value: (l) => l.guides.length > 0 && t("guides", { count: l.guides.length }),
      best: best(selected, (l) => -l.guides.length),
    },
    {
      label: t("pint"),
      value: (l) => pint(l),
      best: best(selected, (l) => l.prix.pinte ?? Infinity),
    },
    {
      label: tLieu("fee"),
      value: (l) => {
        const fee = l.visite?.tarif_plein_eur ?? l.tarif_min;
        return l.gratuit ? tLieu("free") : fee && euros(fee, locale);
      },
    },
    {
      label: tLieu("hours"),
      value: (l) => !l.ouvertures && l.horaires_texte,
      drawing: (l) =>
        l.ouvertures && (
          <span className="block">
            <OpenState lieu={l} />
            <HoursBar lieu={l} className="mt-2" />
          </span>
        ),
    },
    { label: tLieu("terrace"), value: (l) => yesNo(l.terrasse) },
    { label: tLieu("food"), value: (l) => yesNo(l.manger) },
    { label: tGuide("filter_wifi"), value: (l) => yesNo(l.wifi) },
    { label: tLieu("wheelchair"), value: (l) => yesNo(l.acces_fauteuil) },
    { label: tLieu("music"), value: (l) => listInLanguage(l.musique, locale) },
    { label: tLieu("mood"), value: (l) => listInLanguage(l.ambiance, locale) },
    { label: tLieu("address"), value: (l) => placeLine(l) },
  ];
  const filled = rows.filter((row) => selected.some((l) => row.value(l) || row.drawing?.(l)));

  // Two venues face each other across the labels; three or four stand side by side.
  const columns = duel
    ? "grid-cols-2 md:grid-cols-[minmax(0,1fr)_minmax(16rem,30%)_minmax(0,1fr)]"
    : "grid-cols-[repeat(var(--n),minmax(9rem,1fr))] md:grid-cols-[8rem_repeat(var(--n),minmax(9rem,1fr))]";
  const side = (i: number) => (duel && i === 0 ? "order-1 md:text-right" : duel ? "order-3" : "");

  const plan = (
    <StreetPlan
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
      {(query.trim() !== "" || !facing) && matches && (
        <ul className="mt-3 border-t border-border" data-testid="compare-matches">
          {offered.map((l) => (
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
                <PlacePicture
                  photo={l.photo}
                  univers={l.univers}
                  sizes="5rem"
                  className="size-16 shrink-0 rounded-lg"
                />
                <span className="min-w-0 flex-1">
                  <span className="block font-display text-[1.75rem] font-extrabold leading-none">{l.nom}</span>
                  <span className="mt-1 block text-[0.95rem] text-muted-foreground">
                    {[labels.kind(l), placeLine(l)].filter(Boolean).join(", ")}
                  </span>
                </span>
              </button>
            </li>
          ))}
          {offered.length === 0 && <li className="py-3">{tCommon("no_results")}</li>}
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
              <PlacePicture
                photo={selected[0].photo}
                univers={selected[0].univers}
                sizes="5rem"
                className="size-20 shrink-0 rounded-lg"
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
          <StreetPlan
            venues={offered}
            others={points}
            othersFrom={OTHERS_ZOOM}
            onNear={() => setMapNear(true)}
            stops={selected}
            box={selected.length > 0 ? boxOfVenues([...selected, ...offered], { margin: 40, min: 220 }) : undefined}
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
      <div className="mx-auto flex max-w-[84rem] flex-wrap items-end justify-between gap-x-4 gap-y-3 px-4 pb-6 pt-8 md:px-8 md:pt-10">
        <h1 className="text-5xl md:text-6xl">{t("title")}</h1>
        <div className="flex items-center gap-5">
          <Link
            href={`/sortie?lieux=${selected.map((l) => l.id).join(",")}`}
            className="flex min-h-11 items-center rounded-full bg-primary px-5 font-semibold text-primary-foreground"
          >
            {tGuide("vote")}
          </Link>
          <ShareButton title={t("title")} />
        </div>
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
                  <span className="mt-2 text-muted-foreground">{labels.kind(l)}</span>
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
            {filled.map(({ label, value, best: winners, drawing }) => (
              <tr key={label} className={`grid items-start gap-x-4 gap-y-1 border-b py-4 md:gap-x-8 ${columns}`}>
                <th
                  scope="row"
                  className={`col-span-full font-normal text-muted-foreground md:col-span-1 ${duel ? "text-center md:order-2" : "text-left"}`}
                >
                  {label}
                </th>
                {selected.map((l, i) => {
                  const text = value(l);
                  const drawn = drawing?.(l);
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
