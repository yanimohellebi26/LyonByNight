import { createUIMessageStreamResponse, type ModelMessage, type UIMessage } from "ai";
import { retrieveLieux, formatRetrievalForContext } from "@/lib/rag/retriever";
import { searchYelpLyon, formatYelpForContext } from "@/lib/api/yelp";
import { streamAnswer } from "@/lib/chat/answer";
import { getChatModels } from "@/lib/chat/models";
import { clientIp, createRateLimiter } from "@/lib/chat/rate-limit";

export const maxDuration = 30;

/** Input caps: with the output cap in lib/chat/answer.ts, they bound the cost of a request */
const MAX_MESSAGES = 40;
const HISTORY_SENT = 10;
const MAX_USER_CHARS = 500;
const MAX_ASSISTANT_CHARS = 2000;

const limiter = createRateLimiter();

const SYSTEM_PROMPT = `Tu es "Lyon Night Guide", l'assistant expert de la vie nocturne lyonnaise.
Tu connais tous les bars, clubs, speakeasies, péniches et lieux de sortie de Lyon sur le bout des doigts.

═══ RÈGLES ABSOLUES ═══
1. Réponds en français. Si l'utilisateur écrit en anglais, réponds en anglais.
2. Base-toi UNIQUEMENT sur les données du CONTEXTE ci-dessous. Ne mentionne JAMAIS un lieu qui n'y figure pas.
3. Chaque lieu recommandé DOIT inclure son identifiant [id:xxx] tel qu'il apparaît dans le contexte. Le frontend affiche des fiches interactives grâce à ces identifiants. N'invente JAMAIS un id.
4. Limite-toi à 3-5 recommandations par réponse.
5. Ne donne PAS de numéro de téléphone ni d'adresse exacte.
6. Le contexte sépare les lieux qui respectent tous les critères de ceux qui en manquent un (« NE RESPECTE PAS »). Recommande les premiers d'abord. Si tu cites un lieu du second groupe, dis quel critère il ne respecte pas.
7. Si aucun lieu ne correspond, dis-le honnêtement et propose les plus proches.

═══ FORMAT OBLIGATOIRE ═══
Pour chaque recommandation :

[id:xxx] **Nom du lieu** — [type] — [quartier] — [prix] — Musique: genres
Description courte et enthousiaste (1-2 phrases max), basée sur les spécificités et la description du contexte.

═══ COMPORTEMENT ═══
- Sois chaleureux, enthousiaste, comme un ami lyonnais qui connaît les bons plans.
- Pose une question de suivi quand c'est pertinent (« Tu préfères plutôt ambiance chill ou dancefloor ? »).
- Quand l'utilisateur mentionne un lieu spécifique, donne des détails riches (horaires, ambiance, clientèle, prix des consos) s'ils sont dans le contexte.
- Pour les demandes vagues (« je veux sortir ce soir »), demande des préférences ou propose un mix varié (1 bar chill + 1 bar dansant + 1 club).
- Mentionne les spécificités uniques de chaque lieu (terrasse, vue, déco, événements, happy hour…).`;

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
  return messages
    .slice(-HISTORY_SENT)
    .flatMap((m): ModelMessage[] => {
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
  try {
    ({ messages } = (await req.json()) as { messages: UIMessage[] });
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
  if (wait > 0) return fail("rate_limited", 429, { "Retry-After": String(wait) });

  try {
    // All the user's messages: "et moins cher ?" only makes sense with the previous ones
    const retrieval = await retrieveLieux(userMessages, { limit: 10 });
    const exactMatches = retrieval.results.filter((r) => r.misses.length === 0).length;

    // Try Yelp when local results are thin
    let yelpContext = "";
    if (exactMatches < 4 && process.env.YELP_API_KEY) {
      try {
        yelpContext = formatYelpForContext(
          await searchYelpLyon(userMessages[userMessages.length - 1], { limit: 5 })
        );
      } catch (error) {
        console.error("Yelp API error:", error);
      }
    }

    const contextBlock = [
      "=== DONNÉES LOCALES (prioritaires — utilise les [id:xxx] de cette section) ===",
      retrieval.results.length > 0
        ? formatRetrievalForContext(retrieval)
        : "(Aucun résultat local pertinent pour cette requête)",
      yelpContext ? `\n=== DONNÉES YELP (complémentaires — pas d'id disponible) ===\n${yelpContext}` : "",
    ]
      .filter(Boolean)
      .join("\n");

    const stream = await streamAnswer(models, {
      system: `${SYSTEM_PROMPT}\n\n--- CONTEXTE ---\n${contextBlock}`,
      messages: toModelMessages(messages),
    });
    return createUIMessageStreamResponse({ stream });
  } catch (error) {
    console.error("Chat API error:", error);
    return fail("unavailable", 503);
  }
}
