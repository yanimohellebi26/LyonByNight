"use client";

import { Heart } from "lucide-react";
import { useTranslations } from "next-intl";
import { useFavorites } from "@/hooks/useFavorites";

interface FavoriteButtonProps {
  readonly lieuId: string;
  readonly className?: string;
}

export function FavoriteButton({ lieuId, className = "min-h-9" }: FavoriteButtonProps) {
  const t = useTranslations("lieu");
  const { isFavorite, toggleFavorite, isHydrated } = useFavorites();
  const favorited = isHydrated && isFavorite(lieuId);

  return (
    <button
      type="button"
      onClick={() => toggleFavorite(lieuId)}
      aria-pressed={favorited}
      className={`flex items-center gap-2 hover:underline ${className}`}
    >
      <Heart className={`size-4 ${favorited ? "fill-signal text-signal" : ""}`} aria-hidden="true" />
      {t("favorite")}
    </button>
  );
}
