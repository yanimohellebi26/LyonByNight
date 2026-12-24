"use client";

import { useTranslations } from "next-intl";
import { Link, usePathname } from "@/i18n/navigation";
import { NAV } from "./nav";

export function BottomNav() {
  const t = useTranslations("nav");
  const pathname = usePathname();

  return (
    <nav className="fixed inset-x-0 bottom-0 z-50 flex h-16 border-t-2 border-primary bg-background md:hidden">
      {NAV.map(({ href, key, icon: Icon }) => (
        <Link
          key={href}
          href={href}
          aria-current={pathname === href ? "page" : undefined}
          className={`flex h-full flex-1 flex-col items-center justify-center gap-1 border-t-4 text-[0.8rem] font-semibold ${
            pathname === href ? "border-signal" : "border-transparent"
          }`}
        >
          <Icon className="size-5" aria-hidden="true" />
          {t(key)}
        </Link>
      ))}
    </nav>
  );
}
