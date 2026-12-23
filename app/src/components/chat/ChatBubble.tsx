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

/** Bold and italics are kept; [id:xxx] marks are dropped, ChatMiniCards shows those venues. */
function formatContent(text: string): ReactNode {
  return text
    .replace(/^[ \t]*\[id:[^\]\n]*\]?[ \t]*/gm, "")
    .replace(/ *\[id:[^\]\n]*\]?/g, "")
    .split(/(\*\*[^*\n]+\*\*|\*[^*\n]+\*)/g)
    .map((part, i) => {
      if (/^\*\*[^*]+\*\*$/.test(part)) return <strong key={i}>{part.slice(2, -2)}</strong>;
      if (/^\*[^*]+\*$/.test(part)) return <em key={i}>{part.slice(1, -1)}</em>;
      return part;
    });
}
