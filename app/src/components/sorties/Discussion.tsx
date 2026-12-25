"use client";

import { useEffect, useId, useRef, useState } from "react";
import { useLocale, useTranslations } from "next-intl";
import { SendHorizontal, X } from "lucide-react";
import { sortiesApi } from "@/lib/sorties/client";
import { hasRefusedLink, shortenMaps } from "@/lib/sorties/liens";
import { LIMITS, type MessagePublic } from "@/lib/sorties/types";
import type { GroupProps } from "./BringList";
import { FreeText } from "./FreeText";
import { FIELD } from "./styles";

/** What the group says, oldest first. The page reads it again every few seconds. */
export function Discussion({ sortie, mine, cle, onChange }: GroupProps) {
  const { messages } = sortie;
  const t = useTranslations("sortie");
  const locale = useLocale();
  const id = useId();
  const list = useRef<HTMLUListElement>(null);
  const [text, setText] = useState("");
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const last = messages.at(-1)?.id;
  useEffect(() => {
    list.current?.scrollTo({ top: list.current.scrollHeight });
  }, [last]);

  const when = new Intl.DateTimeFormat(locale === "en" ? "en-GB" : "fr-FR", {
    weekday: "short",
    hour: "2-digit",
    minute: "2-digit",
    timeZone: "Europe/Paris",
  });

  async function send(event: React.FormEvent) {
    event.preventDefault();
    const texte = shortenMaps(text.trim());
    if (!mine || !texte || sending) return;
    if (hasRefusedLink(texte)) return setError(t("erreurs.lien_site"));
    if (texte.length > LIMITS.message) return setError(t("erreurs.trop_long"));
    setSending(true);
    const result = await sortiesApi.write(sortie.code, mine, texte);
    setSending(false);
    if (!result.ok) return setError(t(`erreurs.${result.error}`));
    setError(null);
    setText("");
    onChange(result.data);
  }

  async function remove(message: MessagePublic) {
    const key = message.auteurId === mine?.id ? mine.cle : cle;
    if (!key) return;
    const result = await sortiesApi.unwrite(sortie.code, message.id, key);
    if (result.ok) onChange(result.data);
    else setError(t(`erreurs.${result.error}`));
  }

  return (
    <section aria-labelledby={`${id}-title`} data-testid="discussion">
      <h2 id={`${id}-title`} className="mb-4 text-3xl md:text-4xl">
        {t("discussion")}
      </h2>
      {messages.length === 0 ? (
        <p className="mb-4 text-lg text-muted-foreground">{t("discussion_empty")}</p>
      ) : (
        <ul ref={list} aria-live="polite" tabIndex={0} aria-labelledby={`${id}-title`} className="mb-4 max-h-[28rem] space-y-3 overflow-y-auto pr-1">
          {messages.map((m) => {
            const me = m.auteurId === mine?.id;
            const name = sortie.participants.find((p) => p.id === m.auteurId)?.prenom ?? "";
            return (
              <li key={m.id} className={`flex ${me ? "justify-end" : ""}`}>
                <div className={`max-w-[85%] rounded-sm px-4 py-2 ${me ? "bg-signal text-signal-foreground" : "bg-secondary"}`}>
                  <p className="flex items-center gap-2 text-base">
                    <span className="font-semibold">{me ? t("message_by_you") : name}</span>
                    <time dateTime={m.le} suppressHydrationWarning>
                      {when.format(new Date(m.le))}
                    </time>
                    {(me || cle) && (
                      <button
                        type="button"
                        onClick={() => void remove(m)}
                        aria-label={t("message_remove", { name })}
                        className="-my-2 -mr-3 ml-auto grid size-11 place-items-center"
                      >
                        <X className="size-4" aria-hidden="true" />
                      </button>
                    )}
                  </p>
                  <p className="whitespace-pre-line text-lg [overflow-wrap:anywhere]">
                    <FreeText>{m.texte}</FreeText>
                  </p>
                </div>
              </li>
            );
          })}
        </ul>
      )}
      {mine ? (
        <form onSubmit={(e) => void send(e)} className="flex gap-2">
          <label htmlFor={id} className="sr-only">
            {t("message_label")}
          </label>
          <input
            id={id}
            value={text}
            onChange={(e) => {
              setText(e.target.value);
              setError(null);
            }}
            // Room to paste an address, which is then shortened: cut in the middle, it would lead nowhere.
            maxLength={LIMITS.message * 4}
            placeholder={t("message_placeholder")}
            autoComplete="off"
            enterKeyHint="send"
            aria-invalid={error ? true : undefined}
            aria-describedby={error ? `${id}-error` : undefined}
            className={FIELD}
          />
          <button
            type="submit"
            disabled={sending || !text.trim()}
            aria-label={t("message_send")}
            className="grid size-12 shrink-0 place-items-center rounded-sm bg-primary text-primary-foreground hover:bg-primary/80 disabled:opacity-50"
          >
            <SendHorizontal className="size-5" aria-hidden="true" />
          </button>
        </form>
      ) : (
        <p className="text-lg">{sortie.passee ? t("over_first", { name: sortie.organisateur }) : t("discussion_first")}</p>
      )}
      {error && (
        <p id={`${id}-error`} role="alert" className="mt-2 font-semibold text-destructive">
          {error}
        </p>
      )}
    </section>
  );
}
