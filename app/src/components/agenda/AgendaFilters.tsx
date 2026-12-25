"use client";

import { useEffect, useRef, useState } from "react";
import { useTranslations } from "next-intl";
import { Search, SlidersHorizontal } from "lucide-react";
import { Chip } from "@/components/filters/Chip";
import { useAdresse } from "@/hooks/useAdresse";
import { useChosenInView } from "@/hooks/useChosenInView";
import { CATEGORIES, CLES, QUAND_PAR_DEFAUT, QUANDS, ZONES_AGENDA, lireFiltres } from "@/lib/agenda/filtres";
import { zoneName } from "@/lib/guide/line";

const FIELD = "h-11 rounded-sm border border-input bg-card px-3 text-base";

/** Tonight, this weekend…: on the night sheet, next to the title. */
export function PeriodPicker() {
  const t = useTranslations("agenda");
  const { params, changer } = useAdresse(CLES);
  const ligne = useChosenInView();
  const { quand } = lireFiltres((c) => params[c as (typeof CLES)[number]]);
  return (
    <div
      ref={ligne}
      role="group"
      aria-label={t("period")}
      className="scrollbar-hide flex w-full overflow-x-auto border border-input md:w-auto"
    >
      {QUANDS.map((valeur) => (
        <button
          key={valeur}
          type="button"
          aria-pressed={quand === valeur}
          onClick={() => changer({ quand: valeur === QUAND_PAR_DEFAUT ? null : valeur })}
          className={`min-h-11 shrink-0 whitespace-nowrap px-3.5 text-base sm:px-4 ${
            quand === valeur ? "bg-signal font-semibold text-signal-foreground" : "hover:bg-secondary"
          }`}
        >
          {t(`quand.${valeur}`)}
        </button>
      ))}
    </div>
  );
}

/** What, where, for how much. Every choice goes to the address, so a selection can be sent or saved. */
export function AgendaFilters() {
  const t = useTranslations("agenda");
  const { params, changer, enAttente } = useAdresse(CLES);
  const filtres = lireFiltres((c) => params[c as (typeof CLES)[number]]);
  const tGuide = useTranslations("guide");
  const ligne = useChosenInView();
  const [ouvert, setOuvert] = useState(false);
  const [saisie, setSaisie] = useState(filtres.q);
  const envoi = useRef<ReturnType<typeof setTimeout>>(undefined);
  useEffect(() => () => clearTimeout(envoi.current), []);

  function chercher(texte: string) {
    setSaisie(texte);
    clearTimeout(envoi.current);
    envoi.current = setTimeout(() => changer({ q: texte.trim() || null }), 350);
  }

  const caches = [filtres.zone, filtres.q].filter(Boolean).length;
  const gratuit = (
    <Chip on={filtres.gratuit} onClick={() => changer({ gratuit: filtres.gratuit ? null : "1" })}>
      {t("free")}
    </Chip>
  );

  return (
    <div aria-busy={enAttente} className="space-y-3">
      <div className="flex gap-2">
        <button
          type="button"
          aria-expanded={ouvert}
          aria-controls="agenda-filtres"
          onClick={() => setOuvert(!ouvert)}
          className={`flex min-h-11 shrink-0 items-center gap-2 rounded-sm border px-3 font-semibold md:hidden ${
            caches > 0 ? "border-signal bg-signal text-signal-foreground" : "border-input hover:bg-secondary"
          }`}
        >
          <SlidersHorizontal className="size-4" aria-hidden="true" />
          {tGuide("filters")}
          {caches > 0 && <span className="tabular-nums">{caches}</span>}
        </button>
        <div
          ref={ligne}
          role="group"
          aria-label={t("categories")}
          className="scrollbar-hide -mr-4 flex min-w-0 flex-1 gap-2 overflow-x-auto pr-4 *:shrink-0 md:mr-0 md:flex-wrap md:pr-0"
        >
          <span className="md:hidden">{gratuit}</span>
          {CATEGORIES.map((c) => {
            const on = filtres.categories.includes(c);
            const suite = on ? filtres.categories.filter((x) => x !== c) : [...filtres.categories, c];
            return (
              <Chip key={c} on={on} onClick={() => changer({ cat: suite.join(",") || null })}>
                {t(`cat.${c}`)}
              </Chip>
            );
          })}
        </div>
      </div>
      <div id="agenda-filtres" className={`flex-wrap gap-2 md:flex ${ouvert ? "flex" : "hidden"}`}>
        <span className="hidden md:block">{gratuit}</span>
        <select
          aria-label={t("zone")}
          value={filtres.zone ?? ""}
          onChange={(e) => changer({ zone: e.target.value || null })}
          className={`${FIELD} min-w-0 flex-1 sm:flex-none`}
        >
          <option value="">{t("zone_all")}</option>
          {ZONES_AGENDA.map((z) => (
            <option key={z} value={z}>
              {z === "metropole" ? t("zone_metropole") : zoneName(z)}
            </option>
          ))}
        </select>
        <div className="relative w-full sm:w-72">
          <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" aria-hidden="true" />
          <input
            type="search"
            aria-label={t("search")}
            placeholder={t("search")}
            value={saisie}
            onChange={(e) => chercher(e.target.value)}
            className={`${FIELD} w-full pl-9 placeholder:text-muted-foreground`}
          />
        </div>
      </div>
    </div>
  );
}
