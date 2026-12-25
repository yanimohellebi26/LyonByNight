import { underDailyCap } from "@/lib/chat/daily-cap";
import { getChatModels } from "@/lib/chat/models";
import { SortieError } from "@/lib/sorties/erreurs";
import { TICKETS_A_DAY, limit, readKey, readPhoto, respond } from "@/lib/sorties/http";
import { checkBuyer } from "@/lib/sorties/service";
import { getStore } from "@/lib/sorties/store";
import { readTicket } from "@/lib/sorties/ticket";

export const maxDuration = 45;

/** POST: the photo of a receipt; answers its lines and total. Nothing is saved: the buyer checks, then adds the expense. */
export async function POST(request: Request, { params }: { params: Promise<{ code: string }> }) {
  const { code } = await params;
  return respond(async () => {
    limit(request, "write");
    await checkBuyer(getStore(), code, new URL(request.url).searchParams.get("auteur") ?? "", readKey(request));
    const photo = await readPhoto(request);
    const models = getChatModels();
    if (models.length === 0) throw new SortieError("indisponible");
    limit(request, "scan");
    if (!(await underDailyCap("ticket", TICKETS_A_DAY))) throw new SortieError("trop", 7200);
    return readTicket(models, photo);
  });
}
