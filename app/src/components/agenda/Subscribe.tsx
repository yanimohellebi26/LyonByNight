"use client";

import { useId, useState } from "react";
import { useTranslations } from "next-intl";
import { CalendarSync, Check, Copy } from "lucide-react";
import { subscribeUrls } from "@/lib/calendar/ics";

const ACTION = "flex min-h-11 items-center gap-2 rounded-sm border border-input px-4 font-semibold hover:bg-secondary";

/** The same filters as a calendar that keeps itself up to date. */
export function Subscribe({ chemin, resume }: { readonly chemin: string; readonly resume: string }) {
  const t = useTranslations("agenda");
  const id = useId();
  const [ouvert, setOuvert] = useState(false);
  const [copie, setCopie] = useState(false);
  // Read once open, so never on the server.
  const adresse = ouvert ? `${window.location.origin}${chemin}` : "";
  const liens = ouvert ? subscribeUrls(adresse) : null;

  return (
    <div>
      <button type="button" aria-expanded={ouvert} aria-controls={id} onClick={() => setOuvert(!ouvert)} className={ACTION}>
        <CalendarSync className="size-5" aria-hidden="true" />
        {t("subscribe")}
      </button>
      <div id={id} hidden={!ouvert} className="mt-2 max-w-xl border-2 border-primary p-4">
        <p>{t("subscribe_text", { selection: resume })}</p>
        <div className="mt-3 flex flex-wrap gap-2">
          <a href={liens?.webcal} className={ACTION}>
            {t("subscribe_app")}
          </a>
          <a href={liens?.google} target="_blank" rel="noopener noreferrer" className={ACTION}>
            Google Agenda
          </a>
          <button
            type="button"
            onClick={async () => {
              try {
                await navigator.clipboard.writeText(adresse);
                setCopie(true);
              } catch {
                setCopie(false);
              }
            }}
            className={ACTION}
          >
            {copie ? <Check className="size-4" aria-hidden="true" /> : <Copy className="size-4" aria-hidden="true" />}
            <span aria-live="polite">{copie ? t("copied") : t("copy")}</span>
          </button>
        </div>
        <label className="mt-3 block text-[0.95rem] text-muted-foreground">
          {t("subscribe_address")}
          <input
            readOnly
            value={adresse}
            onFocus={(e) => e.target.select()}
            className="mt-1 h-11 w-full rounded-sm border border-input bg-card px-3 text-foreground"
          />
        </label>
      </div>
    </div>
  );
}
