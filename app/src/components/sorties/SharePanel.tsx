"use client";

import { useState } from "react";
import { useTranslations } from "next-intl";
import { Check, Copy, QrCode as QrIcon, Share2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useInBrowser } from "@/hooks/useMesSorties";
import { QrCode } from "./QrCode";
import { ACTION_MAIN, ACTION_SECOND } from "./styles";

/** Copies a text and says so for two seconds. */
export function useCopy(): [boolean, (text: string) => Promise<void>] {
  const [copied, setCopied] = useState(false);
  return [
    copied,
    async (text) => {
      try {
        await navigator.clipboard.writeText(text);
        setCopied(true);
        setTimeout(() => setCopied(false), 2000);
      } catch {
        // The address stays selectable on the page.
      }
    },
  ];
}

interface SharePanelProps {
  readonly url: string;
  /** The invitation in one sentence, sent with the link */
  readonly message: string;
  readonly title: string;
  /** The message matters as much as the link: it is shown, and copied with it */
  readonly announce?: boolean;
}

/** One tap to tell the group what was settled: the phone's own sheet, or WhatsApp. */
export function TellGroup({ url, message, title }: SharePanelProps) {
  const t = useTranslations("sortie");
  const inBrowser = useInBrowser();
  if (inBrowser && typeof navigator.share === "function") {
    return (
      <Button size="lg" onClick={() => navigator.share({ title, text: message, url }).catch(() => {})}>
        <Share2 aria-hidden="true" />
        {t("tell_group")}
      </Button>
    );
  }
  return (
    <a href={whatsapp(message, url)} target="_blank" rel="noopener noreferrer" className={ACTION_MAIN}>
      {t("tell_group_whatsapp")}
    </a>
  );
}

const whatsapp = (message: string, url: string) => `https://wa.me/?text=${encodeURIComponent(`${message} ${url}`)}`;

/** The link, and the ways to send it: the phone's own sheet when there is one, WhatsApp, a copy, a QR code. */
export function SharePanel({ url, message, title, announce = false }: SharePanelProps) {
  const t = useTranslations("sortie");
  const inBrowser = useInBrowser();
  const [copied, copy] = useCopy();
  const [qr, setQr] = useState(false);
  const canShare = inBrowser && typeof navigator.share === "function";

  return (
    <div data-testid="share-panel">
      {announce && (
        <p className="mb-3 border-l-4 border-signal pl-4 text-lg [overflow-wrap:anywhere]" data-testid="share-message">
          {message}
        </p>
      )}
      <p className="mb-3 select-all break-all border border-input bg-card px-3 py-2.5 text-lg" data-testid="share-link">
        {url.replace(/^https?:\/\//, "")}
      </p>
      <div className="grid grid-cols-2 gap-2 sm:flex sm:flex-wrap">
        {canShare && (
          <Button
            size="lg"
            onClick={() => navigator.share({ title, text: message, url }).catch(() => {})}
            className="col-span-2"
          >
            <Share2 aria-hidden="true" />
            {t("share")}
          </Button>
        )}
        <Button size="lg" variant={canShare ? "outline" : "default"} onClick={() => copy(announce ? `${message} ${url}` : url)} className={`px-3 sm:px-6 ${announce ? "max-sm:col-span-2" : ""}`}>
          {copied ? <Check aria-hidden="true" /> : <Copy aria-hidden="true" />}
          <span aria-live="polite">{copied ? t("copied") : t(announce ? "copy_message" : "copy_link")}</span>
        </Button>
        <a
          href={whatsapp(message, url)}
          target="_blank"
          rel="noopener noreferrer"
          className={ACTION_SECOND}
        >
          WhatsApp
        </a>
        <Button
          size="lg"
          variant="outline"
          aria-expanded={qr}
          onClick={() => setQr(!qr)}
          className={announce ? "" : canShare ? "col-span-2" : "col-span-2 sm:col-auto"}
        >
          <QrIcon aria-hidden="true" />
          {t("qr")}
        </Button>
      </div>
      {qr && (
        <figure className="mt-4 w-full max-w-64">
          <QrCode text={url} label={t("qr_label")} className="w-full border border-input" />
          <figcaption className="mt-2 text-muted-foreground">{t("qr_hint")}</figcaption>
        </figure>
      )}
    </div>
  );
}
