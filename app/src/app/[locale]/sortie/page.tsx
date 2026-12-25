import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { SortieForm } from "@/components/sorties/SortieForm";
import { parisToday } from "@/lib/calendar/paris";
import { ambiance } from "@/lib/data/photos";
import { getLieu } from "@/lib/data/guide";
import { getEventById } from "@/lib/data/events";
import { placeOfEvent, resolveLieu, withHours } from "@/lib/sorties/lieux";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("sortie");
  const [title, description] = [t("meta_title"), t("meta_description")];
  return { title, description, openGraph: { title, description, type: "website", images: ["/partage.jpg"] } };
}

interface PageProps {
  /** ?evenement=<id> or ?lieu=<id or slug>, from the agenda and the venue pages */
  searchParams: Promise<{ evenement?: string | string[]; lieu?: string | string[] }>;
}

export default async function SortiePage({ searchParams }: PageProps) {
  const { evenement, lieu } = await searchParams;
  const event = typeof evenement === "string" ? await getEventById(evenement) : null;
  const place = event ? await placeOfEvent(event) : typeof lieu === "string" ? await resolveLieu({ ref: lieu }) : null;

  return (
    <SortieForm
      // A link followed from this very page starts again.
      key={event?.id ?? place?.id ?? "new"}
      today={parisToday()}
      cover={(place && getLieu(place.id)?.photo) || ambiance("sortir", "terreaux")}
      from={{
        event: event && { id: event.id, titre: event.titre, date: event.date, heure_debut: event.heure_debut },
        place: place && withHours(place),
      }}
    />
  );
}
