"use client";

import { useId, useRef, useState } from "react";
import { useLocale, useTranslations } from "next-intl";
import { Check, Copy } from "lucide-react";
import { forgetSortie, lastName, rememberName, rememberSortie, useInBrowser } from "@/hooks/useMesSorties";
import { formatDay, longDay } from "@/lib/calendar/paris";
import { sortiesApi, type Keys } from "@/lib/sorties/client";
import type { Erreur } from "@/lib/sorties/erreurs";
import { hasContact, hasLink } from "@/lib/sorties/texte";
import { decided, LIMITS, REPONSES, type Reponse, type SortiePublique } from "@/lib/sorties/types";
import { personalLink } from "./HostTools";
import { useCopy } from "./SharePanel";
import { CHOSEN, FIELD, LABEL, LINK, UNCHOSEN } from "./styles";

interface AnswerFormProps {
  readonly sortie: SortiePublique;
  /** This browser's own answer, when it gave one */
  readonly mine: Keys | null;
  /** Address of the page, for the personal link */
  readonly url: string;
  readonly onChange: (sortie: SortiePublique) => void;
}

const LABELS = { oui: "yes", "peut-etre": "maybe", non: "no" } as const satisfies Record<Reponse, string>;

const toggled = (list: readonly string[], item: string) =>
  list.includes(item) ? list.filter((x) => x !== item) : [...list, item];

/**
 * Name, then one of three answers: the answer is the button that sends, so it
 * comes before the votes. Afterwards every tap is saved on its own.
 */
