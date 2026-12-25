import { useLocale, useTranslations } from "next-intl";
import { PlaceTile } from "@/components/guide/PlaceTile";
import { clock } from "@/lib/guide/line";
import { toListe } from "@/lib/guide/filters";
import { FIN, plages } from "@/lib/soir/soiree";
import { kmDe } from "@/lib/soir/ou";
import type { Coordonnees } from "@/types";
import type { Lieu } from "@/types/guide";

interface PlaceStripProps {
  readonly lieux: readonly Lieu[];
  /** On these nights the ordinary hours are given as such, never as "open". */
  readonly douteuse: boolean;
  readonly date: string;
  /** Where the visitor is: each place then says how far it stands. */
  readonly point?: Coordonnees;
}

/** Four places side by side; on a phone they slide. */
export function PlaceStrip({ lieux, douteuse, date, point }: PlaceStripProps) {
  const t = useTranslations("tonight");
  const locale = useLocale();

  const usual = (lieu: Lieu) => {
    const [from, to] = plages(lieu.ouvertures ?? [], date).findLast(([a]) => a < FIN) ?? [0, 0];
    return (
      <span className="block text-muted-foreground">
        {t("usual_hours", { from: clock(from, locale), to: clock(to, locale) })}
      </span>
    );
  };

  return (
    <ul className="scrollbar-hide -mx-4 flex snap-x gap-4 overflow-x-auto px-4 pb-1 pt-px *:w-[17rem] *:shrink-0 *:snap-start *:scroll-ml-4 md:mx-0 md:grid md:grid-cols-2 md:gap-5 md:px-1 md:*:w-auto xl:grid-cols-4">
      {lieux.map((lieu) => (
        <PlaceTile
          key={lieu.id}
          lieu={toListe(lieu, point && kmDe(lieu, point))}
          state={douteuse ? usual(lieu) : undefined}
          sizes="(min-width: 1280px) 20rem, (min-width: 768px) 45vw, 17rem"
        />
      ))}
    </ul>
  );
}
