import { useLocale, useTranslations } from "next-intl";
import { Link } from "@/i18n/navigation";
import { QUARTIERS } from "@/lib/quartiers";

export function Footer() {
  const t = useTranslations("footer");
  const lang = useLocale() === "en" ? "en" : "fr";

  return (
    <footer className="border-t">
      <div className="mx-auto max-w-7xl space-y-3 px-4 py-10 pb-28 text-xs leading-relaxed text-muted-foreground md:pb-10">
        <p>
          {t("disclaimer")}{" "}
          <Link href="/mentions-legales" className="underline underline-offset-2 hover:text-foreground">
            {t("legal")}
          </Link>
        </p>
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
          . {t("plan_credits")}
        </p>
      </div>
    </footer>
  );
}
