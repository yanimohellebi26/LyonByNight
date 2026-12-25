"use client";

import { useId, useState } from "react";
import { useLocale, useTranslations } from "next-intl";
import { Check, Copy } from "lucide-react";
import { Button } from "@/components/ui/button";
import { formatDay } from "@/lib/calendar/paris";
import { sortiesApi } from "@/lib/sorties/client";
import type { Gestion } from "@/lib/sorties/schema";
import { hasLink } from "@/lib/sorties/texte";
import { LIMITS, type SortieLieu, type SortiePublique } from "@/lib/sorties/types";
import { ClosedNote } from "./ClosedNote";
import { DayPicker } from "./DayPicker";
import { HourPicker } from "./HourPicker";
import { PlacePicker, toInput } from "./PlacePicker";
import { useCopy } from "./SharePanel";
import { CHOSEN, FIELD, LABEL, LINK, UNCHOSEN } from "./styles";

interface OrganiserProps {
  readonly sortie: SortiePublique;
  readonly cle: string;
  readonly onChange: (sortie: SortiePublique) => void;
}

function useManage({ sortie, cle, onChange }: OrganiserProps) {
  const t = useTranslations("sortie");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function manage(change: Gestion): Promise<boolean> {
    setBusy(true);
    setError(null);
    const result = await sortiesApi.manage(sortie.code, cle, change);
    setBusy(false);
    if (result.ok) onChange(result.data);
    else setError(t(`erreurs.${result.error}`));
    return result.ok;
  }
  return { busy, error, manage };
}

interface ChoiceProps {
  readonly title: string;
  readonly options: readonly { readonly id: string; readonly name: string; readonly votes: number }[];
  readonly chosen: string | null;
  readonly busy: boolean;
  readonly onChoose: (id: string | null) => void;
}

/** The proposed days or places, most wanted first, each with its votes as a bar. */
function Choice({ title, options, chosen, busy, onChoose }: ChoiceProps) {
  const t = useTranslations("sortie");
  const most = Math.max(1, ...options.map((o) => o.votes));
  return (
    <div role="group" aria-label={title}>
      <h3 className="mb-2 text-lg font-semibold">{title}</h3>
      <ul className="grid gap-1.5">
        {options.map(({ id, name, votes }) => (
          <li key={id}>
            <button
              type="button"
              disabled={busy}
              aria-pressed={chosen === id}
              onClick={() => onChoose(chosen === id ? null : id)}
              className={`relative grid min-h-12 w-full grid-cols-[minmax(0,1fr)_auto] items-center gap-3 border px-3 py-2 text-left text-lg transition-colors ${chosen === id ? `${CHOSEN} font-semibold` : UNCHOSEN}`}
            >
              {chosen !== id && (
                <span
                  aria-hidden="true"
                  className="absolute inset-y-0 left-0 -z-10 bg-secondary"
                  style={{ width: `${(votes / most) * 100}%` }}
                />
              )}
              <span className="[overflow-wrap:anywhere] first-letter:uppercase">{name}</span>
              <span className="text-base">{chosen === id ? t("chosen") : t("votes", { count: votes })}</span>
            </button>
          </li>
        ))}
      </ul>
    </div>
  );
}

/** Where the organiser settles the day and the place. Nothing to show when there is one of each. */
export function DecidePanel(props: OrganiserProps & { readonly children?: React.ReactNode }) {
  const { sortie, children } = props;
  const t = useTranslations("sortie");
  const locale = useLocale();
  const { busy, error, manage } = useManage(props);
  if (sortie.dates.length < 2 && sortie.lieux.length < 2) return null;

  const count = (kind: "dates" | "lieux", id: string) =>
    sortie.participants.filter((p) => p.reponse !== "non" && p.votes[kind].includes(id)).length;
  const byVotes = <T extends { votes: number }>(list: T[]) => list.sort((a, b) => b.votes - a.votes);

  return (
    <section aria-labelledby="decide" data-testid="decide">
      <h2 id="decide" className="text-3xl md:text-4xl">
        {t("decide")}
      </h2>
      <p className="mb-4 mt-1 text-muted-foreground">{t("decide_text")}</p>
      <div className="isolate space-y-6">
        {sortie.dates.length > 1 && (
          <Choice
            title={t("choose_day")}
            options={byVotes(
              sortie.dates.map((id) => ({
                id,
                name: formatDay(id, locale, { weekday: "long", day: "numeric", month: "long" }),
                votes: count("dates", id),
              }))
            )}
            chosen={sortie.dateRetenue}
            busy={busy}
            onChoose={(dateRetenue) => void manage({ dateRetenue })}
          />
        )}
        {sortie.lieux.length > 1 && (
          <Choice
            title={t("choose_place")}
            options={byVotes(sortie.lieux.map(({ id, nom }) => ({ id, name: nom, votes: count("lieux", id) })))}
            chosen={sortie.lieuRetenu}
            busy={busy}
            onChoose={(lieuRetenu) => void manage({ lieuRetenu })}
          />
        )}
      </div>
      <p role="alert" className="mt-2 font-semibold text-destructive empty:hidden">
        {error}
      </p>
      {children}
    </section>
  );
}

