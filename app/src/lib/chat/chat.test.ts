import { afterEach, beforeEach, describe, it, expect, vi } from "vitest";
import type { UIMessageChunk } from "ai";
import { MockLanguageModelV3, simulateReadableStream } from "ai/test";
import { LIMITS, streamAnswer } from "@/lib/chat/answer";
import { getChatModels, type ChatModel } from "@/lib/chat/models";
import { clientIp, createRateLimiter } from "@/lib/chat/rate-limit";

type StreamResult = Awaited<ReturnType<MockLanguageModelV3["doStream"]>>;
type Part = StreamResult["stream"] extends ReadableStream<infer P> ? P : never;

const finish = {
  type: "finish",
  finishReason: { unified: "stop", raw: "stop" },
  usage: {
    inputTokens: { total: 1, noCache: 1, cacheRead: 0, cacheWrite: 0 },
    outputTokens: { total: 1, text: 1, reasoning: 0 },
  },
} as Part;

const says = (...deltas: string[]): Part[] => [
  { type: "text-start", id: "0" },
  ...deltas.map((delta) => ({ type: "text-delta", id: "0", delta }) as Part),
  { type: "text-end", id: "0" },
  finish,
];

function fake(name: string, parts: Part[] | Error): ChatModel & { mock: MockLanguageModelV3 } {
  const mock = new MockLanguageModelV3({
    doStream: async () => {
      if (parts instanceof Error) throw parts;
      return { stream: simulateReadableStream({ chunks: parts, chunkDelayInMs: null, initialDelayInMs: null }) };
    },
  });
  return { name, model: mock, mock };
}

const request = { system: "s", messages: [{ role: "user" as const, content: "un bar" }] };

async function read(stream: ReadableStream<UIMessageChunk>) {
  let text = "";
  let error: string | undefined;
  for await (const chunk of stream as unknown as AsyncIterable<UIMessageChunk>) {
    if (chunk.type === "text-delta") text += chunk.delta;
    if (chunk.type === "error") error = chunk.errorText;
  }
  return { text, error };
}

describe("streamAnswer", () => {
  beforeEach(() => {
    for (const level of ["info", "warn", "error"] as const) vi.spyOn(console, level).mockImplementation(() => {});
  });
  afterEach(() => vi.restoreAllMocks());

  it("answers with the first model, in one single call capped in tokens", async () => {
    const first = fake("vertex/a", says("Bon", "soir"));
    const second = fake("openai/b", says("non"));
    expect(await read(await streamAnswer([first, second], request))).toEqual({ text: "Bonsoir", error: undefined });
    expect(first.mock.doStreamCalls).toHaveLength(1);
    expect(first.mock.doGenerateCalls).toHaveLength(0);
    expect(first.mock.doStreamCalls[0].maxOutputTokens).toBe(LIMITS.maxOutputTokens);
    expect(second.mock.doStreamCalls).toHaveLength(0);
    expect(console.info).toHaveBeenCalledWith("[chat] answered by vertex/a");
  });

  it.each([
    ["refuses the request", new Error("404 model retired")],
    ["fails in the stream before any word", [{ type: "error", error: new Error("quota") } as Part]],
    ["says nothing", [finish]],
  ])("falls back when the first model %s", async (_, parts) => {
    const stream = await streamAnswer([fake("vertex/a", parts), fake("openai/b", says("Salut"))], request);
    expect(await read(stream)).toEqual({ text: "Salut", error: undefined });
    expect(console.info).toHaveBeenCalledWith("[chat] answered by openai/b");
  });

  it("falls back when the first model is silent for too long", async () => {
    const silent: ChatModel = {
      name: "vertex/slow",
      model: new MockLanguageModelV3({
        doStream: ({ abortSignal }) =>
          new Promise((_, reject) => abortSignal?.addEventListener("abort", () => reject(abortSignal.reason))),
      }),
    };
    const stream = await streamAnswer([silent, fake("openai/b", says("Salut"))], request, {
      firstTokenMs: 20,
      totalMs: 1000,
    });
    expect((await read(stream)).text).toBe("Salut");
  });

  it("reports an error, without the details, when the model stops mid-answer", async () => {
    const parts = [...says("Voici ").slice(0, 2), { type: "error", error: new Error("key=secret") } as Part];
    const second = fake("openai/b", says("non"));
    expect(await read(await streamAnswer([fake("vertex/a", parts), second], request))).toEqual({
      text: "Voici ",
      error: "interrupted",
    });
    expect(second.mock.doStreamCalls).toHaveLength(0);
  });

  it("throws when every model fails", async () => {
    await expect(streamAnswer([fake("vertex/a", new Error("down"))], request)).rejects.toThrow();
  });
});

describe("getChatModels", () => {
  const names = (env: Record<string, string>) => getChatModels(env).map((m) => m.name);

  it("tries Gemini on Vertex first, then OpenAI", () => {
    expect(names({ VERTEX_API_KEY: "k", OPENAI_API_KEY: "k" })).toEqual([
      "vertex/gemini-3.5-flash",
      "openai/gpt-4o-mini",
    ]);
  });

  it("follows GEMINI_MODEL and works with one key or none", () => {
    expect(names({ VERTEX_API_KEY: "k", GEMINI_MODEL: "gemini-x" })).toEqual(["vertex/gemini-x"]);
    expect(names({ OPENAI_API_KEY: "k" })).toEqual(["openai/gpt-4o-mini"]);
    expect(names({})).toEqual([]);
  });
});

describe("rate limit", () => {
  it("refuses one address past its limit, then lets it back in", () => {
    const limiter = createRateLimiter([{ max: 2, windowMs: 60_000 }], [{ max: 100, windowMs: 60_000 }]);
    expect(limiter.hit("a", 0)).toBe(0);
    expect(limiter.hit("a", 10_000)).toBe(0);
    expect(limiter.hit("a", 20_000)).toBe(40);
    expect(limiter.hit("b", 20_000)).toBe(0);
    expect(limiter.hit("a", 60_001)).toBe(0);
  });

  it("caps all visitors together", () => {
    const limiter = createRateLimiter([{ max: 10, windowMs: 60_000 }], [{ max: 2, windowMs: 60_000 }]);
    expect([limiter.hit("a", 0), limiter.hit("b", 0)]).toEqual([0, 0]);
    expect(limiter.hit("c", 0)).toBe(60);
  });

  it("reads the address set by the proxy", () => {
    expect(clientIp(new Headers({ "x-real-ip": "1.2.3.4" }))).toBe("1.2.3.4");
    expect(clientIp(new Headers({ "x-forwarded-for": "5.6.7.8, 10.0.0.1" }))).toBe("5.6.7.8");
    expect(clientIp(new Headers())).toBe("unknown");
  });
});
