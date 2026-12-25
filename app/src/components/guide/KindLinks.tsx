import { useTranslations } from "next-intl";
import { Link } from "@/i18n/navigation";
import { kindPath, kinds } from "@/lib/guide/kinds";
import { zoneName, zoneOf } from "@/lib/guide/line";
import type { Lieu } from "@/types/guide";

const CHIP =
  "flex min-h-11 items-center gap-1.5 rounded-full border border-border bg-card px-4 text-[0.95rem] transition-colors hover:border-foreground";
/** What people look for most often by its kind, a few from each part of the guide. */
const FIRST = [
  "bouchon", "restaurant", "bar", "cocktails", "club", "rooftop", "cafe-wifi", "boulangerie",
  "marche", "musee", "monument", "traboule", "parc", "theatre", "salle-de-sport", "librairie",
] as const;

/** "Lyon", "Lyon 2e", "Villeurbanne": what follows the kind in a title. */
export const placeName = (zone: string | null) => (zone === null ? "Lyon" : zoneName(zone));

interface KindChipProps {
  readonly href: string;
  readonly count?: number;
  readonly children: React.ReactNode;
}

export function KindChip({ href, count, children }: KindChipProps) {
  return (
    <li>
      <Link href={href} className={CHIP}>
        {children}
        {count !== undefined && <span className="text-sm tabular-nums text-muted-foreground">{count}</span>}
      </Link>
    </li>
  );
}

/** Some kinds of places, each a link to its page, then the way to all of them. */
export function KindLinks({ heading: Heading = "h2" }: { readonly heading?: "h2" | "h3" }) {
  const t = useTranslations("listing");
  const shown = FIRST.flatMap((genre) => kinds().get(genre) ?? []);
  return (
    <div className="mt-14" data-testid="kind-links">
      <Heading className="mb-4 text-3xl md:text-4xl">{t("index_title")}</Heading>
      <ul className="flex flex-wrap gap-2">
        {shown.map(({ genre, total }) => (
          <KindChip key={genre} href={`/guide/${genre}`} count={total}>
            {t(`kinds.${genre}` as "kinds.bar")}
          </KindChip>
        ))}
        <KindChip href="/guide">{t("all_kinds")}</KindChip>
      </ul>
    </div>
  );
}

/** From a place to the pages of its kinds, in its district first. */
export function KindsOf({ lieu }: { readonly lieu: Pick<Lieu, "genres" | "arrondissement" | "commune"> }) {
  const t = useTranslations("listing");
  const zone = zoneOf(lieu);
  const links = [...(zone ? [zone] : []), null].flatMap((z) =>
    [...new Set(lieu.genres)].flatMap((genre) => {
      const href = kindPath(genre, z);
      return href ? [{ href, text: t("title", { kind: t(`kinds.${genre}` as "kinds.bar"), place: placeName(z) }) }] : [];
    }),
  );
  if (links.length === 0) return null;
  return (
    <nav aria-label={t("all_of_kind")} className="mt-12" data-testid="kinds-of">
      <ul className="flex flex-wrap gap-2">
        {links.map(({ href, text }) => (
          <KindChip key={href} href={href}>
            {text}
          </KindChip>
        ))}
      </ul>
    </nav>
  );
}
