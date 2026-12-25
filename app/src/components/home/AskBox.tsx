"use client";

import { useState } from "react";
import { useTranslations } from "next-intl";
import { ChatSuggestions } from "@/components/chat/ChatSuggestions";
import { useAssistant } from "@/components/chat/ChatProvider";

/** The assistant on the home page: a question field and three questions to try. */
export function AskBox() {
  const t = useTranslations("chat");
  const { ask, preload } = useAssistant();
  const [question, setQuestion] = useState("");

  return (
    <div data-testid="ask-box" onPointerEnter={preload} onFocus={preload}>
      <form
        onSubmit={(e) => {
          e.preventDefault();
          // An empty field sends the question it shows.
          ask(question.trim() || t("placeholder"));
          setQuestion("");
        }}
      >
        <label htmlFor="ask" className="mb-2 block text-lg font-semibold">
          {t("ask_label")}
        </label>
        <div className="flex overflow-hidden rounded-full border border-input bg-card focus-within:outline-3 focus-within:outline-offset-2 focus-within:outline-ring">
          <input
            id="ask"
            value={question}
            onChange={(e) => setQuestion(e.target.value)}
            placeholder={t("placeholder")}
            autoComplete="off"
            className="h-14 min-w-0 flex-1 bg-transparent px-5 text-base outline-none placeholder:text-muted-foreground sm:text-lg"
          />
          <button
            type="submit"
            className="shrink-0 bg-primary px-4 text-lg font-bold text-primary-foreground transition-[filter] hover:brightness-95 sm:px-6"
          >
            {t("ask_button")}
          </button>
        </div>
      </form>
      <div className="mt-3">
        <ChatSuggestions onSelect={ask} />
      </div>
    </div>
  );
}
