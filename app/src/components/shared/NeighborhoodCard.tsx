import Image from "next/image";
import { useLocale } from "next-intl";
import { Link } from "@/i18n/navigation";
import { QUARTIERS, type Quartier } from "@/lib/quartiers";

function NeighborhoodCard({ quartier }: { readonly quartier: Quartier }) {
  const lang = useLocale() === "en" ? "en" : "fr";

  return (
    <Link
      href={`/explorer?arrondissement=${quartier.arrondissement}`}
      className="group relative block h-48 overflow-hidden rounded-2xl border border-border/50 hover:border-primary/40"
    >
      <Image
        src={quartier.image}
        alt={quartier.alt[lang]}
        fill
        className="object-cover transition-transform duration-500 group-hover:scale-105"
        sizes="(max-width: 1024px) 50vw, 33vw"
      />
      <div className="absolute inset-0 bg-gradient-to-t from-black/70 via-black/20 to-transparent" />
      <div className="absolute bottom-3 left-3 right-3">
        <h3 className="font-display text-lg font-bold text-white drop-shadow-md">{quartier.name[lang]}</h3>
        <p className="text-xs text-white/80">{quartier.description[lang]}</p>
      </div>
    </Link>
  );
}

export function NeighborhoodGrid() {
  return (
    <>
      {QUARTIERS.map((q) => (
        <NeighborhoodCard key={q.id} quartier={q} />
      ))}
    </>
  );
}
