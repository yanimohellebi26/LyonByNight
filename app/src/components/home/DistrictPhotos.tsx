import Image from "next/image";
import { useLocale } from "next-intl";
import { Link } from "@/i18n/navigation";
import { QUARTIERS } from "@/lib/quartiers";

/** The six district photographs. */
export function DistrictPhotos() {
  const lang = useLocale() === "en" ? "en" : "fr";

  return (
    <ul className="grid grid-cols-2 gap-x-4 gap-y-8 md:grid-cols-3 md:gap-x-6">
      {QUARTIERS.map((q) => (
        <li key={q.id}>
          <Link href={`/explorer?arrondissement=${q.arrondissement}`} className="group block">
            <span className="relative block aspect-[3/2] overflow-hidden rounded-xl">
              <Image
                src={`/images/quartiers/${q.id}.webp`}
                alt={q.alt[lang]}
                fill
                sizes="(min-width: 768px) 33vw, 50vw"
                className="object-cover transition-transform duration-300 group-hover:scale-[1.03] motion-reduce:transition-none"
              />
            </span>
            <span className="mt-2 block font-display text-[1.75rem] font-extrabold leading-none group-hover:text-primary">
              {q.name[lang]}
            </span>
            <span className="mt-1 block text-[0.95rem] text-muted-foreground">{q.description[lang]}</span>
          </Link>
        </li>
      ))}
    </ul>
  );
}
