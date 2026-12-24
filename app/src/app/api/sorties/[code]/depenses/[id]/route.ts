import { limit, readKey, respond } from "@/lib/sorties/http";
import { removeDepense } from "@/lib/sorties/service";
import { getStore } from "@/lib/sorties/store";

interface Context {
  params: Promise<{ code: string; id: string }>;
}

export async function DELETE(request: Request, { params }: Context) {
  const { code, id } = await params;
  return respond(async () => {
    limit(request, "write");
    return removeDepense(getStore(), code, id, readKey(request));
  });
}
