"use client";

import { useState } from "react";
import { Check, Share2 } from "lucide-react";
import { useTranslations } from "next-intl";

interface ShareButtonProps {
  readonly title: string;
  readonly text?: string;
  readonly className?: string;
}

/** Shares the current page, or copies its address when the browser cannot share. */
export function ShareButton({ title, text, className = "min-h-9" }: ShareButtonProps) {
  const t = useTranslations("lieu");
  const [copied, setCopied] = useState(false);

  async function handleShare() {
    const url = window.location.href;
    if (navigator.share) {
      try {
        await navigator.share({ title, text: text ?? title, url });
        return;
      } catch {
        // User cancelled or API failed, fall through to clipboard
      }
    }
    try {
      await navigator.clipboard.writeText(url);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      // Clipboard API not available
    }
  }

  const Icon = copied ? Check : Share2;
  return (
    <button type="button" onClick={handleShare} className={`flex items-center gap-2 hover:underline ${className}`}>
      <Icon className="size-4" aria-hidden="true" />
      <span aria-live="polite">{copied ? t("link_copied") : t("share")}</span>
    </button>
  );
}
