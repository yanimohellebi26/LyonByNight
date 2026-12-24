"use client";

import { useId, useState } from "react";
import { useTranslations } from "next-intl";
import { Check, Plus, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { sortiesApi, type Keys, type Result } from "@/lib/sorties/client";
import { hasLink } from "@/lib/sorties/texte";
import { LIMITS, type Formule, type SortiePublique } from "@/lib/sorties/types";
import { CHOSEN, FIELD, UNCHOSEN } from "./styles";

export interface GroupProps {
  readonly sortie: SortiePublique;
  /** This browser's own answer: without one, it can only read */
  readonly mine: Keys | null;
  /** The organiser's key */
  readonly cle: string | null;
  readonly onChange: (sortie: SortiePublique) => void;
}

/** Sends one change at a time and says why it was refused. */
export function useGroupChange(onChange: (sortie: SortiePublique) => void) {
  const t = useTranslations("sortie");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  async function run(request: Promise<Result<SortiePublique>>): Promise<boolean> {
    setBusy(true);
    setError(null);
    const result = await request;
    setBusy(false);
    if (result.ok) onChange(result.data);
    else setError(t(`erreurs.${result.error}`));
    return result.ok;
  }
  return { busy, error, setError, run };
}

const IDEAS = {
  maison: ["drinks", "ice", "snacks", "cups", "speaker", "dessert"],
  cuisine: ["starter", "main_course", "cheese", "bread", "wine", "dessert"],
  "pique-nique": ["bread", "cheese", "fruit", "drinks", "blanket", "bin_bags"],
} as const satisfies Record<Formule, readonly string[]>;

/** Who brings what: one line per thing, one tap to take it. */
export function BringList({ sortie, mine, cle, onChange }: GroupProps) {
  const t = useTranslations("sortie");
  const id = useId();
  const [text, setText] = useState("");
  const { busy, error, setError, run } = useGroupChange(onChange);
  const { apports } = sortie;
  const names = new Map(sortie.participants.map((p) => [p.id, p.prenom]));
  const free = apports.filter((a) => !a.parId).length;
  const known = new Set(apports.map((a) => a.nom.toLowerCase()));
  const ideas = sortie.formule
    ? IDEAS[sortie.formule].map((key) => t(`bring_ideas.${key}`)).filter((name) => !known.has(name.toLowerCase()))
    : [];

  async function add(nom: string, jApporte: boolean) {
    if (!mine || !nom.trim()) return;
    if (hasLink(nom)) return setError(t("erreurs.lien"));
    if (await run(sortiesApi.bring(sortie.code, mine, nom.trim(), jApporte))) setText("");
  }

  return (
    <section aria-labelledby={`${id}-title`} data-testid="bring">
      <h2 id={`${id}-title`} className="text-3xl md:text-4xl">
        {t("bring")}
      </h2>
      <p className="mb-3 mt-1 text-lg">
        {apports.length === 0 ? t("bring_empty") : free > 0 ? t("bring_free", { count: free }) : t("bring_done")}
      </p>
      {apports.length > 0 && (
        <ul className="mb-5 border-t">
          {apports.map((a) => {
            const me = a.parId !== null && a.parId === mine?.id;
            const key = cle ?? (mine && [a.auteurId, a.parId].includes(mine.id) ? mine.cle : null);
            return (
              <li key={a.id} className="flex min-h-14 items-center gap-2 border-b py-1">
                <span className="min-w-0 flex-1 text-lg [overflow-wrap:anywhere]">{a.nom}</span>
                {a.parId && !me ? (
                  <span className="text-lg font-semibold">{names.get(a.parId)}</span>
                ) : mine ? (
                  <button
                    type="button"
                    disabled={busy}
                    aria-pressed={me}
                    aria-label={t("bring_take_label", { item: a.nom })}
                    onClick={() => void run(sortiesApi.take(sortie.code, mine, a.id, !me))}
                    className={`inline-flex min-h-11 items-center gap-1.5 rounded-sm border px-3 font-semibold ${me ? CHOSEN : UNCHOSEN}`}
                  >
                    {me && <Check className="size-4" aria-hidden="true" />}
                    {me ? t("bring_mine") : t("bring_take")}
                  </button>
                ) : (
                  <span className="text-muted-foreground">{t("bring_nobody")}</span>
                )}
                {key && (
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => void run(sortiesApi.unbring(sortie.code, a.id, key))}
                    aria-label={t("remove_item", { item: a.nom })}
                    className="-mr-2 grid size-11 shrink-0 place-items-center rounded-sm hover:bg-secondary"
                  >
                    <X className="size-4" aria-hidden="true" />
                  </button>
                )}
              </li>
            );
          })}
        </ul>
      )}
      {mine ? (
        <>
          {ideas.length > 0 && (
            <div role="group" aria-label={t("bring_ideas_label")} className="mb-3 flex flex-wrap gap-2">
              {ideas.map((name) => (
                <button
                  key={name}
                  type="button"
                  disabled={busy}
                  onClick={() => void add(name, false)}
                  className={`inline-flex min-h-11 items-center gap-1 rounded-sm border px-3 ${UNCHOSEN}`}
                >
                  <Plus className="size-4" aria-hidden="true" />
                  {name}
                </button>
              ))}
            </div>
          )}
          <form
            onSubmit={(e) => {
              e.preventDefault();
              void add(text, true);
            }}
            className="flex flex-wrap gap-2"
          >
            <label htmlFor={id} className="sr-only">
              {t("bring_label")}
            </label>
            <input
              id={id}
              value={text}
              onChange={(e) => setText(e.target.value)}
              maxLength={LIMITS.article}
              autoComplete="off"
              placeholder={t("bring_placeholder")}
              className={`${FIELD} min-w-40 flex-1`}
            />
            <Button type="submit" size="lg" disabled={busy || !text.trim()} className="h-12">
              {t("bring_add_mine")}
            </Button>
            <Button
              type="button"
              variant="outline"
              size="lg"
              disabled={busy || !text.trim()}
              onClick={() => void add(text, false)}
              className="h-12"
            >
              {t("bring_add")}
            </Button>
          </form>
        </>
      ) : (
        <p className="text-lg">{t("bring_first")}</p>
      )}
      {error && (
        <p role="alert" className="mt-2 font-semibold text-destructive">
          {error}
        </p>
      )}
    </section>
  );
}
