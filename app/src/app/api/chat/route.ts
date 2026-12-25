import { createUIMessageStreamResponse, type ModelMessage, type UIMessage } from "ai";
import { retrieveLieux, formatRetrievalForContext } from "@/lib/rag/retriever";
import { streamAnswer } from "@/lib/chat/answer";
import { getChatModels } from "@/lib/chat/models";
import { languageOf, systemPrompt } from "@/lib/chat/prompt";
import { clientIp, createRateLimiter, dailyMax, isDaily } from "@/lib/chat/rate-limit";

export const maxDuration = 30;

/** Input caps: with the output cap in lib/chat/answer.ts, they bound the cost of a request */
const MAX_MESSAGES = 40;
const HISTORY_SENT = 10;
const MAX_USER_CHARS = 500;
const MAX_ASSISTANT_CHARS = 2000;

/** Questions a day on one instance, all visitors together: CHAT_MAX_PAR_JOUR changes it */
const limiter = createRateLimiter(undefined, dailyMax(process.env.CHAT_MAX_PAR_JOUR, 150));

/** Text of a message, cut to a maximum length; empty for anything malformed */
function textOf(msg: UIMessage, maxChars: number): string {
  if (!Array.isArray(msg?.parts)) return "";
  return msg.parts
    .filter((p): p is { type: "text"; text: string } => p?.type === "text" && typeof p.text === "string")
    .map((p) => p.text)
    .join(" ")
    .slice(0, maxChars);
}

/** Only user and assistant text goes to the model: a client cannot slip in a system message */
function toModelMessages(messages: readonly UIMessage[]): ModelMessage[] {
  return messages.slice(-HISTORY_SENT).flatMap((m): ModelMessage[] => {
    if (m?.role !== "user" && m?.role !== "assistant") return [];
    const content = textOf(m, m.role === "user" ? MAX_USER_CHARS : MAX_ASSISTANT_CHARS);
    return content ? [{ role: m.role, content }] : [];
  });
}

/** `error` is a code: the chat panel turns it into a sentence in the visitor's language */
function fail(error: string, status: number, headers?: Record<string, string>) {
  return Response.json({ error }, { status, headers });
}

export async function POST(req: Request) {
  let messages: UIMessage[];
  let locale: unknown;
  try {
    ({ messages, locale } = (await req.json()) as { messages: UIMessage[]; locale?: unknown });
  } catch {
    return fail("invalid_request", 400);
  }
  if (!Array.isArray(messages) || messages.length === 0) return fail("invalid_request", 400);
  if (messages.length > MAX_MESSAGES) return fail("conversation_too_long", 400);

  const userMessages = messages
    .filter((m) => m?.role === "user")
    .map((m) => textOf(m, MAX_USER_CHARS))
    .filter(Boolean);
  if (userMessages.length === 0) return fail("invalid_request", 400);

  const models = getChatModels();
  if (models.length === 0) return fail("not_configured", 503);

  const wait = limiter.hit(clientIp(req.headers));
  if (wait > 0) return fail(isDaily(wait) ? "daily_limit" : "rate_limited", 429, { "Retry-After": String(wait) });

  try {
    // All the user's messages: "et dans le 7e ?" only makes sense with the previous ones
    const retrieval = await retrieveLieux(userMessages, { limit: 10 });
    const context =
      formatRetrievalForContext(retrieval) +
      (retrieval.results.length > 0 ? "" : "\n(Aucun lieu trouvé pour cette demande)");
    const language = languageOf(userMessages[userMessages.length - 1], locale === "en" ? "en" : "fr");

    const stream = await streamAnswer(models, {
      system: systemPrompt(context, language),
      messages: toModelMessages(messages),
    });
    return createUIMessageStreamResponse({ stream });
  } catch (error) {
    console.error("Chat API error:", error);
    return fail("unavailable", 503);
  }
}
