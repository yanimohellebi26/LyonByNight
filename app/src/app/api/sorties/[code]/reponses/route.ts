import { limit, readBody, respond } from "@/lib/sorties/http";
import { answer } from "@/lib/sorties/service";
import { getStore } from "@/lib/sorties/store";

/** POST: a new person answers; the reply holds the key that lets this device change the answer. */
export async function POST(request: Request, { params }: { params: Promise<{ code: string }> }) {
  const { code } = await params;
  return respond(async () => {
    limit(request, "write");
    return answer(getStore(), code, await readBody(request));
  }, 201);
}
