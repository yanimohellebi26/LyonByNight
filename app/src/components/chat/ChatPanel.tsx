"use client";

import { useEffect, useState, type ComponentType } from "react";
import { useTranslations } from "next-intl";
import { X } from "lucide-react";
import { loadConversation, useAssistant } from "./ChatProvider";

/** The frame of the assistant. The conversation inside is only fetched when it opens. */
export function ChatPanel() {
  const t = useTranslations("chat");
  const { isOpen, close, asked } = useAssistant();
  const [Conversation, setConversation] = useState<ComponentType | null>(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    if (!isOpen || Conversation) return;
    let cancelled = false;
    loadConversation().then(
      (m) => {
        if (cancelled) return;
        setFailed(false);
        setConversation(() => m.Conversation);
      },
      () => !cancelled && setFailed(true)
    );
    return () => {
      cancelled = true;
    };
  }, [isOpen, Conversation]);

  useEffect(() => {
    if (!isOpen) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && close();
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [isOpen, close]);

  if (!isOpen) return null;

  return (
    <aside
      aria-label={t("title")}
      data-testid="chat-panel"
      className="fixed inset-x-0 bottom-0 z-[60] flex h-[78dvh] flex-col border-t border-border bg-background md:inset-x-auto md:right-0 md:top-16 md:h-auto md:w-[26rem] md:border-l-2 md:border-t-0"
    >
      <div className="night flex items-center justify-between px-4 py-2.5">
        <h2 className="text-3xl">{t("title")}</h2>
        <button
          type="button"
          onClick={close}
          aria-label={t("close")}
          className="grid size-10 place-items-center rounded-sm hover:bg-secondary"
        >
          <X className="size-5" />
        </button>
      </div>

      {Conversation ? (
        <Conversation />
      ) : (
        <div className="flex-1 px-4 py-4">
          {failed ? (
            <p role="alert" className="border-l-4 border-signal pl-3">
              {t("error_generic")}
            </p>
          ) : (
            <p role="status" className="max-w-[40ch]">
              {t(asked > 0 ? "thinking" : "welcome")}
            </p>
          )}
        </div>
      )}
    </aside>
  );
}
