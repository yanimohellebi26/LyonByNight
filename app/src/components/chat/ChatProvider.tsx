"use client";

import { createContext, useCallback, useContext, useMemo, useRef, useState, type ReactNode } from "react";

interface AssistantValue {
  readonly isOpen: boolean;
  readonly open: () => void;
  readonly close: () => void;
  /** Opens the panel and sends the question. */
  readonly ask: (question: string) => void;
  /** Counts the questions asked from outside the panel */
  readonly asked: number;
  /** The question waiting to be sent, once */
  readonly take: () => string;
  /** Fetches the code of the conversation, before the click that needs it */
  readonly preload: () => void;
}

const AssistantContext = createContext<AssistantValue | null>(null);

export function useAssistant(): AssistantValue {
  const value = useContext(AssistantContext);
  if (!value) throw new Error("useAssistant must be used inside ChatProvider");
  return value;
}

/** The conversation and the AI SDK weigh more than the rest of a page: fetched when the panel is about to open. */
export const loadConversation = () => import("./Conversation");

/** One panel for the whole site, so any page can ask a question. */
export function ChatProvider({ children }: { readonly children: ReactNode }) {
  const [isOpen, setIsOpen] = useState(false);
  const [asked, setAsked] = useState(0);
  const waiting = useRef("");
  const opener = useRef<Element | null>(null);

  const open = useCallback(() => {
    opener.current = document.activeElement;
    setIsOpen(true);
  }, []);
  const close = useCallback(() => {
    setIsOpen(false);
    if (opener.current instanceof HTMLElement && opener.current.isConnected) opener.current.focus({ preventScroll: true });
    opener.current = null;
  }, []);
  const ask = useCallback(
    (question: string) => {
      waiting.current = question.trim();
      setAsked((n) => n + 1);
      open();
    },
    [open]
  );
  const take = useCallback(() => {
    const question = waiting.current;
    waiting.current = "";
    return question;
  }, []);
  const preload = useCallback(() => void loadConversation().catch(() => {}), []);

  const value = useMemo(() => ({ isOpen, open, close, ask, asked, take, preload }), [isOpen, open, close, ask, asked, take, preload]);

  return <AssistantContext.Provider value={value}>{children}</AssistantContext.Provider>;
}
