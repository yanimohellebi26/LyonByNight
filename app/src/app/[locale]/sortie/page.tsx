import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { SortieForm } from "@/components/sorties/SortieForm";
import { parisToday } from "@/lib/calendar/paris";
import { ambiance } from "@/lib/data/photos";
import { getLieu } from "@/lib/data/guide";
import { getEventById } from "@/lib/data/events";
import { canonical } from "@/lib/seo";
import { LIMITS } from "@/lib/sorties/types";
import { placeOfEvent, resolveLieu, withHours } from "@/lib/sorties/lieux";

export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }): Promise<Metadata> {
  const { locale } = await params;
  const t = await getTranslations("sortie");
  const [title, description] = [t("meta_title"), t("meta_description")];
  return { title, description, openGraph: { title, description, type: "website", images: ["/partage.jpg"] }, ...canonical(locale, "/sortie") };
}

interface PageProps {
  /**
   * ?evenement=<id> or ?lieu=<id or slug>, from the agenda and the venue pages;
   * ?lieux=<ids or slugs, comma separated> from the favourites and the comparison
   */
  searchParams: Promise<{ evenement?: string | string[]; lieu?: string | string[]; lieux?: string | string[] }>;
}

export default async function SortiePage({ searchParams }: PageProps) {
  const { evenement, lieu, lieux } = await searchParams;
  const event = typeof evenement === "string" ? await getEventById(evenement) : null;
  const place = event ? await placeOfEvent(event) : typeof lieu === "string" ? await resolveLieu({ ref: lieu }) : null;
  const refs = !event && !place && typeof lieux === "string" ? lieux.split(",").filter(Boolean) : [];
  const known = [...new Set(refs.flatMap((ref) => getLieu(ref)?.id ?? []))].slice(0, LIMITS.lieux);
  const several = (await Promise.all(known.map((ref) => resolveLieu({ ref })))).flatMap((l) => (l ? [withHours(l)] : []));
  const first = place ?? several[0] ?? null;

  return (
    <SortieForm
      // A link followed from this very page starts again.
      key={event?.id ?? place?.id ?? (known.join() || "new")}
      today={parisToday()}
      cover={(first && getLieu(first.id)?.photo) || ambiance("sortir", "terreaux")}
      from={{
        event: event && { id: event.id, titre: event.titre, date: event.date, heure_debut: event.heure_debut },
        place: place && withHours(place),
        places: several,
      }}
    />
  );
}
