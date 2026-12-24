"use client";

import { Moon, Sun } from "lucide-react";
import { useTranslations } from "next-intl";
import { useTheme } from "@/hooks/useTheme";
import { HeaderButton } from "./HeaderButton";

export function ThemeToggle({ className }: { readonly className?: string }) {
  const t = useTranslations("common");
  const { theme, toggleTheme } = useTheme();
  const Icon = theme === "dark" ? Sun : Moon;

  return (
    <HeaderButton
      className={className}
      onClick={toggleTheme}
      aria-label={theme === "dark" ? t("theme_day") : t("theme_night")}
    >
      <Icon className="size-5" />
    </HeaderButton>
  );
}
