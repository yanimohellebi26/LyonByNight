"use client";

import { useEffect, useState } from "react";
import { useTranslations } from "next-intl";
import { X } from "lucide-react";
import { MAIN_BUTTON } from "@/components/ui/main-button";
import { usePWA } from "@/hooks/usePWA";

/** Offers to install the site, once, 15 s after opening and only where it can be installed. */
export function InstallPrompt() {
  const t = useTranslations("pwa");
  const { canInstall, isInstalled, isIOS, promptInstall, dismiss } = usePWA();
  const [visible, setVisible] = useState(false);
  const available = (canInstall || isIOS) && !isInstalled;

  useEffect(() => {
    if (!available) return;
    const timer = setTimeout(() => setVisible(true), 15_000);
    return () => clearTimeout(timer);
  }, [available]);

  if (!visible || !available) return null;

  const close = () => {
    setVisible(false);
    dismiss();
  };

  return (
    <div className="fixed inset-x-4 bottom-20 z-50 rounded-sm border-2 border-primary bg-background p-4 md:bottom-6 md:left-auto md:right-6 md:max-w-sm">
      <button
        type="button"
        onClick={close}
        aria-label={t("install_dismiss")}
        className="absolute right-1 top-1 grid size-10 place-items-center rounded-sm hover:bg-secondary"
      >
        <X className="size-4" />
      </button>
      <p className="pr-8 font-semibold">{t("install_title")}</p>
      <p className="mt-1 text-[0.95rem]">{isIOS ? t("ios_instructions") : t("install_description")}</p>
      {!isIOS && (
        <button type="button" className={`mt-3 ${MAIN_BUTTON}`} onClick={promptInstall}>
          {t("install_button")}
        </button>
      )}
    </div>
  );
}
