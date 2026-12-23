"use client";

import { useTranslations } from "next-intl";
import { Link } from "@/i18n/navigation";
import { Home, Search } from "lucide-react";

export default function NotFoundPage() {
  const t = useTranslations("not_found_page");

  return (
    <div className="flex mx-auto min-h-[60vh] max-w-[84rem] flex-col justify-center gap-6 px-4 md:px-8">
      <div className="space-y-2">
        <h1 className="text-6xl md:text-8xl">{t("title")}</h1>
        <p className="text-lg">
          {t("description")}
        </p>
      </div>
      <div className="flex flex-wrap gap-3">
        <Link
          href="/"
          className="inline-flex items-center gap-2 min-h-12 rounded-sm bg-primary px-6 font-semibold text-primary-foreground"
        >
          <Home className="h-4 w-4" />
          {t("home")}
        </Link>
        <Link
          href="/explorer"
          className="inline-flex items-center gap-2 min-h-12 rounded-sm border border-input px-6 font-semibold hover:bg-secondary"
        >
          <Search className="h-4 w-4" />
          {t("explore")}
        </Link>
      </div>
    </div>
  );
}
