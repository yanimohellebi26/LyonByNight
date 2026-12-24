import { limit, readBody, readKey, respond } from "@/lib/sorties/http";
import { addDepense } from "@/lib/sorties/service";
import { getStore } from "@/lib/sorties/store";

/** POST: what one has paid for the group. */
export async function POST(request: Request, { params }: { params: Promise<{ code: string }> }) {
  const { code } = await params;
  return respond(async () => {
    limit(request, "write");
    return addDepense(getStore(), code, readKey(request), await readBody(request));
  }, 201);
}
