"use client";

import { useState } from "react";
import { useLocale, useTranslations } from "next-intl";
import { X } from "lucide-react";
import { formatDay } from "@/lib/calendar/paris";
import type { ParticipantPublic, SortiePublique } from "@/lib/sorties/types";

const GROUPS = [
  ["coming", (p) => p.reponse === "oui" && !p.aReconfirmer],
  ["to_confirm", (p) => p.aReconfirmer],
  ["maybe_coming", (p) => p.reponse === "peut-etre"],
  ["not_coming", (p) => p.reponse === "non"],
] as const satisfies readonly (readonly [string, (p: ParticipantPublic) => boolean])[];

interface WhoComesProps {
  readonly sortie: SortiePublique;
  readonly meId: string | null;
  /** The organiser can take an answer away */
  readonly onRemove?: (id: string) => void;
  /** What else the organiser can do about the people */
  readonly children?: React.ReactNode;
}

/** The names, by answer; the days that suit each one while the day is open. */
export function WhoComes({ sortie, meId, onRemove, children }: WhoComesProps) {
  const t = useTranslations("sortie");
  const locale = useLocale();
  const [asked, setAsked] = useState<string | null>(null);
  const openDays = sortie.dates.length > 1 && !sortie.dateRetenue;

  function detail(p: ParticipantPublic): string {
    if (p.id === sortie.organisateurId) return t("organises");
    if (!openDays || p.reponse === "non") return "";
    if (p.votes.dates.length === sortie.dates.length) return t("any_day");
    return (
      p.votes.dates.map((d) => formatDay(d, locale, { weekday: "short", day: "numeric" })).join(", ") || t("no_day")
    );
  }

  return (
    <section aria-labelledby="who" data-testid="who">
      <h2 id="who" className="mb-3 text-3xl md:text-4xl">
        {t("who")}
      </h2>
      <div className="space-y-6">
        {GROUPS.map(([key, belongs]) => {
          const people = sortie.participants.filter(belongs);
          if (people.length === 0) return null;
          return (
            <div key={key} data-testid={key}>
              <h3 className="flex items-baseline gap-2 border-b border-border pb-1 text-lg font-semibold">
                <span className="font-display text-3xl font-extrabold leading-none">{people.length}</span>
                {t(key, { count: people.length })}
              </h3>
              {key === "to_confirm" && <p className="mt-1 text-muted-foreground">{t("to_confirm_text")}</p>}
              <ul>
                {people.map((p) => (
                  <li key={p.id} className="flex min-h-11 items-center justify-between gap-3 border-b">
                    <span className="min-w-0 py-1.5 [overflow-wrap:anywhere]">
                      <span className={`text-lg ${p.id === meId ? "font-bold" : ""}`}>{p.prenom}</span>
                      {p.id === meId && <span className="text-muted-foreground"> {t("you")}</span>}
                    </span>
                    <span className="flex items-center gap-2 text-right text-muted-foreground">
                      {asked === p.id ? (
                        <button
                          type="button"
                          autoFocus
                          onBlur={() => setAsked(null)}
                          onClick={() => {
                            setAsked(null);
                            onRemove?.(p.id);
                          }}
                          className="min-h-11 font-semibold text-destructive underline underline-offset-4"
                        >
                          {t("remove_person_confirm", { name: p.prenom })}
                        </button>
                      ) : (
                        <>
                          {detail(p)}
                          {onRemove && p.id !== sortie.organisateurId && (
                            <button
                              type="button"
                              onClick={() => setAsked(p.id)}
                              aria-label={t("remove_person", { name: p.prenom })}
                              className="-mr-2 grid size-11 place-items-center rounded-sm hover:bg-secondary"
                            >
                              <X className="size-4" aria-hidden="true" />
                            </button>
                          )}
                        </>
                      )}
                    </span>
                  </li>
                ))}
              </ul>
            </div>
          );
        })}
      </div>
      {children}
    </section>
  );
}
