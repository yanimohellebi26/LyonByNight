import { limit, readBody, readKey, respond } from "@/lib/sorties/http";
import { changeAnswer, removeAnswer } from "@/lib/sorties/service";
import { getStore } from "@/lib/sorties/store";

interface Context {
  params: Promise<{ code: string; id: string }>;
}

export async function PATCH(request: Request, { params }: Context) {
  const { code, id } = await params;
  return respond(async () => {
    limit(request, "write");
    return changeAnswer(getStore(), code, id, readKey(request), await readBody(request));
  });
}

export async function DELETE(request: Request, { params }: Context) {
  const { code, id } = await params;
  return respond(async () => {
    limit(request, "write");
    return removeAnswer(getStore(), code, id, readKey(request));
  });
}
