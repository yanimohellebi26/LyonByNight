import { limit, readBody, readKey, respond } from "@/lib/sorties/http";
import { addApport } from "@/lib/sorties/service";
import { getStore } from "@/lib/sorties/store";

/** POST: something to bring, taken at once or left to the others. */
export async function POST(request: Request, { params }: { params: Promise<{ code: string }> }) {
  const { code } = await params;
  return respond(async () => {
    limit(request, "write");
    return addApport(getStore(), code, readKey(request), await readBody(request));
  }, 201);
}
