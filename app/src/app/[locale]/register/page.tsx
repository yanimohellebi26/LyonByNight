"use client";

import { useState } from "react";
import { useTranslations } from "next-intl";
import { useRouter } from "next/navigation";
import { Link } from "@/i18n/navigation";
import { createClient } from "@/lib/supabase/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";

export default function RegisterPage() {
  const t = useTranslations("auth");
  const router = useRouter();

  const [displayName, setDisplayName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [confirmEmail, setConfirmEmail] = useState(false);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setLoading(true);

    const supabase = createClient();
    const { data, error: authError } = await supabase.auth.signUp({
      email,
      password,
      options: {
        data: { display_name: displayName },
        emailRedirectTo: `${window.location.origin}/auth/callback`,
      },
    });

    if (authError) {
      setError(authError.message.includes("already registered") ? t("email_taken") : t("register_error"));
      setLoading(false);
      return;
    }

    // If email confirmation is required, user won't have a session yet
    if (data.user && !data.session) {
      setConfirmEmail(true);
      setLoading(false);
      return;
    }

    // If auto-confirmed (e.g. confirm email disabled in Supabase), redirect
    router.push("/");
    router.refresh();
  }

  if (confirmEmail) {
    return (
      <div className="space-y-6">
        <div className="flex h-16 w-16 items-center justify-center rounded-full bg-secondary">
          <svg className="h-8 w-8 text-primary" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
            <path
              strokeLinecap="round"
              strokeLinejoin="round"
              d="M3 8l7.89 5.26a2 2 0 002.22 0L21 8M5 19h14a2 2 0 002-2V7a2 2 0 00-2-2H5a2 2 0 00-2 2v10a2 2 0 002 2z"
            />
          </svg>
        </div>
        <h1 className="text-5xl md:text-6xl">{t("check_email_title")}</h1>
        <p className="text-muted-foreground">{t("check_email_description", { email })}</p>
        <Link href="/login" className="inline-block text-sm font-medium text-primary hover:underline">
          {t("back_to_login")}
        </Link>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-5xl md:text-6xl">{t("register_title")}</h1>
        <p className="mt-2 text-muted-foreground">{t("register_subtitle")}</p>
      </div>

      <form onSubmit={handleSubmit} className="space-y-4">
        <div className="space-y-2">
          <label htmlFor="displayName" className="font-semibold">
            {t("display_name")}
          </label>
          <Input
            id="displayName"
            type="text"
            value={displayName}
            onChange={(e) => setDisplayName(e.target.value)}
            placeholder={t("display_name_placeholder")}
            required
            autoComplete="name"
            minLength={2}
            maxLength={50}
          />
        </div>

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
            autoComplete="new-password"
            minLength={6}
          />
          <p className="text-sm text-muted-foreground">{t("password_hint")}</p>
        </div>

        {error && (
          <p role="alert" className="text-destructive">
            {error}
          </p>
        )}

        <Button type="submit" className="w-full" size="lg" disabled={loading}>
          {loading ? t("loading") : t("register_button")}
        </Button>
      </form>

      <p className="text-muted-foreground">
        {t("has_account")}{" "}
        <Link
          href="/login"
          className="font-semibold text-primary underline decoration-signal decoration-[3px] underline-offset-4 hover:decoration-primary"
        >
          {t("login_link")}
        </Link>
      </p>
    </div>
  );
}
