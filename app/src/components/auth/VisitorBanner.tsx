"use client";

import { useTranslations } from "next-intl";
import { Eye } from "lucide-react";
import { useRouter } from "@/i18n/navigation";
import { useAuth } from "@/components/auth/AuthProvider";
import { isDemoUser } from "@/lib/demo-user";

/** Shown under the header while the read-only demo account is open. */
export function VisitorBanner() {
  const t = useTranslations("visitor");
  const { user, signOut } = useAuth();
  const router = useRouter();

  if (!isDemoUser(user)) {
    return null;
  }

  const leave = async (to: "/register" | "/") => {
    await signOut();
    router.push(to);
    router.refresh();
  };

  return (
    <div
      role="status"
      className="flex flex-wrap items-center justify-center gap-x-4 gap-y-1 border-b bg-secondary px-4 py-2"
    >
      <span className="flex items-center gap-2">
        <Eye className="h-4 w-4 shrink-0 text-primary" aria-hidden="true" />
        {t("banner")}
      </span>
      <span className="flex items-center gap-3">
        <button type="button" onClick={() => leave("/register")} className="min-h-8 font-semibold underline underline-offset-4">
          {t("create_account")}
        </button>
        <button type="button" onClick={() => leave("/")} className="min-h-8 underline underline-offset-4">
          {t("leave")}
        </button>
      </span>
    </div>
  );
}
