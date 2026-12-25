import { createUIMessageStream, streamText, type ModelMessage, type UIMessageChunk } from "ai";
import { createGuard, type GuardRules } from "@/lib/chat/guard";
import type { ChatModel } from "@/lib/chat/models";

export const LIMITS = {
  /** Output cap: 3 to 5 recommendations take about 500 tokens */
  maxOutputTokens: 900,
  /** A model that has not started to answer by then is given up for the next one */
  firstTokenMs: 9_000,
  /** Whole answer, below the route's maxDuration */
  totalMs: 25_000,
} as const;

export interface AnswerRequest {
  readonly system: string;
  readonly messages: ModelMessage[];
  /** What the answer may recommend; anything else is taken out on its way to the visitor */
  readonly guard?: GuardRules;
  /** Told once the answer is over: the model, the wait before its first words, the recommendations taken out */
  readonly onDone?: (done: { readonly name: string; readonly firstMs: number; readonly removed: number }) => void;
}

interface StartedAnswer {
  readonly name: string;
  /** Text pieces, the first one already received */
  readonly text: AsyncGenerator<string>;
}

/** Starts one model and resolves once its first words are here; throws if it fails before that. */
async function start(
  { name, model, providerOptions }: ChatModel,
  { system, messages }: AnswerRequest,
  limits: { firstTokenMs: number; totalMs: number }
): Promise<StartedAnswer> {
  const abort = new AbortController();
  const total = setTimeout(() => abort.abort(new Error("answer timed out")), limits.totalMs);
  const first = setTimeout(() => abort.abort(new Error("no answer in time")), limits.firstTokenMs);

  const result = streamText({
    model,
    providerOptions,
    system,
    messages,
    temperature: 0.3, // days and hours are copied, not invented
    maxOutputTokens: LIMITS.maxOutputTokens,
    maxRetries: 0, // the next model is the retry
    abortSignal: abort.signal,
    onError: () => {}, // reported below, with the model's name
  });

  async function* pieces(): AsyncGenerator<string> {
    try {
      for await (const part of result.fullStream) {
        if (part.type === "text-delta" && part.text) yield part.text;
        else if (part.type === "error") throw part.error;
        else if (part.type === "abort") throw abort.signal.reason ?? new Error("aborted");
      }
    } finally {
      clearTimeout(total);
      clearTimeout(first);
    }
  }

  const text = pieces();
  const opening = await text.next();
  clearTimeout(first);
  if (opening.done) throw new Error("empty answer");

  async function* withOpening(): AsyncGenerator<string> {
    yield opening.value as string;
    yield* text;
  }
  return { name, text: withOpening() };
}

/**
 * Streams the answer of the first model that starts talking. The real request
 * is the test: no trial call before it. Once words were sent, a failure ends
 * the message with an error, since another model could not carry on from there.
 * Throws when every model fails before its first word.
 */
export async function streamAnswer(
  models: readonly ChatModel[],
  request: AnswerRequest,
  limits: { firstTokenMs: number; totalMs: number } = LIMITS
): Promise<ReadableStream<UIMessageChunk>> {
  let lastError: unknown = new Error("no model configured");
  for (const candidate of models) {
    try {
      const asked = Date.now();
      const { name, text } = await start(candidate, request, limits);
      const firstMs = Date.now() - asked;
      const guard = request.guard && createGuard(request.guard);
      return createUIMessageStream({
        execute: async ({ writer }) => {
          const write = (delta: string) => delta && writer.write({ type: "text-delta", id: "answer", delta });
          writer.write({ type: "text-start", id: "answer" });
          for await (const delta of text) write(guard ? guard.push(delta) : delta);
          if (guard) write(guard.end());
          writer.write({ type: "text-end", id: "answer" });
          request.onDone?.({ name, firstMs, removed: guard?.removed() ?? 0 });
          console.info(`[chat] answered by ${name}`);
        },
        onError: (err) => {
          console.error(`[chat] ${name} stopped mid-answer:`, err);
          return "interrupted";
        },
      });
    } catch (err) {
      console.warn(`[chat] ${candidate.name} failed, trying the next model:`, err);
      lastError = err;
    }
  }
  throw lastError;
}
