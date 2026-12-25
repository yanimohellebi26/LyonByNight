import { limit, readBody, readKey, respond } from "@/lib/sorties/http";
import { removeDepense, shareDepense } from "@/lib/sorties/service";
import { getStore } from "@/lib/sorties/store";

interface Context {
  params: Promise<{ code: string; id: string }>;
}

/** PATCH: who shares it. */
export async function PATCH(request: Request, { params }: Context) {
  const { code, id } = await params;
  return respond(async () => {
    limit(request, "write");
    return shareDepense(getStore(), code, id, readKey(request), await readBody(request));
  });
}

export async function DELETE(request: Request, { params }: Context) {
  const { code, id } = await params;
  return respond(async () => {
    limit(request, "write");
    return removeDepense(getStore(), code, id, readKey(request));
  });
}
