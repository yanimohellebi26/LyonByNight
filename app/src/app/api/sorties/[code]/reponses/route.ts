import { limit, readBody, readKey, respond } from "@/lib/sorties/http";
import { answer, whoHolds } from "@/lib/sorties/service";
import { getStore } from "@/lib/sorties/store";

interface Context {
  params: Promise<{ code: string }>;
}

/** GET: whose answer a key opens, for a personal link. */
export async function GET(request: Request, { params }: Context) {
  const { code } = await params;
  return respond(async () => {
    limit(request, "write");
    return whoHolds(getStore(), code, readKey(request));
  });
}

/**
 * POST: a new person answers; the reply holds the key that lets this device change the answer.
 * With the organiser's key, adds someone on their behalf.
 */
export async function POST(request: Request, { params }: Context) {
  const { code } = await params;
  return respond(async () => {
    limit(request, "write");
    return answer(getStore(), code, await readBody(request), readKey(request));
  }, 201);
}