export function AnswerForm({ sortie, mine, url, onChange }: AnswerFormProps) {
  const t = useTranslations("sortie");
  const locale = useLocale();
  const id = useId();
  const inBrowser = useInBrowser();
  const saved = mine && sortie.participants.find((p) => p.id === mine.id);
  const nameRef = useRef<HTMLInputElement>(null);

  const [typedName, setTypedName] = useState<string | null>(null);
  /* Votes made before the first answer, or on their way to the server */
  const [draft, setDraft] = useState<{ reponse?: Reponse; dates?: readonly string[]; lieux?: readonly string[] }>({});
  const [error, setError] = useState<string | null>(null);
  /* The name is already on the page: it may be the same person on another phone */
  const [taken, setTaken] = useState(false);
  const [copied, copy] = useCopy();
  const [state, setState] = useState<"idle" | "saving" | "saved">("idle");
  const queue = useRef<Promise<unknown>>(Promise.resolve());
  const pending = useRef(0);

  const name = typedName ?? saved?.prenom ?? (inBrowser ? lastName() : "");
  /* A yes for another day than the one settled: the question is asked again. */
  const again = saved?.aReconfirmer && !draft.reponse ? decided(sortie).date : null;
  const reponse = draft.reponse ?? (again ? null : (saved?.reponse ?? null));
  const dates = draft.dates ?? saved?.votes.dates ?? [];
  const lieux = draft.lieux ?? saved?.votes.lieux ?? [];
  const openDays = sortie.dates.length > 1 && !sortie.dateRetenue;
  const openPlaces = sortie.lieux.length > 1 && !sortie.lieuRetenu;

  const fail = (code: Erreur | "reseau") => {
    setError(t(`erreurs.${code}`));
    setTaken(code === "prenom_pris" && !saved);
    setState("idle");
    if (code === "prenom_pris" || code === "contact") nameRef.current?.focus();
    if (code === "introuvable") forgetSortie(sortie.code);
  };

  function nameProblem(value: string): string | null {
    if (!value.trim()) return t("missing_name");
    return hasContact(value) || hasLink(value) ? t("erreurs.contact") : null;
  }

  /** One request at a time, in the order of the taps. */
  function save(change: { prenom?: string; reponse?: Reponse; dates?: readonly string[]; lieux?: readonly string[] }) {
    if (!mine) return;
    setError(null);
    setState("saving");
    pending.current++;
    queue.current = queue.current.then(async () => {
      const result = await sortiesApi.change(sortie.code, mine, {
        ...change,
        dates: change.dates && [...change.dates],
        lieux: change.lieux && [...change.lieux],
      });
      pending.current--;
      if (!result.ok) {
        setDraft({});
        return fail(result.error);
      }
      onChange(result.data);
      if (pending.current === 0) {
        setDraft({});
        setState("saved");
      }
    });
  }

  async function answer(choice: Reponse) {
    setDraft((d) => ({ ...d, reponse: choice }));
    if (saved) return save({ reponse: choice });

    const problem = nameProblem(name);
    if (problem) {
      setError(problem);
      nameRef.current?.focus();
      return;
    }
    if (state === "saving") return;
    setError(null);
    setState("saving");
    const result = await sortiesApi.answer(sortie.code, {
      prenom: name.trim(),
      reponse: choice,
      dates: [...dates],
      lieux: [...lieux],
    });
    if (!result.ok) return fail(result.error);
    rememberName(name.trim());
    rememberSortie(result.data.sortie, { participant: result.data.participant });
    onChange(result.data.sortie);
    setDraft({});
    setState("saved");
  }

  function vote(kind: "dates" | "lieux", item: string) {
    const next = toggled(kind === "dates" ? dates : lieux, item);
    setDraft((d) => ({ ...d, [kind]: next }));
    if (saved) save({ [kind]: next });
  }

  function saveName() {
    if (!saved || typedName === null || typedName.trim() === saved.prenom) return;
    const problem = nameProblem(typedName);
    if (problem) return setError(problem);
    rememberName(typedName.trim());
    save({ prenom: typedName.trim() });
  }

  const votes = (kind: "dates" | "lieux", item: string) =>
    sortie.participants.filter(
      (p) => p.reponse !== "non" && p.id !== mine?.id && p.votes[kind].includes(item)
    ).length + (saved && reponse !== "non" && (kind === "dates" ? dates : lieux).includes(item) ? 1 : 0);

  const status = error || again
    ? null
    : state === "saving"
      ? t("saving")
      : saved && reponse !== "non" && openDays && dates.length === 0
        ? t("saved_pick_day")
        : saved
          ? t("saved")
          : dates.length + lieux.length > 0
            ? t("votes_hint")
            : null;

  if (sortie.close) {
    return (
      <div>
        <h2 className="text-3xl md:text-4xl">{t("closed_title")}</h2>
        <p className="mt-2 text-lg">{saved ? t(saved.aReconfirmer ? "closed_other_day" : `closed_${LABELS[saved.reponse]}`) : t("closed_text")}</p>
      </div>
    );
  }

  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        // Enter in the name field sends the answer already tapped.
        if (saved) saveName();
        else if (reponse) void answer(reponse);
        else setError(t("missing_answer"));
      }}
      className="space-y-6"
      data-testid="answer-form"
    >
      {again && (
        <p role="status" className="border-l-4 border-signal pl-4 text-lg" data-testid="reconfirm">
          {t("confirm_day", { date: longDay(again, locale) })}
        </p>
      )}
      <div>
        <label htmlFor={`${id}-name`} className={LABEL}>
          {t("your_name")}
        </label>
        <input
          ref={nameRef}
          id={`${id}-name`}
          value={name}
          onChange={(e) => {
            setTypedName(e.target.value);
            setError(null);
            setTaken(false);
          }}
          onBlur={saveName}
          maxLength={LIMITS.prenom}
          autoComplete="given-name"
          enterKeyHint="send"
          placeholder={t("name_placeholder")}
          aria-invalid={Boolean(error)}
          aria-describedby={`${id}-status`}
          className={FIELD}
        />
        <div role="group" aria-label={t("your_answer")} className="mt-3 grid grid-cols-3 gap-1.5">
          {REPONSES.map((choice) => (
            <button
              key={choice}
              type="button"
              aria-pressed={reponse === choice}
              onClick={() => void answer(choice)}
              className={`flex min-h-14 items-center justify-center gap-1.5 border-2 px-1 text-lg font-semibold leading-tight transition-colors ${
                reponse === choice ? CHOSEN : "border-primary hover:bg-secondary"
              }`}
            >
              {saved && reponse === choice && <Check className="size-5 shrink-0" strokeWidth={3} aria-hidden="true" />}
              {again && choice === "oui" ? t("yes_anyway") : t(LABELS[choice])}
            </button>
          ))}
        </div>
        <div id={`${id}-status`} aria-live="polite" className="mt-2 min-h-6">
          {error ? <p className="font-semibold text-destructive">{error}</p> : <p className="text-muted-foreground">{status}</p>}
          {taken && <p className="mt-2 border-l-4 border-signal pl-4">{t("me_elsewhere", { name: sortie.organisateur })}</p>}
        </div>
        {mine && saved && mine.id !== sortie.organisateurId && (
          <div className="mt-1">
            <button type="button" onClick={() => copy(personalLink(url, mine.cle))} className={`${LINK} gap-2`} data-testid="my-link">
              {copied ? <Check className="size-4" aria-hidden="true" /> : <Copy className="size-4" aria-hidden="true" />}
              <span aria-live="polite">{copied ? t("copied") : t("my_link")}</span>
            </button>
            <p className="text-muted-foreground">{t("my_link_text")}</p>
          </div>
        )}
      </div>

      {openDays && (
        <fieldset className="min-w-0">
          <legend className={LABEL}>{t("which_days")}</legend>
          <div className="grid grid-cols-[repeat(auto-fill,minmax(5rem,1fr))] gap-1.5">
            {sortie.dates.map((day) => {
              const picked = dates.includes(day);
              const count = votes("dates", day);
              const part = (options: Intl.DateTimeFormatOptions) => formatDay(day, locale, options);
              return (
                <button
                  key={day}
                  type="button"
                  aria-pressed={picked}
                  aria-label={t("vote_label", { option: part({ weekday: "long", day: "numeric", month: "long" }), count })}
                  onClick={() => vote("dates", day)}
                  className={`grid justify-items-center border px-1 py-2 transition-colors ${picked ? CHOSEN : UNCHOSEN}`}
                >
                  <span>{part({ weekday: "short" }).replace(".", "")}</span>
                  <span className="font-display text-5xl font-extrabold leading-[0.9]">{Number(day.slice(8))}</span>
                  <span>{part({ month: "short" })}</span>
                  <span className={`mt-1 text-sm ${count > 0 ? "font-bold" : picked ? "" : "text-muted-foreground"}`}>
                    {t("votes", { count })}
                  </span>
                </button>
              );
            })}
          </div>
        </fieldset>
      )}

      {openPlaces && (
        <fieldset className="min-w-0">
          <legend className={LABEL}>{t("which_places")}</legend>
          <div className="grid gap-1.5">
            {sortie.lieux.map((lieu) => {
              const picked = lieux.includes(lieu.id);
              const count = votes("lieux", lieu.id);
              return (
                <button
                  key={lieu.id}
                  type="button"
                  aria-pressed={picked}
                  onClick={() => vote("lieux", lieu.id)}
                  className={`grid grid-cols-[minmax(0,1fr)_auto] items-center gap-3 border px-3 py-2 text-left transition-colors ${picked ? CHOSEN : UNCHOSEN}`}
                >
                  <span className="min-w-0">
                    <span className="block font-display text-[1.7rem] font-extrabold leading-none">{lieu.nom}</span>
                    {lieu.adresse && <span className="block truncate text-[0.95rem]">{lieu.adresse}</span>}
                  </span>
                  <span className={count > 0 ? "font-bold" : ""}>{t("votes", { count })}</span>
                </button>
              );
            })}
          </div>
        </fieldset>
      )}
    </form>
  );
}
