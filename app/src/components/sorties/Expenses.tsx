"use client";

import { useId, useRef, useState } from "react";
import { useLocale, useTranslations } from "next-intl";
import { Check, ReceiptText, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { sortiesApi } from "@/lib/sorties/client";
import { ecarts, euros, lireMontant, partager, refaire, sharers, type Remboursement } from "@/lib/sorties/partage";
import { reduirePhoto } from "@/lib/sorties/photo";
import { presents } from "@/lib/sorties/presence";
import { hasLink } from "@/lib/sorties/texte";
import { LIMITS, type Article, type DepensePublique, type ParticipantPublic } from "@/lib/sorties/types";
import { useGroupChange, type GroupProps } from "./BringList";
import { CHOSEN, FIELD, LABEL, LINK, UNCHOSEN } from "./styles";

const SUMMARY = "flex min-h-11 cursor-pointer items-center underline underline-offset-4";

/** What was bought, what each one owes, and who pays whom back. The receipt fills the form, the buyer checks it. */
export function Expenses({ sortie, mine, cle, onChange }: GroupProps) {
  const t = useTranslations("sortie");
  const locale = useLocale();
  const id = useId();
  const file = useRef<HTMLInputElement>(null);
  const [unfolded, setUnfolded] = useState(false);
  const [open, setOpen] = useState(false);
  const [scanning, setScanning] = useState(false);
  const [what, setWhat] = useState("");
  const [amount, setAmount] = useState("");
  const [lines, setLines] = useState<readonly Article[]>([]);
  /* Null until the buyer touches it: everyone who is coming */
  const [chosen, setChosen] = useState<string[] | null>(null);
  const { busy, error, setError, run } = useGroupChange(onChange);

  const { participants } = sortie;
  const depenses = sortie.depenses.filter((d) => !d.remboursement);
  const refunds = sortie.depenses.filter((d) => d.remboursement);
  const { total, soldes, remboursements } = partager(sortie);
  const name = (who: string) => (who === mine?.id ? t("message_by_you") : (participants.find((p) => p.id === who)?.prenom ?? ""));
  const list = (names: readonly string[]) => new Intl.ListFormat(locale === "en" ? "en-GB" : "fr-FR").format(names);
  const pour = chosen ?? presents(participants).map((p) => p.id);
  const billable = (already: readonly string[]) => participants.filter((p) => p.reponse !== "non" || already.includes(p.id));
  /** The buyer and the organiser change an expense. */
  const keyFor = (d: DepensePublique) => cle ?? (d.payeurId === mine?.id ? mine.cle : null);

  /* One figure for all when every expense has the same people. */
  const groups = depenses.map((d) => sharers(d, participants).map((p) => p.id));
  const same = groups[0]?.length > 0 && groups.every((g) => g.join() === groups[0].join()) ? groups[0] : null;
  /* Answers that came after an expense: said, never applied alone. */
  const stale = depenses.filter((d) => Object.values(ecarts(d, participants)).some((people) => people.length > 0));
  const names = (kind: "manquent" | "partis") => [...new Set(stale.flatMap((d) => ecarts(d, participants)[kind].map((p) => p.prenom)))];
  const [late, left] = [names("manquent"), names("partis")];

  async function redo() {
    for (const d of stale) {
      const key = keyFor(d);
      if (key && !(await run(sortiesApi.shareSpend(sortie.code, d.id, key, refaire(d, participants))))) return;
    }
  }

  const fallback = sortie.formule ? t("spend_default") : t("spend_default_other");
  const money = (cents: number) => euros(cents, locale);
  const plain = (cents: number) => (cents / 100).toFixed(2).replace(".", locale === "en" ? "." : ",");
  const sum = lines.reduce((s, l) => s + l.centimes, 0);
  const cents = lireMontant(amount);

  const refundText = (r: Remboursement) =>
    t.rich("spend_refund", {
      from: name(r.de),
      to: name(r.a),
      amount: money(r.centimes),
      b: (text) => <b className="tabular-nums">{text}</b>,
    });

  function reset() {
    setOpen(false);
    setChosen(null);
    setWhat("");
    setAmount("");
    setLines([]);
    setError(null);
  }

  async function scan(photo: File) {
    if (!mine) return;
    setScanning(true);
    setError(null);
    const small = await reduirePhoto(photo).catch(() => null);
    const result = small ? await sortiesApi.scan(sortie.code, mine, small) : null;
    setScanning(false);
    if (!result?.ok) return setError(t(`erreurs.${result ? result.error : "ticket_illisible"}`));
    setWhat(result.data.magasin || fallback);
    setAmount(plain(result.data.centimes));
    setLines(result.data.articles);
    setOpen(true);
  }

  async function save(e: React.FormEvent) {
    e.preventDefault();
    if (!mine) return;
    if (!cents) return setError(t("spend_missing"));
    if (hasLink(what)) return setError(t("erreurs.lien"));
    const saved = await run(
      sortiesApi.spend(sortie.code, mine, {
        libelle: what.trim() || fallback,
        centimes: cents,
        articles: [...lines],
        ...(chosen && { pour: chosen }),
      }),
    );
    if (saved) reset();
  }

  if (!sortie.formule && depenses.length === 0 && !unfolded) {
    return mine ? (
      <section aria-label={t("spend_other")} data-testid="expenses">
        <Button size="lg" variant="outline" onClick={() => setUnfolded(true)}>
          <ReceiptText aria-hidden="true" />
          {t("spend_other")}
        </Button>
      </section>
    ) : null;
  }

  return (
    <section aria-labelledby={`${id}-title`} data-testid="expenses">
      <h2 id={`${id}-title`} className="text-3xl md:text-4xl">
        {sortie.formule ? t("spend") : t("spend_other")}
      </h2>
      <p className="mb-3 mt-1 text-lg">{t("spend_text")}</p>

      {depenses.length > 0 && (
        <>
          <ul className="border-t">
            {depenses.map((d) => {
              const key = keyFor(d);
              const among = sharers(d, participants);
              return (
                <li key={d.id} className="border-b py-2">
                  <div className="flex items-center gap-2">
                    <p className="min-w-0 flex-1 text-lg [overflow-wrap:anywhere]">
                      <span className="font-semibold">{d.libelle}</span>
                      <span className="block text-base text-muted-foreground">{d.payeurId === mine?.id ? t("spend_paid_by_you") : t("spend_paid_by", { name: name(d.payeurId) })}</span>
                    </p>
                    <span className="text-lg font-semibold tabular-nums">{money(d.centimes)}</span>
                    {key && (
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => void run(sortiesApi.unspend(sortie.code, d.id, key))}
                        aria-label={t("remove_item", { item: d.libelle })}
                        className="-mr-2 grid size-11 shrink-0 place-items-center rounded-sm hover:bg-secondary"
                      >
                        <X className="size-4" aria-hidden="true" />
                      </button>
                    )}
                  </div>
                  <details>
                    <summary className={SUMMARY}>{t("spend_for", { count: among.length })}</summary>
                    {key ? (
                      <People
                        people={billable(among.map((p) => p.id))}
                        chosen={among.map((p) => p.id)}
                        disabled={busy}
                        onChange={(pour) => void run(sortiesApi.shareSpend(sortie.code, d.id, key, pour))}
                      />
                    ) : (
                      <p className="pb-2">{list(among.map((p) => p.prenom))}</p>
                    )}
                  </details>
                  {d.articles.length > 0 && (
                    <details>
                      <summary className={SUMMARY}>{t("spend_lines", { count: d.articles.length })}</summary>
                      <Lines lines={d.articles} money={money} />
                    </details>
                  )}
                </li>
              );
            })}
          </ul>
          <dl className="mt-4 grid grid-cols-2 gap-4" data-testid="share">
            <div>
              <dt>{t("spend_total")}</dt>
              <dd className="font-display text-4xl font-extrabold leading-none tabular-nums">{money(total)}</dd>
            </div>
            {same && (!mine || same.includes(mine.id)) ? (
              <div>
                <dt>{t("spend_each", { count: same.length })}</dt>
                <dd className="font-display text-4xl font-extrabold leading-none tabular-nums">{money(Math.ceil(total / same.length))}</dd>
              </div>
            ) : (
              mine && (
                <div>
                  <dt>{t("spend_yours")}</dt>
                  <dd className="font-display text-4xl font-extrabold leading-none tabular-nums">
                    {money(soldes.find((s) => s.id === mine.id)?.part ?? 0)}
                  </dd>
                </div>
              )
            )}
          </dl>
          {(late.length > 0 || left.length > 0) && (
            <div role="status" className="mt-4 border-l-4 border-signal pl-4 text-lg" data-testid="split-notice">
              {late.length > 0 && <p>{t("spend_late", { names: list(late), count: late.length })}</p>}
              {left.length > 0 && <p>{t("spend_left", { names: list(left), count: left.length })}</p>}
              {stale.some(keyFor) ? (
                <button type="button" disabled={busy} onClick={() => void redo()} className={LINK}>
                  {t("spend_redo")}
                </button>
              ) : (
                <p className="text-base text-muted-foreground">{t("spend_redo_who", { name: sortie.organisateur })}</p>
              )}
            </div>
          )}
          {remboursements.length > 0 && (
            <ul className="mt-4 border-l-4 border-signal pl-4 text-lg" data-testid="refunds">
              {remboursements.map((r) => {
                const key = cle ?? (mine && [r.de, r.a].includes(mine.id) ? mine.cle : null);
                return (
                  <li key={`${r.de}-${r.a}`} className="flex min-h-12 flex-wrap items-center justify-between gap-x-4">
                    <span>{refundText(r)}</span>
                    {key && (
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => void run(sortiesApi.payBack(sortie.code, key, r))}
                        aria-label={t("spend_paid_back_label", { from: name(r.de), to: name(r.a) })}
                        className={`min-h-11 rounded-sm border px-3 text-base font-semibold ${UNCHOSEN}`}
                      >
                        {t("spend_paid_back")}
                      </button>
                    )}
                  </li>
                );
              })}
            </ul>
          )}
          {refunds.length > 0 && (
            <ul className="mt-4 text-lg" data-testid="paid-back">
              {refunds.map((d) => {
                const to = d.pour?.[0] ?? "";
                const key = cle ?? (mine && [d.payeurId, to].includes(mine.id) ? mine.cle : null);
                return (
                  <li key={d.id} className="flex min-h-11 items-center gap-2 text-muted-foreground">
                    <Check className="size-5 shrink-0" aria-hidden="true" />
                    <span className="flex-1">{refundText({ de: d.payeurId, a: to, centimes: d.centimes })}</span>
                    {key && (
                      <button type="button" disabled={busy} onClick={() => void run(sortiesApi.unspend(sortie.code, d.id, key))} className={LINK}>
                        {t("cancel")}
                      </button>
                    )}
                  </li>
                );
              })}
            </ul>
          )}
          {remboursements.length === 0 && refunds.length > 0 && <p className="mt-2 text-lg font-semibold">{t("spend_settled")}</p>}
          <p className="mt-3 max-w-[60ch] text-muted-foreground">{t("spend_note")}</p>
        </>
      )}

      {!mine ? (
        <p className="mt-4 text-lg">{sortie.passee ? t("over_first", { name: sortie.organisateur }) : t("spend_first")}</p>
      ) : (
        <div className="mt-5">
          <input
            ref={file}
            type="file"
            accept="image/*"
            hidden
            onChange={(e) => {
              const photo = e.target.files?.[0];
              e.target.value = "";
              if (photo) void scan(photo);
            }}
          />
          {open ? (
            <form onSubmit={(e) => void save(e)} noValidate className="space-y-4 border border-input p-4" data-testid="spend-form">
              {lines.length > 0 && (
                <div>
                  <p className="mb-2 font-semibold">{t("spend_check")}</p>
                  <Lines
                    lines={lines}
                    money={money}
                    remove={(i) => {
                      const left = lines.filter((_, k) => k !== i);
                      // The total follows only when it was the sum of the lines.
                      if (cents === sum) setAmount(plain(sum - lines[i].centimes));
                      setLines(left);
                    }}
                    removeLabel={(item) => t("remove_item", { item })}
                  />
                  {cents !== null && cents !== sum && (
                    <p className="mt-2 font-semibold">{t("spend_gap", { lines: money(sum), total: money(cents) })}</p>
                  )}
                </div>
              )}
              <div className="grid grid-cols-[minmax(0,1fr)_8rem] gap-3">
                <div>
                  <label htmlFor={`${id}-what`} className={LABEL}>
                    {t("spend_what")}
                  </label>
                  <input
                    id={`${id}-what`}
                    value={what}
                    onChange={(e) => setWhat(e.target.value)}
                    maxLength={LIMITS.article}
                    autoComplete="off"
                    placeholder={fallback}
                    className={FIELD}
                  />
                </div>
                <div>
                  <label htmlFor={`${id}-amount`} className={LABEL}>
                    {t("spend_amount")}
                  </label>
                  <input
                    id={`${id}-amount`}
                    value={amount}
                    onChange={(e) => {
                      setAmount(e.target.value);
                      setError(null);
                    }}
                    inputMode="decimal"
                    autoComplete="off"
                    placeholder={plain(0)}
                    className={`${FIELD} tabular-nums`}
                  />
                </div>
              </div>
              <details>
                <summary className={SUMMARY}>{t("spend_for", { count: pour.length })}</summary>
                <People people={billable([])} chosen={pour} onChange={setChosen} />
              </details>
              <div className="flex flex-wrap items-center gap-x-5 gap-y-2">
                <Button type="submit" size="lg" disabled={busy}>
                  {t("spend_save")}
                </Button>
                <button type="button" onClick={reset} className={LINK}>
                  {t("cancel")}
                </button>
              </div>
            </form>
          ) : (
            <>
              <div className="flex flex-wrap gap-2">
                <Button size="lg" disabled={scanning} onClick={() => file.current?.click()}>
                  <ReceiptText aria-hidden="true" />
                  {scanning ? t("spend_scanning") : t("spend_scan")}
                </Button>
                <Button size="lg" variant="outline" disabled={scanning} onClick={() => setOpen(true)}>
                  {t("spend_type")}
                </Button>
              </div>
              <p className="mt-2 max-w-[60ch] text-muted-foreground">{t("spend_privacy")}</p>
            </>
          )}
          <p role="alert" className="mt-2 font-semibold text-destructive empty:hidden">
            {error}
          </p>
        </div>
      )}
    </section>
  );
}

