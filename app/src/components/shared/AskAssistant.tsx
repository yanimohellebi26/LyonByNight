"use client";

import { MessageCircleQuestion } from "lucide-react";
import { useTranslations } from "next-intl";
import { useAssistant } from "@/components/chat/ChatProvider";

/** What the search does not find, sent as it was typed to the assistant. */
export function AskAssistant({ question, onAsk }: { readonly question: string; readonly onAsk?: () => void }) {
  const t = useTranslations("common");
  const { ask } = useAssistant();
  return (
    <button
      type="button"
      onClick={() => {
        ask(question);
        onAsk?.();
      }}
      className="flex min-h-11 max-w-full items-center gap-2 text-left font-semibold underline decoration-signal decoration-[3px] underline-offset-4 hover:decoration-primary"
    >
      <MessageCircleQuestion className="size-5 shrink-0" aria-hidden="true" />
      <span className="min-w-0 break-words">{t("ask_assistant", { question })}</span>
    </button>
  );
}
