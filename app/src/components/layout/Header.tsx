"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useTranslations } from "next-intl";
import { LogIn, LogOut, MessageCircleQuestion, Search, User, Users } from "lucide-react";
import { useAuth } from "@/components/auth/AuthProvider";
import { useAssistant } from "@/components/chat/ChatProvider";
import { SearchOverlay } from "@/components/shared/SearchOverlay";
import { Link, usePathname } from "@/i18n/navigation";
import { HeaderButton } from "./HeaderButton";
import { NAV } from "./nav";
import { LanguageSwitcher } from "./LanguageSwitcher";
import { ThemeToggle } from "./ThemeToggle";

const MENU_ITEM = "flex min-h-11 w-full items-center gap-2 px-3 hover:bg-secondary";

export function Header() {
  const t = useTranslations("nav");
  const tAuth = useTranslations("auth");
  const tGroups = useTranslations("groups");
  const tCommon = useTranslations("common");
  const pathname = usePathname();
  const { user, loading, signOut } = useAuth();
  const { open: openAssistant } = useAssistant();
  const [menuOpen, setMenuOpen] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);
  const menuRef = useRef<HTMLDivElement>(null);

  // Close menu on outside click
  useEffect(() => {
    function handleClick(e: MouseEvent) {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) setMenuOpen(false);
    }
    if (menuOpen) document.addEventListener("mousedown", handleClick);
    return () => document.removeEventListener("mousedown", handleClick);
  }, [menuOpen]);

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
  const closeMenu = () => setMenuOpen(false);

  const displayName: string = user?.user_metadata?.display_name || user?.email?.split("@")[0] || "";

  return (
    <header className="sticky top-0 z-50 h-16 border-b bg-background">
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
            className="mr-1 hidden h-10 items-center gap-2 rounded-full bg-primary px-3 lg:mr-2 lg:px-4 font-semibold text-primary-foreground md:flex"
          >
            <MessageCircleQuestion className="hidden size-[1.1rem] lg:block" aria-hidden="true" />
            {t("chat")}
          </button>
          <HeaderButton onClick={openAssistant} aria-label={t("chat")} className="md:hidden">
            <MessageCircleQuestion className="size-5" />
          </HeaderButton>
          <HeaderButton onClick={() => setSearchOpen(true)} aria-label={tCommon("search_placeholder")}>
            <Search className="size-5" />
          </HeaderButton>
          {/* On a phone it is at the foot of the page. */}
          <ThemeToggle className="hidden sm:grid" />
          <LanguageSwitcher />

          {!loading &&
            (user ? (
              <div className="relative" ref={menuRef}>
                <HeaderButton
                  onClick={() => setMenuOpen(!menuOpen)}
                  aria-expanded={menuOpen}
                  aria-label={tAuth("account_menu")}
                >
                  <span className="grid size-7 place-items-center rounded-full bg-primary text-sm font-bold text-primary-foreground">
                    {displayName.charAt(0).toUpperCase()}
                  </span>
                </HeaderButton>

                {menuOpen && (
                  <div className="absolute right-0 mt-2 w-56 rounded-sm border-2 border-primary bg-background">
                    <p className="truncate border-b px-3 py-2 text-muted-foreground">{displayName}</p>
                    <Link href="/profil" className={MENU_ITEM} onClick={closeMenu}>
                      <User className="size-4" aria-hidden="true" />
                      {tAuth("profile")}
                    </Link>
                    <Link href="/groupes" className={MENU_ITEM} onClick={closeMenu}>
                      <Users className="size-4" aria-hidden="true" />
                      {tGroups("title")}
                    </Link>
                    <button
                      type="button"
                      onClick={() => {
                        closeMenu();
                        void signOut();
                      }}
                      className={MENU_ITEM}
                    >
                      <LogOut className="size-4" aria-hidden="true" />
                      {tAuth("logout")}
                    </button>
                  </div>
                )}
              </div>
            ) : (
              <Link
                href="/login"
                aria-label={tAuth("login_button")}
                title={tAuth("login_button")}
                className="grid size-10 shrink-0 place-items-center rounded-sm hover:bg-secondary"
              >
                <LogIn className="size-5" />
              </Link>
            ))}
        </div>
      </div>
      <SearchOverlay open={searchOpen} onClose={closeSearch} />
    </header>
  );
}
