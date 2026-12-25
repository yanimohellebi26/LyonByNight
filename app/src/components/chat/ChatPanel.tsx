"use client";

import { useEffect, useRef, useState } from "react";
import { useTranslations } from "next-intl";
import { ArrowUp, X } from "lucide-react";
import { ChatBubble } from "./ChatBubble";
import { ChatSuggestions } from "./ChatSuggestions";
import { ChatMiniCards } from "./ChatMiniCards";
import { useAssistant } from "./ChatProvider";

/** Extract text from UIMessage parts */
function getMessageText(message: { parts: Array<{ type: string; text?: string }> }): string {
  return message.parts
    .filter((p): p is { type: "text"; text: string } => p.type === "text" && typeof p.text === "string")
    .map((p) => p.text)
    .join("");
}

/** Translation key for an error of /api/chat, whose body holds a short code */
function errorKey(error: Error) {
  if (error.message.includes("rate_limited")) return "error_rate" as const;
  if (error.message.includes("daily_limit")) return "error_daily" as const;
  if (error.message.includes("conversation_too_long")) return "error_too_long" as const;
  return "error_generic" as const;
}

export function ChatPanel() {
  const t = useTranslations("chat");
  const { isOpen, close, ask, messages, status, error } = useAssistant();
  const [input, setInput] = useState("");
  const scrollRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  const isLoading = status === "submitted" || status === "streaming";

  // Auto-scroll on new messages
  useEffect(() => {
    if (scrollRef.current) scrollRef.current.scrollTop = scrollRef.current.scrollHeight;
  }, [messages, isLoading, isOpen]);

  useEffect(() => {
    if (!isOpen) return;
    inputRef.current?.focus({ preventScroll: true });
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && close();
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [isOpen, close]);

  if (!isOpen) return null;

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!input.trim() || isLoading) return;
    ask(input);
    setInput("");
  }

  // Venues named in the last answer, through its [id:xxx] marks
  const last = messages.findLast((m) => m.role === "assistant");
  const lieuIds = [...(last ? getMessageText(last) : "").matchAll(/\[id:([^\]]+)\]/g)].map((m) => m[1]);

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

      <div ref={scrollRef} className="flex-1 space-y-4 overflow-y-auto px-4 py-4">
        {messages.length === 0 && (
          <>
            <p className="max-w-[40ch]">{t("welcome")}</p>
            <ChatSuggestions onSelect={ask} />
          </>
        )}

        {messages.map((message) => (
          <ChatBubble key={message.id} role={message.role as "user" | "assistant"} content={getMessageText(message)} />
        ))}

        {isLoading && messages.at(-1)?.role === "user" && (
          <p role="status" className="animate-pulse text-muted-foreground">
            {t("thinking")}
          </p>
        )}

        {error && !isLoading && (
          <p role="alert" className="border-l-4 border-signal pl-3">
            {t(errorKey(error))}
          </p>
        )}

        {lieuIds.length > 0 && !isLoading && <ChatMiniCards key={last?.id} lieuIds={lieuIds} />}
      </div>

      <form onSubmit={handleSubmit} className="flex items-center gap-2 border-t p-3">
        <input
          ref={inputRef}
          value={input}
          onChange={(e) => setInput(e.target.value)}
          placeholder={t("placeholder")}
          aria-label={t("input_label")}
          autoComplete="off"
          className="h-11 min-w-0 flex-1 rounded-sm border border-input bg-card px-3 placeholder:text-muted-foreground"
        />
        <button
          type="submit"
          disabled={isLoading || !input.trim()}
          aria-label={t("send")}
          className="grid size-11 shrink-0 place-items-center rounded-sm bg-primary text-primary-foreground disabled:opacity-40"
        >
          <ArrowUp className="size-5" />
        </button>
      </form>
    </aside>
  );
}
