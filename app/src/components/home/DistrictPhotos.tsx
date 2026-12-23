import Image from "next/image";
import { useLocale } from "next-intl";
import { Link } from "@/i18n/navigation";
import { QUARTIERS } from "@/lib/quartiers";

/** The six district photographs, printed as a dot screen: one version per theme. */
export function DistrictPhotos() {
  const lang = useLocale() === "en" ? "en" : "fr";

  return (
    <ul className="grid grid-cols-2 gap-x-4 gap-y-8 md:grid-cols-3 md:gap-x-6">
      {QUARTIERS.map((q) => (
        <li key={q.id}>
          <Link href={`/explorer?arrondissement=${q.arrondissement}`} className="group block">
            <span className="relative block aspect-[3/2]">
              {(["jour", "nuit"] as const).map((theme) => (
                <Image
                  key={theme}
                  src={`/images/quartiers/${q.id}-${theme}.webp`}
                  alt={q.alt[lang]}
                  fill
                  unoptimized // resampling again would blur the dots
                  className={`object-cover ${theme === "jour" ? "dark:hidden" : "hidden dark:block"}`}
                />
              ))}
            </span>
            <span className="mt-2 block font-display text-[1.75rem] font-extrabold leading-none decoration-signal decoration-[3px] underline-offset-4 group-hover:underline">
              {q.name[lang]}
            </span>
            <span className="mt-1 block text-[0.95rem] text-muted-foreground">{q.description[lang]}</span>
          </Link>
        </li>
      ))}
    </ul>
  );
}
