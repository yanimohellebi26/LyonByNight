import { getLocale, getTranslations } from "next-intl/server";
import { OpenHash } from "@/components/shared/OpenHash";
import { inLanguage } from "@/lib/guide/english";
import { euros } from "@/lib/guide/line";
import { rangeOf } from "@/lib/visite/highlights";
import { loadHighlights, loadPractical } from "@/lib/visite/load";
import { dayLabel } from "./format";

const host = (url: string) => new URL(url).hostname.replace(/^www\./, "");

/** Tickets, passes, bikes and rules, each with its sources and the day they were read. */
export async function Practical() {
  const t = await getTranslations("visiter");
  const locale = await getLocale();
  const lang = locale === "en" ? "en" : "fr";
  const entries = loadPractical();
  const festivals = loadHighlights();
  if (entries.length === 0) return null;

  const row = "border-b [&[open]>summary>svg]:rotate-180";
  const summary =
    "flex min-h-12 cursor-pointer list-none items-center justify-between gap-4 py-2 text-lg font-semibold hover:bg-card [&::-webkit-details-marker]:hidden";
  const chevron = (
    <svg
      viewBox="0 0 24 24"
      className="size-5 shrink-0 fill-none stroke-current stroke-2 transition-transform"
      aria-hidden="true"
    >
      <path d="m6 9 6 6 6-6" />
    </svg>
  );
  const links = (urls: readonly string[]) =>
    urls
      .filter((u, i) => urls.findIndex((x) => host(x) === host(u)) === i)
      .map((url, i) => (
        <span key={url}>
          {i > 0 && ", "}
          <a href={url} target="_blank" rel="noopener noreferrer" className="underline underline-offset-2">
            {host(url)}
          </a>
        </span>
      ));

  return (
    <section className="mx-auto max-w-[84rem] px-4 pb-24 md:px-8" data-testid="practical">
      <OpenHash />
      <h2 className="mb-5 text-4xl md:text-5xl">{t("practical")}</h2>
      <div className="border-t border-border">
        {entries.map((e, i) => (
          <details key={e.id} id={e.id} open={i === 0} className={`${row} scroll-mt-20`}>
            <summary className={summary}>
              {e[`titre_${lang}`]}
              {chevron}
            </summary>
            <div className="grid gap-x-10 gap-y-3 pb-5 md:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
              <div className="max-w-[60ch] space-y-2">
                <p>{e[`description_${lang}`]}</p>
                {e[`conseil_${lang}`] && <p>{e[`conseil_${lang}`]}</p>}
                <p className="text-[0.95rem] text-muted-foreground">
                  {links(e.sources)}.{" "}
                  {t("practical_checked", {
                    date: dayLabel(e.verifie_le, locale, { day: "numeric", month: "long", year: "numeric" }),
                  })}
                </p>
              </div>
              {e.tarifs.length > 0 && (
                <dl>
                  {e.tarifs.map((x) => (
                    <div key={x.libelle_fr} className="flex justify-between gap-4 border-b py-1.5 last:border-b-0">
                      <dt>{x[`libelle_${lang}`]}</dt>
                      <dd className="whitespace-nowrap font-semibold tabular-nums">{euros(x.prix_eur, locale)}</dd>
                    </div>
                  ))}
                </dl>
              )}
            </div>
          </details>
        ))}
        {festivals.length > 0 && (
          <details className={row}>
            <summary className={summary}>
              {t("festivals")}
              {chevron}
            </summary>
            <ul className="grid gap-x-10 gap-y-3 pb-5 md:grid-cols-2">
              {festivals.map((h) => {
                const range = rangeOf(h);
                const day = (d: string) => dayLabel(d, locale, { day: "numeric", month: "long", year: "numeric" });
                return (
                  <li key={h.nom}>
                    <p>
                      <strong className="font-semibold">{h.nom}</strong>
                      {", "}
                      {range ? (
                        `${day(range.from)} – ${day(range.to)}`
                      ) : (
                        h.saison && (lang === "en" ? inLanguage(h.saison, lang).text : h.saison.toLowerCase())
                      )}
                    </p>
                    <p className="text-[0.95rem] text-muted-foreground">
                      {h.pourquoi[lang]} {links(h.sources)}
                    </p>
                  </li>
                );
              })}
            </ul>
          </details>
        )}
      </div>
    </section>
  );
}
