import Image from "next/image";
import { useLocale } from "next-intl";
import type { PlacePhoto, Univers } from "@/types/guide";
import { UNIVERS_ICONS } from "./PlaceSymbol";

interface PlacePictureProps {
  readonly photo?: PlacePhoto | null;
  readonly univers: Univers;
  readonly sizes: string;
  readonly className?: string;
  readonly priority?: boolean;
}

/** The photograph of a place; without one, the colour and drawing of its section, never another place. */
export function PlacePicture({ photo, univers, sizes, className = "", priority }: PlacePictureProps) {
  const lang = useLocale() === "en" ? "en" : "fr";
  const Icon = UNIVERS_ICONS[univers];
  if (!photo) {
    return (
      <span
        aria-hidden="true"
        className={`relative grid place-items-center overflow-hidden ${className}`}
        style={{ background: `color-mix(in oklab, var(--univers-${univers}) 14%, var(--card))` }}
      >
        <Icon className="size-1/3 max-h-20 max-w-20" strokeWidth={1.4} style={{ color: `var(--univers-${univers})` }} />
      </span>
    );
  }
  return (
    <span className={`relative block overflow-hidden bg-secondary ${className}`}>
      <Image
        src={photo.fichier}
        alt={photo.alt[lang]}
        fill
        sizes={sizes}
        priority={priority}
        className="object-cover transition-transform duration-300 group-hover:scale-[1.03] motion-reduce:transition-none"
      />
    </span>
  );
}
