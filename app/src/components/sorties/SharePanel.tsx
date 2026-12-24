"use client";

import { useState } from "react";
import { useTranslations } from "next-intl";
import { Check, Copy, QrCode as QrIcon, Share2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useInBrowser } from "@/hooks/useMesSorties";
import { QrCode } from "./QrCode";
import { ACTION_SECOND } from "./styles";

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
}

/** The link, and the ways to send it: the phone's own sheet when there is one, WhatsApp, a copy, a QR code. */
export function SharePanel({ url, message, title }: SharePanelProps) {
  const t = useTranslations("sortie");
  const inBrowser = useInBrowser();
  const [copied, copy] = useCopy();
  const [qr, setQr] = useState(false);
  const canShare = inBrowser && typeof navigator.share === "function";

  return (
    <div data-testid="share-panel">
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
        <Button size="lg" variant={canShare ? "outline" : "default"} onClick={() => copy(url)} className="px-3 sm:px-6">
          {copied ? <Check aria-hidden="true" /> : <Copy aria-hidden="true" />}
          <span aria-live="polite">{copied ? t("copied") : t("copy_link")}</span>
        </Button>
        <a
          href={`https://wa.me/?text=${encodeURIComponent(`${message} ${url}`)}`}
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
          className={canShare ? "col-span-2" : "col-span-2 sm:col-auto"}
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
