import type { Metadata } from "next";
import { getLocale, getTranslations } from "next-intl/server";
import { TripPlanner } from "@/components/visite/TripPlanner";
import { Practical } from "@/components/visite/Practical";
import { decodeTrip } from "@/lib/visite/address";
import { generateTrip } from "@/lib/visite/generate";
import { loadCodes, loadHighlights, loadPlaces, withChosen } from "@/lib/visite/load";
import { PRESETS } from "@/lib/visite/presets";
import { readSelection, tripOf } from "@/lib/visite/selection";
import { getLieu } from "@/lib/data/guide";
import { ambiance } from "@/lib/data/photos";
import { canonical } from "@/lib/seo";
import type { PresetTrip } from "@/components/visite/PresetList";
import "./visiter.css";

interface VisitPageProps {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("visiter");
  return {
    title: `${t("title")} | Lyon Night Guide`,
    description: t("meta_description"),
    ...canonical(await getLocale(), "/visiter"),
  };
}

/** The presets only change with the guide's data. */
const presetTrips = new Map<string, readonly PresetTrip[]>();

const lyonToday = () => new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/Paris" }).format(new Date());

export default async function VisitPage({ searchParams }: VisitPageProps) {
  const locale = await getLocale();
  const base = loadPlaces(locale);
  const params = new URLSearchParams(
    Object.entries(await searchParams).flatMap(([k, v]) => (typeof v === "string" ? [[k, v]] : [])),
  );
  const { choices, days, removed, missing } = decodeTrip(params, loadCodes());

  // Places picked on the map, unless the address already holds a trip.
  const slugs = days ? [] : readSelection(params.get("lieux"));
  const picked = [...new Set(slugs.flatMap((slug) => getLieu(slug)?.id ?? []))];
  const places = withChosen(base, days ? days.flat().map((s) => s.id) : picked, locale);
  const initial =
    picked.length > 0
      ? tripOf(places, picked)
      : { choices, days: days ?? generateTrip(places, choices, { locked: [], removed }), removed };

  let presets = presetTrips.get(locale);
  if (!presets) {
    presets = PRESETS.map((p) => ({ id: p.id, choices: p.choices, days: generateTrip(base, p.choices) }));
    presetTrips.set(locale, presets);
  }

  // What this page draws; the planner asks for the other places by itself.
  const drawn = new Set([...initial.days, ...presets.flatMap((p) => p.days)].flat().map((s) => s.id));
  const outings = choices.duration !== "jour";

  return (
    <TripPlanner
      places={places.filter((p) => drawn.has(p.id) || (outings && !p.auto))}
      initial={initial}
      fresh={days === null && slugs.length === 0 && !params.has("d")}
      missing={missing + slugs.length - picked.length}
      today={lyonToday()}
      presets={presets}
      highlights={loadHighlights()}
      cover={ambiance("patrimoine", "vieux-lyon")}
    >
      <Practical />
    </TripPlanner>
  );
}
