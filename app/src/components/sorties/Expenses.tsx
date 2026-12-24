"use client";

import { useId, useRef, useState } from "react";
import { useLocale, useTranslations } from "next-intl";
import { ReceiptText, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { sortiesApi } from "@/lib/sorties/client";
import { euros, lireMontant, partager } from "@/lib/sorties/partage";
import { reduirePhoto } from "@/lib/sorties/photo";
import { hasLink } from "@/lib/sorties/texte";
import { LIMITS, type Article } from "@/lib/sorties/types";
import { useGroupChange, type GroupProps } from "./BringList";
import { FIELD, LABEL, LINK } from "./styles";

/** What was bought, what each one owes, and who pays whom back. The receipt fills the form, the buyer checks it. */
export function Expenses({ sortie, mine, cle, onChange }: GroupProps) {
  const t = useTranslations("sortie");
  const locale = useLocale();
  const id = useId();
  const file = useRef<HTMLInputElement>(null);
  const [open, setOpen] = useState(false);
  const [scanning, setScanning] = useState(false);
  const [what, setWhat] = useState("");
  const [amount, setAmount] = useState("");
  const [lines, setLines] = useState<readonly Article[]>([]);
  const { busy, error, setError, run } = useGroupChange(onChange);

  const { depenses, participants } = sortie;
  const { total, soldes, remboursements } = partager(sortie);
  const name = (who: string) => (who === mine?.id ? t("message_by_you") : (participants.find((p) => p.id === who)?.prenom ?? ""));
  const coming = participants.filter((p) => p.reponse === "oui").length;
  const money = (cents: number) => euros(cents, locale);
  const plain = (cents: number) => (cents / 100).toFixed(2).replace(".", locale === "en" ? "." : ",");
  const sum = lines.reduce((s, l) => s + l.centimes, 0);
  const cents = lireMontant(amount);

  function reset() {
    setOpen(false);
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
    setWhat(result.data.magasin || t("spend_default"));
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
      sortiesApi.spend(sortie.code, mine, { libelle: what.trim() || t("spend_default"), centimes: cents, articles: [...lines] }),
    );
    if (saved) reset();
  }

  return (
    <section aria-labelledby={`${id}-title`} data-testid="expenses">
      <h2 id={`${id}-title`} className="text-3xl md:text-4xl">
        {t("spend")}
      </h2>
      <p className="mb-3 mt-1 text-lg">{t("spend_text")}</p>

      {depenses.length > 0 && (
        <>
          <ul className="border-t">
            {depenses.map((d) => {
              const key = cle ?? (d.payeurId === mine?.id ? mine.cle : null);
              return (
                <li key={d.id} className="border-b py-2">
                  <div className="flex items-center gap-2">
                    <p className="min-w-0 flex-1 text-lg [overflow-wrap:anywhere]">
                      <span className="font-semibold">{d.libelle}</span>
                      <span className="block text-base text-muted-foreground">{t("spend_paid_by", { name: name(d.payeurId) })}</span>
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
                  {d.articles.length > 0 && (
                    <details>
                      <summary className="flex min-h-11 cursor-pointer items-center underline underline-offset-4">
                        {t("spend_lines", { count: d.articles.length })}
                      </summary>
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
            {coming > 0 && (
              <div>
                <dt>{t("spend_each", { count: coming })}</dt>
                <dd className="font-display text-4xl font-extrabold leading-none tabular-nums">{money(Math.ceil(total / coming))}</dd>
              </div>
            )}
          </dl>
          {remboursements.length > 0 && (
            <ul className="mt-4 space-y-1 border-l-4 border-signal pl-4 text-lg" data-testid="refunds">
              {remboursements.map((r) => (
                <li key={`${r.de}-${r.a}`}>
                  {t.rich("spend_refund", {
                    from: name(r.de),
                    to: name(r.a),
                    amount: money(r.centimes),
                    b: (text) => <b className="tabular-nums">{text}</b>,
                  })}
                </li>
              ))}
            </ul>
          )}
          {coming > 0 && soldes.length > 0 && <p className="mt-3 text-muted-foreground">{t("spend_note")}</p>}
        </>
      )}

      {!mine ? (
        <p className="mt-4 text-lg">{t("spend_first")}</p>
      ) : (
        <div className="mt-5">
          <input
            ref={file}
            type="file"
            accept="image/*"
            className="sr-only"
            tabIndex={-1}
            aria-label={t("spend_scan")}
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
                    placeholder={t("spend_default")}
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
