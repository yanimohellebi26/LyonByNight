"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useLocale, useTranslations } from "next-intl";
import { ArrowUp } from "lucide-react";
import { Chat, useChat } from "@ai-sdk/react";
import type { UIMessage } from "ai";
import { ChatBubble } from "./ChatBubble";
import { ChatSuggestions } from "./ChatSuggestions";
import { ChatMiniCards } from "./ChatMiniCards";
import { useAssistant } from "./ChatProvider";

/** One conversation for the whole visit: closing the panel does not end it. */
let chat: Chat<UIMessage> | null = null;
const theChat = () => (chat ??= new Chat({ onError: (err) => console.error("Chat error:", err) }));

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

/** The messages, the venues of the last answer and the question field. */
export function Conversation() {
  const t = useTranslations("chat");
  const locale = useLocale();
  const { asked, take } = useAssistant();
  const { messages, sendMessage, status, error } = useChat({ chat: theChat() });
  const [input, setInput] = useState("");
  const scrollRef = useRef<HTMLDivElement>(null);
  const questionRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  const isLoading = status === "submitted" || status === "streaming";

  const ask = useCallback(
    (question: string) => {
      const text = question.trim();
      if (text && !isLoading) void sendMessage({ text }, { body: { locale } });
    },
    [isLoading, locale, sendMessage]
  );

  // A question asked from another part of the page
  const askRef = useRef(ask);
  useEffect(() => {
    askRef.current = ask;
  }, [ask]);
  useEffect(() => {
    const question = take();
    if (question) askRef.current(question);
  }, [asked, take]);

  /** Down to the last words, but never past the question: the answer is read from its first line. */
  const follow = useCallback(() => {
    const list = scrollRef.current;
    if (!list) return;
    const bottom = list.scrollHeight - list.clientHeight;
    const question = questionRef.current;
    const top = question ? list.scrollTop + question.getBoundingClientRect().top - list.getBoundingClientRect().top - 16 : bottom;
    list.scrollTop = Math.min(bottom, top);
  }, []);
  useEffect(follow, [follow, messages, isLoading]);

  useEffect(() => inputRef.current?.focus({ preventScroll: true }), []);

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!input.trim() || isLoading) return;
    ask(input);
    setInput("");
  }

  // Venues named in the last answer, through its [id:xxx] marks
  const last = messages.findLast((m) => m.role === "assistant");
  const lastQuestion = messages.findLast((m) => m.role === "user");
  const lieuIds = [...(last ? getMessageText(last) : "").matchAll(/\[id:([^\]]+)\]/g)].map((m) => m[1]);

  return (
    <>
      <div ref={scrollRef} className="flex-1 space-y-4 overflow-y-auto px-4 py-4">
        {messages.length === 0 && (
          <>
            <p className="max-w-[40ch]">{t("welcome")}</p>
            <ChatSuggestions onSelect={ask} />
          </>
        )}

        {messages.map((message) => (
          <div key={message.id} ref={message === lastQuestion ? questionRef : undefined}>
            <ChatBubble role={message.role as "user" | "assistant"} content={getMessageText(message)} />
          </div>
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

        {lieuIds.length > 0 && !isLoading && <ChatMiniCards key={last?.id} lieuIds={lieuIds} onShown={follow} />}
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
    </>
  );
}
