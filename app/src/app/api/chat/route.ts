import { createUIMessageStreamResponse, type ModelMessage, type UIMessage } from "ai";
import { citedIn, prepare } from "@/lib/rag/assistant";
import { isSure } from "@/lib/rag/retriever";
import type { Turn } from "@/lib/rag/query";
import { streamAnswer } from "@/lib/chat/answer";
import { fallbackFor, refsOf } from "@/lib/chat/fallback";
import { getChatModels } from "@/lib/chat/models";
import { languageOf, systemPrompt } from "@/lib/chat/prompt";
import { underDailyCap } from "@/lib/chat/daily-cap";
import { clientIp, createRateLimiter, dailyMax, isDaily, perDay } from "@/lib/chat/rate-limit";

export const maxDuration = 30;

/** Input caps: with the output cap in lib/chat/answer.ts, they bound the cost of a request */
const MAX_MESSAGES = 40;
const HISTORY_SENT = 10;
const MAX_USER_CHARS = 500;
const MAX_ASSISTANT_CHARS = 2000;

/** Questions a day, all visitors together: CHAT_MAX_PAR_JOUR changes it */
const MAX_A_DAY = dailyMax(process.env.CHAT_MAX_PAR_JOUR, 150);
const limiter = createRateLimiter(undefined, perDay(MAX_A_DAY));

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

/** The visitor's messages, each with what the answer before it cited: "le deuxième" is one of these. */
function toTurns(messages: readonly UIMessage[]): Turn[] {
  const turns: Turn[] = [];
  let cited: readonly string[] = [];
  for (const m of messages) {
    if (m?.role === "assistant") cited = citedIn(textOf(m, MAX_ASSISTANT_CHARS));
    if (m?.role !== "user") continue;
    const text = textOf(m, MAX_USER_CHARS);
    if (text) turns.push({ text, cited });
    cited = [];
  }
  return turns;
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

  const turns = toTurns(messages);
  if (turns.length === 0) return fail("invalid_request", 400);

  const models = getChatModels();
  if (models.length === 0) return fail("not_configured", 503);

  const wait = limiter.hit(clientIp(req.headers));
  if (wait > 0) return fail(isDaily(wait) ? "daily_limit" : "rate_limited", 429, { "Retry-After": String(wait) });
  if (!(await underDailyCap("chat", MAX_A_DAY))) return fail("daily_limit", 429, { "Retry-After": "7200" });

  try {
    // All the user's messages: "et dans le 7e ?" only makes sense with the previous ones
    const found = await prepare(turns);
    const language = languageOf(turns[turns.length - 1].text, locale === "en" ? "en" : "fr");

    const stream = await streamAnswer(models, {
      system: systemPrompt(found.context, language),
      messages: toModelMessages(messages),
      guard: { refs: refsOf(found, turns.flatMap((t) => t.cited ?? [])), fallback: fallbackFor(found, language) },
      // Counts only: what the visitor wrote is not kept.
      onDone: ({ name, firstMs, removed }) =>
        console.info(
          `[chat] ${JSON.stringify({
            model: name,
            firstMs,
            exact: found.places.filter(isSure).length,
            near: found.places.length - found.places.filter(isSure).length,
            events: found.events.length,
            assos: found.assos.length,
            transport: found.transport,
            steps: found.evening?.steps.length ?? 0,
            unread: found.retrieval.unread.length,
            removed,
          })}`
        ),
    });
    return createUIMessageStreamResponse({ stream });
  } catch (error) {
    console.error("Chat API error:", error);
    return fail("unavailable", 503);
  }
}
