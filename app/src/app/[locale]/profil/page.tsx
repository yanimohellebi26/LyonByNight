"use client";

import { useEffect, useMemo, useState } from "react";
import { useTranslations, useLocale } from "next-intl";
import { useRouter } from "next/navigation";
import { PlaceRow } from "@/components/guide/PlaceRow";
import { StreetPlan } from "@/components/map/StreetPlan";
import { useAuth } from "@/components/auth/AuthProvider";
import { isDemoUser } from "@/lib/demo-user";
import { useFavorites } from "@/hooks/useFavorites";
import { createClient } from "@/lib/supabase/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Link } from "@/i18n/navigation";
import { useGuidePoints } from "@/hooks/useGuidePoints";
import type { LieuListe } from "@/types/guide";

export default function ProfilPage() {
  const t = useTranslations("auth");
  const locale = useLocale();
  const router = useRouter();
  const { user, loading: authLoading } = useAuth();
  const visitor = isDemoUser(user);
  const tVisitor = useTranslations("visitor");
  const { favoriteIds, isHydrated, toggleFavorite } = useFavorites();

  const [displayName, setDisplayName] = useState("");
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(false);
  const [eventCount, setEventCount] = useState(0);
  const [groupCount, setGroupCount] = useState(0);
  const [lieux, setLieux] = useState<readonly LieuListe[] | null>(null);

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
      .select("display_name")
      .eq("user_id", user.id)
      .maybeSingle()
      .then(({ data }) => {
        if (data) setDisplayName(data.display_name);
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

  // The whole guide as quiet dots, behind the favourites.
  const { points } = useGuidePoints("univers=sortir");
  const wanted = favoriteIds.slice(0, 100).join(",");
  useEffect(() => {
    if (!wanted) return;
    const controller = new AbortController();
    fetch(`/api/guide?limit=100&tri=nom&ids=${encodeURIComponent(wanted)}`, { signal: controller.signal })
      .then((r) => r.json())
      .then((json) => setLieux(json.success ? json.data : []))
      .catch(() => {}); // Offline: the list stays empty, the rest of the page works.
    return () => controller.abort();
  }, [wanted]);

  const favorites = useMemo(() => (lieux ?? []).filter((l) => favoriteIds.includes(l.id)), [lieux, favoriteIds]);
  const [activeId, setActiveId] = useState<string | null>(null);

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
    <div className="pb-24">
      <header className="night lg:grid lg:grid-cols-[minmax(0,1fr)_minmax(24rem,46vw)]">
        <div className="self-end px-4 py-8 md:px-8 md:py-10 lg:pl-[max(2rem,calc((100vw-84rem)/2+2rem))]">
          <h1 className="text-6xl md:text-8xl">{t("profile")}</h1>
          <p className="mt-3 text-lg">
            {user.email}
            {memberSince && <>, {t("member_since", { date: memberSince })}</>}
          </p>
        </div>
        <StreetPlan
          venues={favorites}
          others={points}
          activeId={activeId}
          onActive={setActiveId}
          label={t("favorites_plan", { count: favorites.length })}
          className="h-72 w-full md:h-96 lg:h-[27rem]"
        />
      </header>

      <div className="mx-auto max-w-[84rem] px-4 pt-10 md:px-8">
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
            {isHydrated && (favoriteIds.length === 0 || (lieux !== null && favorites.length === 0)) ? (
              <p className="border-t-2 border-primary py-4">{t("no_favorites")}</p>
            ) : (
              <ul className="border-t-2 border-primary">
                {favorites.map((lieu) => (
                  <PlaceRow key={lieu.id} lieu={lieu} onToggleFavorite={toggleFavorite} isFavorite />
                ))}
              </ul>
            )}
          </section>
        </div>
      </div>
    </div>
  );
}
