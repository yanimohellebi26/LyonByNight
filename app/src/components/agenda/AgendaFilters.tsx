"use client";

import { useEffect, useRef, useState } from "react";
import { useTranslations } from "next-intl";
import { Search } from "lucide-react";
import { Chip } from "@/components/filters/Chip";
import { useAdresse } from "@/hooks/useAdresse";
import { CATEGORIES, CLES, QUAND_PAR_DEFAUT, QUANDS, ZONES_AGENDA, lireFiltres } from "@/lib/agenda/filtres";
import { zoneName } from "@/lib/guide/line";

const FIELD = "h-11 rounded-sm border border-input bg-card px-3 text-base";

/** Tonight, this weekend…: on the night sheet, next to the title. */
export function PeriodPicker() {
  const t = useTranslations("agenda");
  const { params, changer } = useAdresse(CLES);
  const { quand } = lireFiltres((c) => params[c as (typeof CLES)[number]]);
  return (
    <div role="group" aria-label={t("period")} className="grid w-full grid-cols-6 border border-input md:flex md:w-auto">
      {QUANDS.map((valeur, i) => (
        <button
          key={valeur}
          type="button"
          aria-pressed={quand === valeur}
          onClick={() => changer({ quand: valeur === QUAND_PAR_DEFAUT ? null : valeur })}
          className={`min-h-11 whitespace-nowrap px-2 text-base sm:px-4 ${i < 3 ? "col-span-2" : "col-span-3"} ${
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
  const [saisie, setSaisie] = useState(filtres.q);
  const envoi = useRef<ReturnType<typeof setTimeout>>(undefined);
  useEffect(() => () => clearTimeout(envoi.current), []);

  function chercher(texte: string) {
    setSaisie(texte);
    clearTimeout(envoi.current);
    envoi.current = setTimeout(() => changer({ q: texte.trim() || null }), 350);
  }

  return (
    <div aria-busy={enAttente} className="space-y-3">
      <div role="group" aria-label={t("categories")} className="flex flex-wrap gap-2">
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
      <div className="flex flex-wrap gap-2">
        <Chip on={filtres.gratuit} onClick={() => changer({ gratuit: filtres.gratuit ? null : "1" })}>
          {t("free")}
        </Chip>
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
