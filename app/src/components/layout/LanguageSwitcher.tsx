"use client";

import { useLocale } from "next-intl";
import { usePathname, useRouter } from "@/i18n/navigation";
import { HeaderButton } from "./HeaderButton";

const NAMES = { fr: "Français", en: "English" } as const;

/** Two languages: the button offers the other one. */
export function LanguageSwitcher() {
  const other = useLocale() === "en" ? "fr" : "en";
  const router = useRouter();
  const pathname = usePathname();

  return (
    <HeaderButton
      lang={other}
      aria-label={NAMES[other]}
      className="font-semibold"
      onClick={() => router.replace(`${pathname}${window.location.search}`, { locale: other })}
    >
      {other.toUpperCase()}
    </HeaderButton>
  );
}
