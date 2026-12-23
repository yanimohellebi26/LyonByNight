"use client";

import { useTranslations } from "next-intl";
import { CalendarDays, GitCompareArrows, List, Map, MessageCircleQuestion } from "lucide-react";
import { useAssistant } from "@/components/chat/ChatProvider";
import { Link, usePathname } from "@/i18n/navigation";

const ITEM = "flex h-full flex-1 flex-col items-center justify-center gap-1 text-[0.8rem] font-semibold";

export function BottomNav() {
  const t = useTranslations("nav");
  const pathname = usePathname();
  const { open } = useAssistant();

  const item = (href: "/explorer" | "/carte" | "/evenements" | "/comparer", label: string, Icon: typeof Map) => (
    <Link
      href={href}
      aria-current={pathname === href ? "page" : undefined}
      className={`${ITEM} border-t-4 ${pathname === href ? "border-signal" : "border-transparent"}`}
    >
      <Icon className="size-5" aria-hidden="true" />
      {label}
    </Link>
  );

  return (
    <nav className="fixed inset-x-0 bottom-0 z-50 flex h-16 border-t-2 border-primary bg-background md:hidden">
      {item("/explorer", t("explore"), List)}
      {item("/carte", t("map"), Map)}
      <button type="button" onClick={open} className={`${ITEM} border-t-4 border-transparent`}>
        <MessageCircleQuestion className="size-5" aria-hidden="true" />
        {t("chat")}
      </button>
      {item("/evenements", t("agenda"), CalendarDays)}
      {item("/comparer", t("compare"), GitCompareArrows)}
    </nav>
  );
}
