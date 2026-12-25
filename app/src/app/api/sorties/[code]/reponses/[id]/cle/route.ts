import { limit, readKey, respond } from "@/lib/sorties/http";
import { renewKey } from "@/lib/sorties/service";
import { getStore } from "@/lib/sorties/store";

/** POST: the organiser makes a new personal link for someone who changed phones. */
export async function POST(request: Request, { params }: { params: Promise<{ code: string; id: string }> }) {
  const { code, id } = await params;
  return respond(async () => {
    limit(request, "write");
    return renewKey(getStore(), code, id, readKey(request));
  }, 201);
}
