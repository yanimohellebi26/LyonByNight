import type { ReactNode } from "react";

interface ChatBubbleProps {
  readonly role: "user" | "assistant";
  readonly content: string;
}

export function ChatBubble({ role, content }: ChatBubbleProps) {
  return (
    <div
      className={
        role === "user"
          ? "ml-auto w-fit max-w-[85%] rounded-sm bg-primary px-3 py-2 text-primary-foreground"
          : "max-w-[60ch] whitespace-pre-wrap leading-relaxed"
      }
    >
      {formatContent(content)}
    </div>
  );
}

/** Bold (**text**) is kept; [id:xxx] marks are dropped, ChatMiniCards shows those venues. */
function formatContent(text: string): ReactNode {
  return text
    .replace(/ *\[id:[^\]]*\]?/g, "")
    .split(/(\*\*[^*]+\*\*)/g)
    .map((part, i) => (part.startsWith("**") && part.endsWith("**") ? <strong key={i}>{part.slice(2, -2)}</strong> : part));
}
