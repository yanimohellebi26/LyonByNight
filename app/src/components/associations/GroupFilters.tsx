"use client";

import { useLocale, useTranslations } from "next-intl";
import { Chip } from "@/components/filters/Chip";
import { useAdresse } from "@/hooks/useAdresse";
import { CLES_GROUPES, lireFiltresGroupes } from "@/lib/agenda/rendez-vous";
import { weekday } from "@/lib/guide/line";
import { THEMES } from "@/types/associations";

export function GroupFilters() {
  const t = useTranslations("student_life");
  const locale = useLocale();
  const { params, changer, enAttente } = useAdresse(CLES_GROUPES);
  const f = lireFiltresGroupes((c) => params[c as (typeof CLES_GROUPES)[number]]);

  return (
    <div aria-busy={enAttente} className="space-y-3">
      <div role="group" aria-label={t("theme")} className="flex flex-wrap gap-2">
        <Chip on={!f.theme} onClick={() => changer({ theme: null })}>
          {t("theme_all")}
        </Chip>
        {THEMES.map((theme) => (
          <Chip key={theme} on={f.theme === theme} onClick={() => changer({ theme: f.theme === theme ? null : theme })}>
            {t(`themes.${theme}`)}
          </Chip>
        ))}
      </div>
      <div className="flex flex-wrap gap-2">
        <Chip on={f.ouvert} onClick={() => changer({ ouvert: f.ouvert ? null : "1" })}>
          {t("open")}
        </Chip>
        <Chip on={f.gratuit} onClick={() => changer({ gratuit: f.gratuit ? null : "1" })}>
          {t("free")}
        </Chip>
        <Chip on={f.sansFrancais} onClick={() => changer({ langue: f.sansFrancais ? null : "1" })}>
          {t("no_french")}
        </Chip>
        <select
          aria-label={t("day")}
          value={f.jour ?? ""}
          onChange={(e) => changer({ jour: e.target.value || null })}
          className="h-11 rounded-sm border border-input bg-card px-3 text-base first-letter:uppercase"
        >
          <option value="">{t("day_all")}</option>
          {[1, 2, 3, 4, 5, 6, 7].map((j) => {
            const nom = weekday(j - 1, locale);
            return (
              <option key={j} value={j}>
                {nom.charAt(0).toUpperCase() + nom.slice(1)}
              </option>
            );
          })}
        </select>
      </div>
    </div>
  );
}
