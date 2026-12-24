import { limit, readKey, respond } from "@/lib/sorties/http";
import { removeMessage } from "@/lib/sorties/service";
import { getStore } from "@/lib/sorties/store";

export async function DELETE(request: Request, { params }: { params: Promise<{ code: string; id: string }> }) {
  const { code, id } = await params;
  return respond(async () => {
    limit(request, "write");
    return removeMessage(getStore(), code, id, readKey(request));
  });
}
