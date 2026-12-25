import { useLocale, useTranslations } from "next-intl";
import { Link } from "@/i18n/navigation";
import { QUARTIERS } from "@/lib/quartiers";
import { ThemeToggle } from "./ThemeToggle";

/** What the five pages of the navigation leave out. */
const LINKS = [
  ["/ce-soir", "tonight"],
  ["/rencontrer", "meet"],
  ["/comparer", "compare"],
  ["/guide", "kinds"],
  ["/soiree", "evening"],
  ["/mes-sorties", "outings"],
  ["/vie-etudiante", "student_life"],
  ["/mentions-legales", "legal"],
] as const;

export function Footer() {
  const t = useTranslations("footer");
  const lang = useLocale() === "en" ? "en" : "fr";

  return (
    <footer className="border-t border-border">
      <div className="mx-auto max-w-[84rem] space-y-3 px-4 py-8 pb-28 text-sm leading-relaxed text-muted-foreground md:px-8 md:pb-10">
        <div className="flex items-start justify-between gap-x-6">
          <ul className="flex flex-wrap gap-x-6 text-base text-foreground">
            {LINKS.map(([href, key]) => (
              <li key={href}>
                <Link href={href} className="flex min-h-11 items-center underline-offset-4 hover:underline">
                  {t(key)}
                </Link>
              </li>
            ))}
          </ul>
          <ThemeToggle className="text-foreground sm:hidden" />
        </div>
        <p>{t("disclaimer")}</p>
        <p>
          {t("author")}{" "}
          <a href="https://www.yanimohellebi.tech" className="inline-flex min-h-11 items-center underline underline-offset-2 hover:text-foreground">
            Yani Mohellebi
          </a>
          {", "}
          <a href="https://github.com/yanimohellebi26/LyonByNight" className="inline-flex min-h-11 items-center underline underline-offset-2 hover:text-foreground">
            {t("code")}
          </a>
        </p>
        <p data-testid="data-credits">{t("data_credits")}</p>
        <p data-testid="photo-credits">
          {t("photo_credits")}{" "}
          {QUARTIERS.map((q, i) => (
            <span key={q.id}>
              {i > 0 && ", "}
              {q.name[lang]}{" "}
              <a
                href={q.credit.source}
                target="_blank"
                rel="noopener noreferrer"
                className="underline underline-offset-2 hover:text-foreground"
              >
                {q.credit.author}
              </a>{" "}
              ({q.credit.license})
            </span>
          ))}
          .{" "}
          <Link href="/photos" className="underline underline-offset-2 hover:text-foreground">
            {t("all_photos")}
          </Link>
          . {t("plan_credits")}
        </p>
      </div>
    </footer>
  );
}
