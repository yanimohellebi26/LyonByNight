"use client";

import { useTranslations } from "next-intl";
import { Link } from "@/i18n/navigation";
import { MiniMap, hasStreetMap } from "@/components/map/MiniMap";

interface LieuMapSectionProps {
  readonly lat: number;
  readonly lng: number;
  readonly name: string;
  readonly slug: string;
  readonly adresse: string;
  readonly googleMaps?: string | null;
}

export function LieuMapSection({ lat, lng, name, slug, adresse, googleMaps }: LieuMapSectionProps) {
  const t = useTranslations("lieu");
  const tTransport = useTranslations("transport");
  const place = encodeURIComponent(name);

  const links = [
    [t("directions"), `https://www.google.com/maps/dir/?api=1&destination=${encodeURIComponent(adresse)}`],
    ...(googleMaps ? [["Google Maps", googleMaps]] : []),
    [tTransport("tcl"), `https://www.tcl.fr/itineraires?destination=${encodeURIComponent(adresse + ", Lyon")}`],
    [
      "Uber",
      `https://m.uber.com/ul/?action=setPickup&pickup=my_location&dropoff[latitude]=${lat}&dropoff[longitude]=${lng}&dropoff[nickname]=${place}`,
    ],
    ["Bolt", `https://bolt.eu/en/ride/?destination_lat=${lat}&destination_lng=${lng}&destination_name=${place}`],
  ];

  return (
    <section className="mb-14">
      <h2 className="mb-4 text-4xl">{t("location")}</h2>
      <div className={hasStreetMap ? "grid gap-x-12 gap-y-4 lg:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]" : ""}>
        {hasStreetMap && <MiniMap lat={lat} lng={lng} className="h-72 w-full" />}
        <div>
          <p className="mb-2 text-lg font-semibold">{adresse}</p>
          <ul className={hasStreetMap ? "border-t" : "border-t sm:grid sm:grid-cols-2 sm:gap-x-12 lg:grid-cols-3"}>
            <li className="border-b">
              <Link href={`/carte?lieu=${slug}`} className="flex min-h-11 items-center hover:underline">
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
