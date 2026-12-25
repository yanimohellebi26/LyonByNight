import type { Metadata } from "next";
import { getLocale, getTranslations } from "next-intl/server";
import { allCredits } from "@/lib/data/photos";
import { canonical } from "@/lib/seo";

export async function generateMetadata(): Promise<Metadata> {
  const [t, tListing, locale] = await Promise.all([getTranslations("photos"), getTranslations("listing"), getLocale()]);
  return { title: `${t("title")}, Lyon Night Guide`, description: tListing("photos_meta"), ...canonical(locale, "/photos") };
}

export default async function PhotosPage() {
  const t = await getTranslations("photos");
  return (
    <div className="mx-auto max-w-[84rem] px-4 pb-24 pt-10 md:px-8">
      <h1 className="text-5xl md:text-6xl">{t("title")}</h1>
      <p className="mb-8 mt-3 max-w-[60ch] text-lg">{t("intro")}</p>
      <ul className="gap-x-10 border-t md:columns-2">
        {allCredits().map((photo) => (
          <li key={photo.fichier} className="break-inside-avoid border-b py-2.5 text-[0.95rem]">
            <a href={photo.source} target="_blank" rel="noopener noreferrer" className="font-semibold underline">
              {photo.titre}
            </a>
            {", "}
            {photo.auteur}
            {", "}
            {photo.licence_url ? (
              <a href={photo.licence_url} target="_blank" rel="noopener noreferrer" className="underline">
                {photo.licence}
              </a>
            ) : (
              photo.licence
            )}
          </li>
        ))}
      </ul>
    </div>
  );
}
