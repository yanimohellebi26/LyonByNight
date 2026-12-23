"use client";

import { useState, useEffect } from "react";
import { useTranslations, useLocale } from "next-intl";
import { useRouter } from "next/navigation";
import { LieuRow } from "@/components/cards/LieuRow";
import { useAuth } from "@/components/auth/AuthProvider";
import { isDemoUser } from "@/lib/demo-user";
import { useFavorites } from "@/hooks/useFavorites";
import { createClient } from "@/lib/supabase/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Link } from "@/i18n/navigation";
import { translateLieu } from "@/lib/utils/translations";
import type { Lieu } from "@/types";

interface Profile {
  display_name: string;
  avatar_url: string | null;
}

export default function ProfilPage() {
  const t = useTranslations("auth");
  const locale = useLocale();
  const router = useRouter();
  const { user, loading: authLoading } = useAuth();
  const visitor = isDemoUser(user);
  const tVisitor = useTranslations("visitor");
  const { favoriteIds, isHydrated, toggleFavorite } = useFavorites();

  const [profile, setProfile] = useState<Profile | null>(null);
  const [displayName, setDisplayName] = useState("");
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(false);
  const [eventCount, setEventCount] = useState(0);
  const [groupCount, setGroupCount] = useState(0);
  const [favoriteLieux, setFavoriteLieux] = useState<Lieu[]>([]);

  useEffect(() => {
    if (!authLoading && !user) {
      router.push("/login?redirect=/profil");
    }
  }, [authLoading, user, router]);

  useEffect(() => {
    if (!user) return;

    const supabase = createClient();
    supabase
      .from("profiles")
      .select("display_name, avatar_url")
      .eq("user_id", user.id)
      .maybeSingle()
      .then(({ data }) => {
        if (data) {
          setProfile(data);
          setDisplayName(data.display_name);
        }
      });

    supabase
      .from("user_events")
      .select("id", { count: "exact", head: true })
      .eq("user_id", user.id)
      .then(({ count }) => setEventCount(count ?? 0));

    supabase
      .from("group_members")
      .select("id", { count: "exact", head: true })
      .eq("user_id", user.id)
      .then(({ count }) => setGroupCount(count ?? 0));
  }, [user]);

  // Fetch favorite venues
  useEffect(() => {
    if (!isHydrated || favoriteIds.length === 0) {
      setFavoriteLieux([]);
      return;
    }

    async function fetchFavorites() {
      try {
        const res = await fetch("/api/lieux?limit=1000");
        const json = await res.json();
        if (json.success) {
          const matched = (json.data as Lieu[]).filter((l) => favoriteIds.includes(l.id));
          setFavoriteLieux(matched.map((l) => translateLieu(l, locale)));
        }
      } catch {
        /* ignore */
      }
    }

    void fetchFavorites();
  }, [isHydrated, favoriteIds, locale]);

  async function handleSave(e: React.FormEvent) {
    e.preventDefault();
    if (!user || visitor) return;

    setSaving(true);
    setSaved(false);

    const supabase = createClient();
    const { error } = await supabase
      .from("profiles")
      .update({ display_name: displayName, updated_at: new Date().toISOString() })
      .eq("user_id", user.id);

    setSaving(false);
    if (!error) {
      setSaved(true);
      setTimeout(() => setSaved(false), 2000);
    }
  }

  const memberSince = user?.created_at
    ? new Date(user.created_at).toLocaleDateString(locale === "en" ? "en-GB" : "fr-FR", {
        month: "long",
        year: "numeric",
      })
    : "";

  if (authLoading || !user) {
    return (
      <div className="flex min-h-[60vh] items-center justify-center">
        <p className="text-muted-foreground">{t("loading")}</p>
      </div>
    );
  }

  const activity = [
    { href: "/explorer", label: t("stats_favorites"), count: isHydrated ? favoriteIds.length : null },
    { href: "/evenements", label: t("my_events"), count: eventCount },
    { href: "/groupes", label: t("my_groups"), count: groupCount },
  ] as const;

  return (
    <div className="mx-auto max-w-[84rem] px-4 pb-24 pt-8 md:px-8 md:pt-10">
      <h1 className="text-5xl md:text-6xl">{t("profile")}</h1>
      <p className="mb-8 mt-2 text-muted-foreground">
        {user.email}
        {memberSince && <>, {t("member_since", { date: memberSince })}</>}
      </p>

      <div className="grid gap-x-12 gap-y-12 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.5fr)]">
        <div>
          <form onSubmit={handleSave}>
            <label htmlFor="displayName" className="mb-2 block font-semibold">
              {t("display_name")}
            </label>
            <div className="flex gap-2">
              <Input
                id="displayName"
                value={displayName}
                onChange={(e) => setDisplayName(e.target.value)}
                minLength={2}
                maxLength={50}
                required
                readOnly={visitor}
              />
              <Button type="submit" disabled={saving || visitor}>
                {saving ? t("loading") : t("save")}
              </Button>
            </div>
            <p role="status" className="mt-2 text-[0.95rem] text-muted-foreground">
              {visitor ? tVisitor("profile_read_only") : saved && t("saved")}
            </p>
          </form>

          <h2 className="mb-3 mt-8 text-3xl">{t("my_activity")}</h2>
          <ul className="border-t-2 border-primary">
            {activity.map(({ href, label, count }) => (
              <li key={href} className="border-b">
                <Link href={href} className="flex min-h-12 items-center justify-between hover:bg-secondary">
                  <span>{label}</span>
                  <span className="text-xl font-bold tabular-nums">{count}</span>
                </Link>
              </li>
            ))}
          </ul>
        </div>

        <section>
          <h2 className="mb-3 text-3xl">{t("favorite_venues")}</h2>
          {isHydrated && favoriteLieux.length === 0 ? (
            <p className="border-t-2 border-primary py-4">{t("no_favorites")}</p>
          ) : (
            <ul className="border-t-2 border-primary">
              {favoriteLieux.map((lieu) => (
                <LieuRow key={lieu.id} lieu={lieu} onToggleFavorite={toggleFavorite} isFavorite />
              ))}
            </ul>
          )}
        </section>
      </div>
    </div>
  );
}
