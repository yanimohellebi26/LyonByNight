import { useLocale } from "next-intl";
import { Link } from "@/i18n/navigation";
import type { Lieu } from "@/types";

/** Shortcuts to a filtered list. `match` mirrors what /api/lieux does with `filter`. */
const COLLECTIONS = [
  {
    id: "jazz",
    title: { fr: "Bars jazz", en: "Jazz bars" },
    filter: "musique=jazz",
    match: (l: Lieu) => l.musique.some((m) => m.toLowerCase().includes("jazz")),
  },
  {
    id: "rooftop",
    title: { fr: "Rooftops", en: "Rooftops" },
    filter: "q=rooftop",
    match: (l: Lieu) => [l.nom, l.description, l.categorie].some((v) => v?.toLowerCase().includes("rooftop")),
  },
  {
    id: "budget",
    title: { fr: "Petits prix", en: "Low prices" },
    filter: "fourchette=%E2%82%AC",
    match: (l: Lieu) => l.prix.fourchette === "€",
  },
  {
    id: "clubs",
    title: { fr: "Clubs", en: "Clubs" },
    filter: "type=club",
    match: (l: Lieu) => l.type === "club",
  },
] as const;

export function CollectionGrid({ lieux }: { readonly lieux: readonly Lieu[] }) {
  const locale = useLocale();

  return (
    <>
      {COLLECTIONS.map((c) => (
        <Link
          key={c.id}
          href={`/explorer?${c.filter}`}
          className="block min-w-[180px] flex-shrink-0 rounded-2xl border bg-card p-4 transition-colors hover:border-primary/40 md:min-w-0"
        >
          <h3 className="font-display text-base font-bold leading-tight">{locale === "en" ? c.title.en : c.title.fr}</h3>
          <p className="mt-0.5 text-xs text-muted-foreground">
            {lieux.filter(c.match).length} {locale === "en" ? "venues" : "lieux"}
          </p>
        </Link>
      ))}
    </>
  );
}
