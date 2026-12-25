import { limit, readBody, readKey, respond } from "@/lib/sorties/http";
import { checkOrganiser, deleteSortie, manageSortie, readSortie } from "@/lib/sorties/service";
import { getStore } from "@/lib/sorties/store";

interface Context {
  params: Promise<{ code: string }>;
}

/** GET: what anyone with the link sees. With a key, also checks that it is the organiser's. */
export async function GET(request: Request, { params }: Context) {
  const { code } = await params;
  return respond(async () => {
    limit(request, "read", code);
    if (request.headers.has("authorization")) await checkOrganiser(getStore(), code, readKey(request));
    return readSortie(getStore(), code);
  });
}

/** PATCH: the organiser changes, picks, closes or reopens. */
export async function PATCH(request: Request, { params }: Context) {
  const { code } = await params;
  return respond(async () => {
    limit(request, "write");
    return manageSortie(getStore(), code, readKey(request), await readBody(request));
  });
}

export async function DELETE(request: Request, { params }: Context) {
  const { code } = await params;
  return respond(async () => {
    limit(request, "write");
    await deleteSortie(getStore(), code, readKey(request));
  });
}
