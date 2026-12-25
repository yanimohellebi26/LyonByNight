"use client";

import { Suspense, useCallback, useEffect, useState } from "react";
import { useTranslations } from "next-intl";
import { MessageCircleQuestion, Search } from "lucide-react";
import { useAssistant } from "@/components/chat/ChatProvider";
import { SearchOverlay } from "@/components/shared/SearchOverlay";
import { Link, usePathname } from "@/i18n/navigation";
import { HeaderButton } from "./HeaderButton";
import { NAV } from "./nav";
import { LanguageSwitcher } from "./LanguageSwitcher";
import { Opening } from "./Opening";
import { ThemeToggle } from "./ThemeToggle";

export function Header() {
  const t = useTranslations("nav");
  const tCommon = useTranslations("common");
  const pathname = usePathname();
  const { open: openAssistant, preload } = useAssistant();
  const [searchOpen, setSearchOpen] = useState(false);

  // Open search overlay with Cmd+K / Ctrl+K
  useEffect(() => {
    function handleKeyDown(e: KeyboardEvent) {
      if ((e.metaKey || e.ctrlKey) && e.key === "k") {
        e.preventDefault();
        setSearchOpen((prev) => !prev);
      }
    }
    document.addEventListener("keydown", handleKeyDown);
    return () => document.removeEventListener("keydown", handleKeyDown);
  }, []);

  const closeSearch = useCallback(() => setSearchOpen(false), []);

  return (
    <header className="sticky top-0 z-50 h-16 border-b bg-background">
      <Suspense>
        <Opening />
      </Suspense>
      <div className="mx-auto flex h-full max-w-[84rem] items-center justify-between gap-2 px-4 md:px-8 lg:gap-4">
        <Link
          href="/"
          className="whitespace-nowrap font-display text-[1.6rem] font-extrabold leading-none text-primary lg:text-[1.75rem]"
        >
          Lyon Night Guide
        </Link>

        <nav className="hidden h-full md:flex">
          {NAV.map(({ href, key }) => (
            <Link
              key={href}
              href={href}
              aria-current={pathname === href ? "page" : undefined}
              className={`flex items-center whitespace-nowrap border-b-4 px-1 pt-1 font-semibold lg:px-2 xl:px-3.5 ${
                pathname === href ? "border-primary text-primary" : "border-transparent hover:border-border"
              }`}
            >
              {t(key)}
            </Link>
          ))}
        </nav>

        <div className="flex items-center">
          <button
            type="button"
            onClick={openAssistant}
            onPointerEnter={preload}
            onFocus={preload}
            className="mr-1 hidden h-10 items-center gap-2 rounded-full bg-primary px-3 lg:mr-2 lg:px-4 font-semibold text-primary-foreground md:flex"
          >
            <MessageCircleQuestion className="hidden size-[1.1rem] lg:block" aria-hidden="true" />
            {t("chat")}
          </button>
          <HeaderButton onClick={openAssistant} onPointerEnter={preload} onFocus={preload} aria-label={t("chat")} className="md:hidden">
            <MessageCircleQuestion className="size-5" />
          </HeaderButton>
          <HeaderButton onClick={() => setSearchOpen(true)} aria-label={tCommon("search_placeholder")}>
            <Search className="size-5" />
          </HeaderButton>
          {/* On a phone it is at the foot of the page. */}
          <ThemeToggle className="hidden sm:grid" />
          <LanguageSwitcher />
        </div>
      </div>
      <SearchOverlay open={searchOpen} onClose={closeSearch} />
    </header>
  );
}
