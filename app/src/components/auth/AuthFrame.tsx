import { getTranslations } from "next-intl/server";
import { LyonPlan } from "@/components/home/LyonPlan";
import { getAllLieux } from "@/lib/data/lieux";
import type { Lieu } from "@/types";

async function venues(): Promise<Lieu[]> {
  try {
    return await getAllLieux();
  } catch (err) {
    console.error("[auth] venues failed:", err);
    return [];
  }
}

/** Sign-in pages: the form, beside the city it opens. */
export async function AuthFrame({ children }: { readonly children: React.ReactNode }) {
  const t = await getTranslations("auth");

  return (
    <div className="lg:grid lg:min-h-[calc(100dvh-4rem)] lg:grid-cols-[minmax(0,1fr)_minmax(24rem,46vw)]">
      <div className="px-4 py-10 md:px-8 lg:my-auto lg:pl-[max(2rem,calc((100vw-84rem)/2+2rem))]">
        <div className="mx-auto max-w-md lg:mx-0">{children}</div>
      </div>
      <aside className="night flex flex-col justify-center gap-4 px-6 py-10">
        <div className="mx-auto w-full max-w-[38rem]">
          <LyonPlan lieux={await venues()} />
        </div>
        <p className="mx-auto max-w-[38rem]">{t("plan_note")}</p>
      </aside>
    </div>
  );
}
