"use client";

import { useTranslations } from "next-intl";
import { Plus } from "lucide-react";
import { useAuth } from "@/components/auth/AuthProvider";
import { Link } from "@/i18n/navigation";

/** For people with an account: an event of their own, kept in the database. */
export function CreateEventLink() {
  const t = useTranslations("create_event");
  const { user } = useAuth();
  if (!user) return null;
  return (
    <Link href="/evenements/creer" className="inline-flex min-h-11 items-center gap-2 rounded-sm bg-primary px-4 font-semibold text-primary-foreground">
      <Plus className="size-4" aria-hidden="true" />
      {t("cta")}
    </Link>
  );
}
