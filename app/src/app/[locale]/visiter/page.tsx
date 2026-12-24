import type { Metadata } from "next";
import { getLocale, getTranslations } from "next-intl/server";
import { TripPlanner } from "@/components/visite/TripPlanner";
import { Practical } from "@/components/visite/Practical";
import { decodeTrip } from "@/lib/visite/address";
import { generateTrip } from "@/lib/visite/generate";
import { loadHighlights, loadPlaces } from "@/lib/visite/load";
import { PRESETS } from "@/lib/visite/presets";
import type { PresetTrip } from "@/components/visite/PresetList";
import "./visiter.css";

interface VisitPageProps {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("visiter");
  return { title: `${t("title")} | Lyon Night Guide`, description: t("meta_description") };
}

/** The presets only change with the guide's data. */
const presetTrips = new Map<string, readonly PresetTrip[]>();

const lyonToday = () => new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/Paris" }).format(new Date());

export default async function VisitPage({ searchParams }: VisitPageProps) {
  const locale = await getLocale();
  const places = loadPlaces(locale);
  const params = new URLSearchParams(
    Object.entries(await searchParams).flatMap(([k, v]) => (typeof v === "string" ? [[k, v]] : []))
  );
  const { choices, days, removed, missing } = decodeTrip(params, places);

  let presets = presetTrips.get(locale);
  if (!presets) {
    presets = PRESETS.map((p) => ({ id: p.id, choices: p.choices, days: generateTrip(places, p.choices) }));
    presetTrips.set(locale, presets);
  }

  return (
    <TripPlanner
      places={places}
      initial={{ choices, days: days ?? generateTrip(places, choices, { locked: [], removed }), removed }}
      missing={missing}
      today={lyonToday()}
      presets={presets}
      highlights={loadHighlights()}
    >
      <Practical />
    </TripPlanner>
  );
}