interface PeopleProps {
  readonly people: readonly ParticipantPublic[];
  readonly chosen: readonly string[];
  readonly disabled?: boolean;
  readonly onChange: (chosen: string[]) => void;
}

/** Who shares an expense: one tap each, always at least one. */
function People({ people, chosen, disabled, onChange }: PeopleProps) {
  const t = useTranslations("sortie");
  return (
    <div role="group" aria-label={t("spend_who")} className="flex flex-wrap gap-2 pb-2">
      {people.map((p) => {
        const on = chosen.includes(p.id);
        const unsure = p.aReconfirmer ? t("to_confirm") : p.reponse === "peut-etre" ? t("maybe_coming") : null;
        return (
          <button
            key={p.id}
            type="button"
            aria-pressed={on}
            disabled={disabled || (on && chosen.length === 1)}
            onClick={() => onChange(on ? chosen.filter((x) => x !== p.id) : [...chosen, p.id])}
            className={`inline-flex min-h-11 items-center gap-1.5 rounded-sm border px-3 ${on ? CHOSEN : UNCHOSEN}`}
          >
            {on && <Check className="size-4" aria-hidden="true" />}
            {p.prenom}
            {unsure && <span className="text-sm">({unsure})</span>}
          </button>
        );
      })}
    </div>
  );
}

interface LinesProps {
  readonly lines: readonly Article[];
  readonly money: (cents: number) => string;
  readonly remove?: (index: number) => void;
  readonly removeLabel?: (item: string) => string;
}

function Lines({ lines, money, remove, removeLabel }: LinesProps) {
  return (
    <ul className="max-h-80 overflow-y-auto" tabIndex={0}>
      {lines.map((line, i) => (
        <li key={i} className="flex items-center gap-3 border-t py-1">
          <span className="min-w-0 flex-1 [overflow-wrap:anywhere]">{line.nom}</span>
          <span className="tabular-nums">{money(line.centimes)}</span>
          {remove && (
            <button
              type="button"
              onClick={() => remove(i)}
              aria-label={removeLabel?.(line.nom)}
              className="grid size-11 shrink-0 place-items-center rounded-sm hover:bg-secondary"
            >
              <X className="size-4" aria-hidden="true" />
            </button>
          )}
        </li>
      ))}
    </ul>
  );
}
