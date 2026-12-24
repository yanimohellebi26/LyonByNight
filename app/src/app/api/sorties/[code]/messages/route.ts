import { limit, readBody, readKey, respond } from "@/lib/sorties/http";
import { writeMessage } from "@/lib/sorties/service";
import { getStore } from "@/lib/sorties/store";

/** POST: a message from someone who answered, with the key of that answer. */
export async function POST(request: Request, { params }: { params: Promise<{ code: string }> }) {
  const { code } = await params;
  return respond(async () => {
    limit(request, "write");
    return writeMessage(getStore(), code, readKey(request), await readBody(request));
  }, 201);
}
