import { useLocale, useTranslations } from "next-intl";
import { formatDay } from "@/lib/calendar/paris";
import { clock } from "@/lib/guide/line";
import { LIGNES, TCL, type Retour } from "@/lib/soir/transport";

const LINK = "font-semibold underline underline-offset-4 hover:no-underline";

/** Last metro and night buses, only as TCL gives them. */
export function WayHome({ retour, douteuse }: { readonly retour: Retour; readonly douteuse: boolean }) {
  const t = useTranslations("tonight");
  const locale = useLocale();
  const { metroTard, departs } = retour;

  return (
    <section id="rentrer" className="mb-16 scroll-mt-20 border-t border-border pt-5" data-testid="way-home">
      <h2 className="mb-3 text-4xl md:text-5xl">{t("home_title")}</h2>
      <div className="grid gap-x-12 gap-y-4 text-lg md:grid-cols-2">
        <div>
          <h3 className="font-semibold">{t("metro")}</h3>
          <p>{t(!metroTard ? "metro_unknown" : douteuse ? "metro_late_usual" : "metro_late")}</p>
        </div>
        <div>
          <h3 className="font-semibold">{t("night_bus")}</h3>
          {departs.length > 0 ? (
            <>
              <p>
                {t(douteuse ? "night_bus_usual" : "night_bus_times", {
                  times: new Intl.ListFormat(locale).format(departs.map((d) => clock(d, locale))),
                })}
              </p>
              <ul className="mt-1 text-[0.95rem] text-muted-foreground">
                {LIGNES.map((ligne) => (
                  <li key={ligne}>{ligne}</li>
                ))}
              </ul>
            </>
          ) : (
            <p>{t("night_bus_none")}</p>
          )}
        </div>
      </div>
      <p className="mt-4 text-[0.95rem]">
        {douteuse && <strong className="font-semibold">{t("home_doubt")} </strong>}
        <a href={TCL.url} target="_blank" rel="noopener noreferrer" className={LINK}>
          {t("home_source")}
        </a>
        {", "}
        <a href={TCL.lignes} target="_blank" rel="noopener noreferrer" className={LINK}>
          {t("home_lines")}
        </a>
        {", "}
        {t("home_read", { date: formatDay(TCL.lu_le, locale, { day: "numeric", month: "long", year: "numeric" }) })}
      </p>
    </section>
  );
}
