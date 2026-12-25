"use client";

import { useId, useState } from "react";
import { useTranslations } from "next-intl";
import { Check, Copy } from "lucide-react";
import { Button } from "@/components/ui/button";
import { sortiesApi } from "@/lib/sorties/client";
import type { Erreur } from "@/lib/sorties/erreurs";
import { hasContact, hasLink } from "@/lib/sorties/texte";
import { LIMITS, type SortiePublique } from "@/lib/sorties/types";
import { useCopy } from "./SharePanel";
import { FIELD, LABEL, LINK, UNCHOSEN } from "./styles";

/** The page as the person's own browser would open it. The key stays after "#", which is never sent. */
export const personalLink = (url: string, cle: string) => `${url}#moi=${cle}`;

interface HostToolsProps {
  readonly sortie: SortiePublique;
  readonly cle: string;
  readonly url: string;
  readonly onChange: (sortie: SortiePublique) => void;
}

/** For the organiser: someone without a phone, or someone who lost the way back to their answer. */
export function HostTools({ sortie, cle, url, onChange }: HostToolsProps) {
  const t = useTranslations("sortie");
  const id = useId();
  const [name, setName] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [made, setMade] = useState<{ readonly prenom: string; readonly cle: string } | null>(null);
  const [copied, copy] = useCopy();
  const others = sortie.participants.filter((p) => p.id !== sortie.organisateurId);

  const fail = (code: Erreur | "reseau") => setError(t(`erreurs.${code}`));

  async function add(e: React.FormEvent) {
    e.preventDefault();
    const prenom = name.trim();
    if (!prenom || busy) return;
    if (hasContact(prenom) || hasLink(prenom)) return fail("contact");
    setBusy(true);
    setError(null);
    const result = await sortiesApi.answer(sortie.code, { prenom, reponse: "oui", dates: [...sortie.dates] }, cle);
    setBusy(false);
    if (!result.ok) return fail(result.error);
    setName("");
    onChange(result.data.sortie);
  }

  async function renew({ id: who, prenom }: { id: string; prenom: string }) {
    setBusy(true);
    setError(null);
    setMade(null);
    const result = await sortiesApi.renewKey(sortie.code, who, cle);
    setBusy(false);
    if (result.ok) setMade({ prenom, cle: result.data.cle });
    else fail(result.error);
  }

  return (
    <div className="mt-6 space-y-1" data-testid="host-tools">
      <details>
        <summary className={`${LINK} cursor-pointer`}>{t("add_person")}</summary>
        <form onSubmit={(e) => void add(e)} className="pb-3 pt-1">
          <label htmlFor={`${id}-name`} className={LABEL}>
            {t("add_person_name")}
          </label>
          <div className="flex gap-2">
            <input
              id={`${id}-name`}
              value={name}
              onChange={(e) => {
                setName(e.target.value);
                setError(null);
              }}
              maxLength={LIMITS.prenom}
              autoComplete="off"
              className={FIELD}
            />
            <Button type="submit" size="lg" disabled={busy || !name.trim()}>
              {t("add_person_save")}
            </Button>
          </div>
          <p className="mt-2 text-muted-foreground">{t("add_person_text")}</p>
        </form>
      </details>
      {others.length > 0 && (
        <details>
          <summary className={`${LINK} cursor-pointer`}>{t("lost_link")}</summary>
          <div className="pb-3 pt-1">
            <p className="mb-2 max-w-[60ch]">{t("lost_link_text")}</p>
            <div role="group" aria-label={t("lost_link")} className="flex flex-wrap gap-2">
              {others.map((p) => (
                <button
                  key={p.id}
                  type="button"
                  disabled={busy}
                  onClick={() => void renew(p)}
                  className={`min-h-11 rounded-sm border px-3 ${UNCHOSEN}`}
                >
                  {p.prenom}
                </button>
              ))}
            </div>
            <div aria-live="polite">
              {made && (
                <button type="button" onClick={() => copy(personalLink(url, made.cle))} className={`${LINK} mt-2 gap-2`} data-testid="new-link">
                  {copied ? <Check className="size-4" aria-hidden="true" /> : <Copy className="size-4" aria-hidden="true" />}
                  {copied ? t("copied") : t("lost_link_copy", { name: made.prenom })}
                </button>
              )}
            </div>
          </div>
        </details>
      )}
      <p role="alert" className="font-semibold text-destructive empty:hidden">
        {error}
      </p>
    </div>
  );
}
