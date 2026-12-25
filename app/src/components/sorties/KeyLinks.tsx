"use client";

import { useTranslations } from "next-intl";
import { Check, Copy } from "lucide-react";
import { useCopy } from "./SharePanel";
import { LINK } from "./styles";

/* Links that open more than the page. The key stays after "#", which browsers never send. */
export const personalLink = (url: string, cle: string) => `${url}#moi=${cle}`;
const manageLink = (url: string, cle: string) => `${url}#gestion=${cle}`;

interface CopyLinkProps {
  readonly link: string;
  readonly label: string;
  readonly testId: string;
}

export function CopyLink({ link, label, testId }: CopyLinkProps) {
  const t = useTranslations("sortie");
  const [copied, copy] = useCopy();
  return (
    <button type="button" onClick={() => copy(link)} className={`${LINK} gap-2`} data-testid={testId}>
      {copied ? <Check className="size-4" aria-hidden="true" /> : <Copy className="size-4" aria-hidden="true" />}
      <span aria-live="polite">{copied ? t("copied") : label}</span>
    </button>
  );
}

interface KeyLinkProps {
  readonly url: string;
  readonly cle: string;
}

/** The way back to one's own answer from another device. */
export function MyLink({ url, cle }: KeyLinkProps) {
  const t = useTranslations("sortie");
  return (
    <div className="mt-1">
      <CopyLink link={personalLink(url, cle)} label={t("my_link")} testId="my-link" />
      <p className="text-muted-foreground">{t("my_link_text")}</p>
    </div>
  );
}

/** The same for the organiser: losing this browser would lose the outing. */
export function ManageLink({ url, cle }: KeyLinkProps) {
  const t = useTranslations("sortie");
  return (
    <div className="mt-4">
      <CopyLink link={manageLink(url, cle)} label={t("manage_link")} testId="manage-link" />
      <p className="max-w-[60ch] text-muted-foreground">{t("manage_link_text")}</p>
    </div>
  );
}
