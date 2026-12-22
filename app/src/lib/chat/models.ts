import { createGoogleGenerativeAI } from "@ai-sdk/google";
import { createOpenAI } from "@ai-sdk/openai";
import type { LanguageModel, streamText } from "ai";

type ProviderOptions = Parameters<typeof streamText>[0]["providerOptions"];

export interface ChatModel {
  /** Shown in the server logs, e.g. "vertex/gemini-3.5-flash" */
  readonly name: string;
  readonly model: LanguageModel;
  readonly providerOptions?: ProviderOptions;
}

/**
 * Vertex AI in express mode: the Gemini API with an API key. AI Studio
 * (the provider's default URL) refuses this kind of key.
 */
const VERTEX_EXPRESS_URL = "https://aiplatform.googleapis.com/v1/publishers/google";
export const DEFAULT_GEMINI_MODEL = "gemini-3.5-flash";
export const FALLBACK_MODEL = "gpt-4o-mini";

/** Models to try, in order. Empty when no key is configured. */
export function getChatModels(env: Record<string, string | undefined> = process.env): ChatModel[] {
  const models: ChatModel[] = [];

  if (env.VERTEX_API_KEY) {
    const id = env.GEMINI_MODEL || DEFAULT_GEMINI_MODEL;
    const vertex = createGoogleGenerativeAI({ apiKey: env.VERTEX_API_KEY, baseURL: VERTEX_EXPRESS_URL });
    models.push({
      name: `vertex/${id}`,
      model: vertex(id),
      // Thinking counts against the output cap: left on, it would cut the answer.
      providerOptions: { google: { thinkingConfig: { thinkingLevel: "minimal" } } },
    });
  }

  if (env.OPENAI_API_KEY) {
    models.push({
      name: `openai/${FALLBACK_MODEL}`,
      model: createOpenAI({ apiKey: env.OPENAI_API_KEY })(FALLBACK_MODEL),
    });
  }

  return models;
}
