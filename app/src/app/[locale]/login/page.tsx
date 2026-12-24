"use client";

import { useState } from "react";
import { useLocale, useTranslations } from "next-intl";
import { useRouter, useSearchParams } from "next/navigation";
import { Link } from "@/i18n/navigation";
import { createClient } from "@/lib/supabase/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";

export default function LoginPage() {
  const t = useTranslations("auth");
  const tVisitor = useTranslations("visitor");
  const locale = useLocale();
  const router = useRouter();
  const searchParams = useSearchParams();
  const redirectTo = searchParams.get("redirect") || "/";

  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(
    searchParams.get("error") === "auth_callback_failed"
      ? t("callback_error")
      : searchParams.get("error") === "visitor"
        ? tVisitor("unavailable")
        : null
  );
  const [loading, setLoading] = useState(false);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setLoading(true);

    const supabase = createClient();
    const { error: authError } = await supabase.auth.signInWithPassword({
      email,
      password,
    });

    if (authError) {
      const msg = authError.message.toLowerCase();
      if (msg.includes("email not confirmed")) {
        setError(t("email_not_confirmed"));
      } else {
        setError(t("invalid_credentials"));
      }
      setLoading(false);
      return;
    }

    router.push(redirectTo);
    router.refresh();
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-5xl md:text-6xl">{t("login_title")}</h1>
        <p className="mt-2 text-muted-foreground">{t("login_subtitle")}</p>
      </div>

      <form onSubmit={handleSubmit} className="space-y-4">
        <div className="space-y-2">
          <label htmlFor="email" className="font-semibold">
            {t("email")}
          </label>
          <Input
            id="email"
            type="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            placeholder={t("email_placeholder")}
            required
            autoComplete="email"
          />
        </div>

        <div className="space-y-2">
          <label htmlFor="password" className="font-semibold">
            {t("password")}
          </label>
          <Input
            id="password"
            type="password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            placeholder={t("password_placeholder")}
            required
            autoComplete="current-password"
            minLength={6}
          />
        </div>

        {error && (
          <p role="alert" className="text-destructive">
            {error}
          </p>
        )}

        <Button type="submit" className="w-full" size="lg" disabled={loading}>
          {loading ? t("loading") : t("login_button")}
        </Button>
      </form>

      <div className="space-y-2">
        {/* A plain link: /auth/visiteur is a route handler that sets the session cookies */}
        <a
          href={`/auth/visiteur?locale=${locale}`}
          className="flex h-12 w-full items-center justify-center rounded-sm border border-input font-semibold hover:bg-secondary"
        >
          {tVisitor("button")}
        </a>
        <p className="text-muted-foreground">{tVisitor("button_hint")}</p>
      </div>

      <p className="text-muted-foreground">
        {t("no_account")}{" "}
        <Link
          href="/register"
          className="font-semibold text-primary underline decoration-signal decoration-[3px] underline-offset-4 hover:decoration-primary"
        >
          {t("register_link")}
        </Link>
      </p>
    </div>
  );
}