/** Edit, close, delete, and the private link to do it from another device. */
export function ManagePanel(props: OrganiserProps & { readonly today: string; readonly origin: string; readonly onDeleted: () => void }) {
  const { sortie, cle, today, origin, onDeleted } = props;
  const t = useTranslations("sortie");
  const { busy, error, manage } = useManage(props);
  const [editing, setEditing] = useState(false);
  const [asking, setAsking] = useState(false);
  const [deleteError, setDeleteError] = useState<string | null>(null);
  const [copied, copy] = useCopy();

  async function remove() {
    const result = await sortiesApi.remove(sortie.code, cle);
    if (result.ok || result.error === "introuvable") onDeleted();
    else setDeleteError(t(`erreurs.${result.error}`));
  }

  return (
    <section aria-labelledby="manage" data-testid="manage">
      <h2 id="manage" className="mb-3 text-3xl md:text-4xl">
        {t("manage")}
      </h2>
      {editing ? (
        <Editor
          sortie={sortie}
          today={today}
          busy={busy}
          error={error}
          onCancel={() => setEditing(false)}
          onSave={async (change) => {
            if (await manage(change)) setEditing(false);
          }}
        />
      ) : (
        <>
          <div className="flex flex-wrap gap-2">
            <Button size="lg" variant="outline" onClick={() => setEditing(true)}>
              {t("edit")}
            </Button>
            <Button size="lg" variant="outline" disabled={busy} onClick={() => void manage({ close: !sortie.close })}>
              {sortie.close ? t("reopen") : t("close")}
            </Button>
            {asking ? (
              <span role="group" aria-label={t("delete")} className="flex flex-wrap items-center gap-2">
                <Button size="lg" autoFocus onClick={() => void remove()} className="bg-destructive text-background">
                  {t("delete_confirm")}
                </Button>
                <Button size="lg" variant="ghost" onClick={() => setAsking(false)}>
                  {t("cancel")}
                </Button>
              </span>
            ) : (
              <Button size="lg" variant="outline" onClick={() => setAsking(true)} className="text-destructive">
                {t("delete")}
              </Button>
            )}
          </div>
          <p role="alert" className="mt-2 font-semibold text-destructive empty:hidden">
            {deleteError ?? error}
          </p>
          <p className="mt-4 max-w-[60ch]">{t("manage_link_text")}</p>
          <button
            type="button"
            onClick={() => copy(`${origin}/sortie/${sortie.code}#gestion=${cle}`)}
            className={`${LINK} gap-2`}
            data-testid="manage-link"
          >
            {copied ? <Check className="size-4" aria-hidden="true" /> : <Copy className="size-4" aria-hidden="true" />}
            <span aria-live="polite">{copied ? t("copied") : t("manage_link")}</span>
          </button>
        </>
      )}
    </section>
  );
}

interface EditorProps {
  readonly sortie: SortiePublique;
  readonly today: string;
  readonly busy: boolean;
  readonly error: string | null;
  readonly onSave: (change: Gestion) => Promise<void>;
  readonly onCancel: () => void;
}

function Editor({ sortie, today, busy, error, onSave, onCancel }: EditorProps) {
  const t = useTranslations("sortie");
  const id = useId();
  const [titre, setTitre] = useState(sortie.titre);
  const [mot, setMot] = useState(sortie.mot);
  const [heure, setHeure] = useState(sortie.heure);
  const [dates, setDates] = useState<string[]>([...sortie.dates]);
  const [lieux, setLieux] = useState<SortieLieu[]>([...sortie.lieux]);
  const [problem, setProblem] = useState<string | null>(null);

  function submit(e: React.FormEvent) {
    e.preventDefault();
    if (!titre.trim()) return setProblem(t("missing_title"));
    if (dates.length === 0) return setProblem(t("missing_day"));
    if (hasLink(titre) || hasLink(mot)) return setProblem(t("erreurs.lien"));
    setProblem(null);
    void onSave({ titre, mot, heure, dates, lieux: lieux.map(toInput) });
  }

  return (
    <form onSubmit={submit} noValidate className="space-y-6">
      <div>
        <label htmlFor={`${id}-title`} className={LABEL}>
          {t("outing_name")}
        </label>
        <input
          id={`${id}-title`}
          autoFocus
          value={titre}
          onChange={(e) => setTitre(e.target.value)}
          maxLength={LIMITS.titre}
          autoComplete="off"
          className={FIELD}
        />
      </div>
      <fieldset className="min-w-0">
        <legend className={LABEL}>{t("when")}</legend>
        <DayPicker today={today} value={dates} onChange={setDates} />
      </fieldset>
      <fieldset className="min-w-0">
        <legend className={LABEL}>{t("hour")}</legend>
        <HourPicker value={heure} onChange={setHeure} />
      </fieldset>
      <fieldset className="min-w-0">
        <legend className={LABEL}>{t("where")}</legend>
        <PlacePicker label={t("where")} value={lieux} onChange={setLieux} />
        {!sortie.evenement && <ClosedNote lieux={lieux} dates={dates} heure={heure} className="mt-3" />}
      </fieldset>
      <div>
        <label htmlFor={`${id}-note`} className={LABEL}>
          {t("note")}
        </label>
        <textarea
          id={`${id}-note`}
          value={mot}
          onChange={(e) => setMot(e.target.value)}
          maxLength={LIMITS.mot}
          rows={3}
          className={`${FIELD} resize-y py-2.5`}
        />
      </div>
      <p className="text-muted-foreground">{t("edit_votes_note")}</p>
      <p role="alert" className="font-semibold text-destructive empty:hidden">
        {problem ?? error}
      </p>
      <div className="flex gap-2">
        <Button type="submit" size="lg" disabled={busy}>
          {t("save")}
        </Button>
        <Button size="lg" variant="ghost" onClick={onCancel}>
          {t("cancel")}
        </Button>
      </div>
    </form>
  );
}
