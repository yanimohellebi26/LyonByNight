import { limit, readBody, readKey, respond } from "@/lib/sorties/http";
import { removeApport, takeApport } from "@/lib/sorties/service";
import { getStore } from "@/lib/sorties/store";

interface Context {
  params: Promise<{ code: string; id: string }>;
}

/** PATCH: "I'll bring it", or not any more. */
export async function PATCH(request: Request, { params }: Context) {
  const { code, id } = await params;
  return respond(async () => {
    limit(request, "write");
    return takeApport(getStore(), code, id, readKey(request), await readBody(request));
  });
}

export async function DELETE(request: Request, { params }: Context) {
  const { code, id } = await params;
  return respond(async () => {
    limit(request, "write");
    return removeApport(getStore(), code, id, readKey(request));
  });
}
