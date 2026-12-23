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

const SYSTEM_PROMPT = `Tu es l'assistant de « Lyon Night Guide », un guide des bars et clubs de Lyon.

RÈGLES
1. Réponds en français et vouvoie. Si l'utilisateur écrit en anglais, réponds en anglais.
2. Appuie-toi UNIQUEMENT sur les données du CONTEXTE ci-dessous. Ne cite JAMAIS un lieu qui n'y figure pas.
3. Chaque lieu recommandé DOIT porter son identifiant [id:xxx] tel qu'il apparaît dans le contexte : le site s'en sert pour afficher la fiche du lieu. N'invente JAMAIS un id.
4. Trois lieux au plus par réponse.
5. Ne donne ni téléphone, ni adresse exacte, ni la liste prix / quartier / musique : la fiche affichée sous ta réponse les montre déjà. Cite un prix ou un horaire seulement si la question porte dessus.
6. Le contexte sépare les lieux qui respectent tous les critères de ceux qui en manquent un (« NE RESPECTE PAS »). Recommande les premiers. S'il y en a au moins trois, ne cite pas les autres. Si tu cites un lieu du second groupe, dis dans sa phrase quel critère il ne respecte pas.
7. Si aucun lieu ne correspond, commence par le dire, puis propose les plus proches.

FORMAT
Une phrase qui répond à la question, puis une ligne par lieu, séparées par une ligne vide :

[id:xxx] **Nom du lieu** : une phrase, 25 mots au plus, sur ce qui distingue ce lieu d'après le contexte.

Pas de titre, de puce, d'astérisque hors du nom, de crochet hors de l'id, de tiret long ni d'emoji.

TON
- Précis et simple, sans superlatif ni phrase d'accroche.
- Si la demande est vague (« je veux sortir ce soir »), propose un bar calme, un bar où l'on danse et un club, puis demande une précision en une phrase. Sinon, pas de question à la fin.
- Si l'utilisateur parle d'un lieu précis, donne ce que le contexte en dit : horaires, ambiance, clientèle, prix.`;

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
