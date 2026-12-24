import Image from "next/image";
import { useLocale } from "next-intl";
import type { PlacePhoto } from "@/types/guide";

interface PhotoBandProps {
  readonly photo: PlacePhoto;
  readonly children: React.ReactNode;
}

/** The top of a page: a photograph of Lyon, darkened where the words are. */
export function PhotoBand({ photo, children }: PhotoBandProps) {
  const lang = useLocale() === "en" ? "en" : "fr";
  return (
    <header className="night relative isolate overflow-hidden">
      <Image src={photo.fichier} alt={photo.alt[lang]} fill priority sizes="100vw" className="-z-20 object-cover" />
      <div className="absolute inset-0 -z-10 bg-gradient-to-r from-black/85 via-black/60 to-black/25 max-md:from-black/75 max-md:to-black/50" />
      <div className="mx-auto max-w-[84rem] px-4 pb-7 pt-10 md:px-8 md:pb-9 md:pt-16">{children}</div>
    </header>
  );
}
