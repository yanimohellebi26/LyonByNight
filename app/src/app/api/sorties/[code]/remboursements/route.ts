import { limit, readBody, readKey, respond } from "@/lib/sorties/http";
import { payBack } from "@/lib/sorties/service";
import { getStore } from "@/lib/sorties/store";

/** POST: one person has paid another back. Undone like an expense, by DELETE /depenses/<id>. */
export async function POST(request: Request, { params }: { params: Promise<{ code: string }> }) {
  const { code } = await params;
  return respond(async () => {
    limit(request, "write");
    return payBack(getStore(), code, readKey(request), await readBody(request));
  }, 201);
}
