"use client";

import { useTranslations } from "next-intl";
import { Link } from "@/i18n/navigation";
import type { Lieu } from "@/types/guide";
import { MiniMap, hasStreetMap } from "@/components/map/MiniMap";

interface LieuMapSectionProps {
  readonly lieu: Pick<Lieu, "nom" | "slug" | "univers" | "coordonnees">;
  /** Street and city, when they are known */
  readonly place: string;
  readonly directions: string;
}

export function LieuMapSection({ lieu, place, directions }: LieuMapSectionProps) {
  const t = useTranslations("lieu");
  const tTransport = useTranslations("transport");
  const { lat, lng } = lieu.coordonnees;
  const name = encodeURIComponent(lieu.nom);

  const links = [
    [t("directions"), directions],
    [tTransport("tcl"), `https://www.tcl.fr/itineraires?destination=${encodeURIComponent(place || `${lat},${lng}`)}`],
    [
      "Uber",
      `https://m.uber.com/ul/?action=setPickup&pickup=my_location&dropoff[latitude]=${lat}&dropoff[longitude]=${lng}&dropoff[nickname]=${name}`,
    ],
    ["Bolt", `https://bolt.eu/en/ride/?destination_lat=${lat}&destination_lng=${lng}&destination_name=${name}`],
  ];

  return (
    <section className="mb-14">
      <h2 className="mb-4 text-4xl">{t("location")}</h2>
      <div className={hasStreetMap ? "grid gap-x-12 gap-y-4 lg:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]" : ""}>
        {hasStreetMap && <MiniMap lat={lat} lng={lng} univers={lieu.univers} className="h-72 w-full" />}
        <div>
          {place && <p className="mb-2 text-lg font-semibold">{place}</p>}
          <ul className={hasStreetMap ? "border-t" : "border-t sm:grid sm:grid-cols-2 sm:gap-x-12 lg:grid-cols-3"}>
            <li className="border-b">
              <Link href={`/carte?lieu=${lieu.slug}`} className="flex min-h-11 items-center hover:underline">
                {t("see_on_map")}
              </Link>
            </li>
            {links.map(([label, href]) => (
              <li key={label} className="border-b">
                <a
                  href={href}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="flex min-h-11 items-center hover:underline"
                >
                  {label}
                </a>
              </li>
            ))}
          </ul>
        </div>
      </div>
    </section>
  );
}
