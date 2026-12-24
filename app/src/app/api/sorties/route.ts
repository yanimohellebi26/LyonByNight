import { limit, readBody, respond } from "@/lib/sorties/http";
import { createSortie } from "@/lib/sorties/service";
import { getStore } from "@/lib/sorties/store";

/** POST /api/sorties: creates an outing; answers its code and the organiser's key, once. */
export async function POST(request: Request) {
  return respond(async () => {
    limit(request, "create");
    return createSortie(getStore(), await readBody(request));
  }, 201);
}
