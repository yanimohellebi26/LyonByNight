import { useTranslations } from "next-intl";
import { PlacePicture } from "@/components/guide/PlacePicture";
import { Link } from "@/i18n/navigation";
import { placeLine } from "@/lib/guide/line";
import type { LieuPourParler } from "@/lib/rencontrer/lieux";

/** Bars where one talks to the next table: why, and which guide says so. */
export function TalkPlaces({ places }: { readonly places: readonly LieuPourParler[] }) {
  const t = useTranslations("meet");
  return (
    <ul className="grid gap-x-10 border-t border-border md:grid-cols-2">
      {places.map(({ lieu, raisons }) => (
        <li key={lieu.id} className="group flex gap-4 border-b border-border py-3" data-testid="talk-place">
          <PlacePicture photo={lieu.photo} univers={lieu.univers} sizes="6rem" className="size-20 shrink-0 rounded-lg" />
          <div className="min-w-0">
            <h3 className="font-display text-[1.6rem] font-extrabold leading-none">
              <Link href={`/lieu/${lieu.slug}`} className="group-hover:text-primary">
                {lieu.nom}
              </Link>
            </h3>
            <p className="mt-1 font-semibold first-letter:uppercase">{raisons.map((r) => t(`why.${r}`)).join(", ")}</p>
            <p className="text-[0.95rem] text-muted-foreground">
              {placeLine(lieu)}
              <br />
              {t("according_to")}{" "}
              {lieu.guides.slice(0, 3).map((g, i) => (
                <span key={g.url + g.nom}>
                  {i > 0 && ", "}
                  <a href={g.url} target="_blank" rel="noopener noreferrer" className="underline underline-offset-2 hover:text-foreground">
                    {g.nom}
                  </a>
                </span>
              ))}
            </p>
          </div>
        </li>
      ))}
    </ul>
  );
}
