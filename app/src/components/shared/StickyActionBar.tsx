import { Navigation2 } from "lucide-react";
import { useTranslations } from "next-intl";
import { FavoriteButton } from "@/components/shared/FavoriteButton";
import { ShareButton } from "@/components/shared/ShareButton";

interface StickyActionBarProps {
  readonly lieuId: string;
  readonly lieuNom: string;
  /** Address of the route, when the venue can be located */
  readonly directions: string | null;
}

const ACTION = "h-12 flex-1 justify-center font-semibold";

/** Phone only: route, share and favourite, above the navigation. */
export function StickyActionBar({ lieuId, lieuNom, directions }: StickyActionBarProps) {
  const t = useTranslations("lieu");

  return (
    <div className="fixed inset-x-0 bottom-16 z-40 flex border-t-2 border-primary bg-background md:hidden">
      {directions && (
        <a
          href={directions}
          target="_blank"
          rel="noopener noreferrer"
          className={`flex items-center gap-2 bg-primary text-primary-foreground ${ACTION}`}
        >
          <Navigation2 className="size-4" aria-hidden="true" />
          {t("directions")}
        </a>
      )}
      <ShareButton title={lieuNom} className={ACTION} />
      <FavoriteButton lieuId={lieuId} className={ACTION} />
    </div>
  );
}
