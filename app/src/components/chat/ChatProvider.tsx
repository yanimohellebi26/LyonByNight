"use client";

import { createContext, useCallback, useContext, useMemo, useState, type ReactNode } from "react";
import { useLocale } from "next-intl";
import { useChat } from "@ai-sdk/react";

type Chat = ReturnType<typeof useChat>;

interface AssistantValue extends Pick<Chat, "messages" | "status" | "error"> {
  readonly isOpen: boolean;
  readonly open: () => void;
  readonly close: () => void;
  /** Opens the panel and sends the question. */
  readonly ask: (question: string) => void;
}

const AssistantContext = createContext<AssistantValue | null>(null);

export function useAssistant(): AssistantValue {
  const value = useContext(AssistantContext);
  if (!value) throw new Error("useAssistant must be used inside ChatProvider");
  return value;
}

/** One conversation for the whole site, so any page can ask a question. */
export function ChatProvider({ children }: { readonly children: ReactNode }) {
  const locale = useLocale();
  const [isOpen, setIsOpen] = useState(false);
  const { messages, sendMessage, status, error } = useChat({
    onError: (err) => console.error("Chat error:", err),
  });
  const busy = status === "submitted" || status === "streaming";

  const open = useCallback(() => setIsOpen(true), []);
  const close = useCallback(() => setIsOpen(false), []);
  const ask = useCallback(
    (question: string) => {
      const text = question.trim();
      setIsOpen(true);
      if (text && !busy) void sendMessage({ text }, { body: { locale } });
    },
    [busy, locale, sendMessage]
  );

  const value = useMemo(
    () => ({ isOpen, open, close, ask, messages, status, error }),
    [isOpen, open, close, ask, messages, status, error]
  );

  return <AssistantContext.Provider value={value}>{children}</AssistantContext.Provider>;
}
