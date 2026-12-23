"use client";

import { useTranslations } from "next-intl";

interface ChatSuggestionsProps {
  readonly onSelect: (question: string) => void;
}

/** Sample questions the assistant can answer from the venue data. */
export function ChatSuggestions({ onSelect }: ChatSuggestionsProps) {
  const t = useTranslations("chat");

  return (
    <ul className="space-y-1.5">
      {(["suggestions.0", "suggestions.1", "suggestions.2"] as const).map((key) => (
        <li key={key}>
          <button
            type="button"
            onClick={() => onSelect(t(key))}
            className="min-h-9 text-left underline decoration-border decoration-2 underline-offset-4 hover:decoration-signal"
          >
            {t(key)}
          </button>
        </li>
      ))}
    </ul>
  );
}
