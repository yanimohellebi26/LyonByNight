"use client";

import { useEffect, useState } from "react";
import { useLocale, useTranslations } from "next-intl";
import type { GoogleRating as Rating } from "@/lib/google/rating";

const REVIEWS_POLICY = "https://support.google.com/contributionpolicy/answer/7400114";

/** The rating of Google Maps, asked for when the page is open and kept nowhere. */
export function GoogleRating({ lieuId }: { readonly lieuId: string }) {
  const t = useTranslations("guide");
  const locale = useLocale();
  const [rating, setRating] = useState<Rating | null>(null);

  useEffect(() => {
    const controller = new AbortController();
    fetch(`/api/avis-google?lieu=${encodeURIComponent(lieuId)}`, { signal: controller.signal, cache: "no-store" })
      .then((r) => r.json())
      .then((json) => setRating(json.data ?? null))
      .catch(() => {}); // Optional: the link to Google Maps stays.
    return () => controller.abort();
  }, [lieuId]);

  if (!rating) return null;
  return (
    <div className="mt-4 inline-block border px-4 py-3" data-testid="google-rating">
      <p>
        <a href={rating.url} target="_blank" rel="noopener noreferrer" className="font-semibold hover:underline">
          {t("google_rating", {
            rating: rating.note.toLocaleString(locale, { minimumFractionDigits: 1 }),
            count: rating.avis,
          })}
        </a>
      </p>
      {/* Google asks for this exact name, on one line and never translated. */}
      <p className="whitespace-nowrap text-sm">
        <span translate="no">Google Maps</span>
        {" · "}
        <a href={REVIEWS_POLICY} target="_blank" rel="noopener noreferrer" className="underline underline-offset-2">
          {t("google_policy")}
        </a>
      </p>
    </div>
  );
}
