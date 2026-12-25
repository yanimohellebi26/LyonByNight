"use client";

import { useEffect } from "react";
import { useTranslations } from "next-intl";
import { MAIN_BUTTON } from "@/components/ui/main-button";

interface ErrorPageProps {
  readonly error: Error & { digest?: string };
  readonly reset: () => void;
}

export default function ErrorPage({ error, reset }: ErrorPageProps) {
  const t = useTranslations("error_page");

  useEffect(() => {
    console.error("[Lyon Night Guide] Error:", error);
  }, [error]);

  return (
    <div className="flex mx-auto min-h-[60vh] max-w-[84rem] flex-col items-start justify-center gap-6 px-4 md:px-8">
      <div className="space-y-2">
        <h1 className="text-5xl md:text-6xl">{t("title")}</h1>
        <p className="text-lg">
          {t("description")}
        </p>
      </div>
      <button type="button" onClick={reset} className={MAIN_BUTTON}>
        {t("retry")}
      </button>
    </div>
  );
}
