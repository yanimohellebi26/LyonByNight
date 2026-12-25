import type { ReactNode } from "react";
import { Link } from "@/i18n/navigation";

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

const LINKED = /^\[(event|asso):([^\]\n]+)\][ \t]*\*\*([^*\n]+)\*\*$/;
const pageOf = (kind: string, id: string) =>
  kind === "event" ? `/evenement/${encodeURIComponent(id.trim())}` : `/vie-etudiante#${encodeURIComponent(id.trim())}`;

/**
 * Bold and italics are kept. [id:xxx] marks are dropped, ChatMiniCards shows those
 * venues; the name that follows [event:xxx] or [asso:xxx] leads to its page.
 */
function formatContent(text: string): ReactNode {
  return text
    .replace(/^[ \t]*\[id:[^\]\n]*\]?[ \t]*/gm, "")
    .replace(/ *\[id:[^\]\n]*\]?/g, "")
    .split(/(\[(?:event|asso):[^\]\n]+\][ \t]*\*\*[^*\n]+\*\*|\*\*[^*\n]+\*\*|\*[^*\n]+\*)/g)
    .map((part, i) => {
      const linked = LINKED.exec(part);
      if (linked) {
        return (
          <Link key={i} href={pageOf(linked[1], linked[2])} className="font-bold underline decoration-signal decoration-2 underline-offset-4">
            {linked[3]}
          </Link>
        );
      }
      if (/^\*\*[^*]+\*\*$/.test(part)) return <strong key={i}>{part.slice(2, -2)}</strong>;
      if (/^\*[^*]+\*$/.test(part)) return <em key={i}>{part.slice(1, -1)}</em>;
      return part.replace(/ *\[(?:event|asso):[^\]\n]*\]? */g, " ");
    });
}
