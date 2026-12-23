/** Photographs of the districts, all from Wikimedia Commons, cut to 960 x 640 and
 * printed as a dot screen by scripts/halftone-quartiers.mjs (<id>-jour.webp, <id>-nuit.webp). */
export interface Quartier {
  readonly id: string;
  readonly name: { readonly fr: string; readonly en: string };
  readonly description: { readonly fr: string; readonly en: string };
  readonly arrondissement: string;
  readonly alt: { readonly fr: string; readonly en: string };
  readonly credit: {
    readonly author: string;
    readonly license: string;
    readonly source: string;
  };
}

const commons = (file: string) =>
  `https://commons.wikimedia.org/wiki/File:${encodeURIComponent(file.replaceAll(" ", "_"))}`;

export const QUARTIERS: readonly Quartier[] = [
  {
    id: "vieux-lyon",
    name: { fr: "Vieux Lyon", en: "Vieux Lyon" },
    description: { fr: "Ruelles, pubs et bouchons", en: "Narrow streets, pubs and bouchons" },
    arrondissement: "5e",
    alt: { fr: "Rue pavée du Vieux Lyon", en: "Cobbled street in Vieux Lyon" },
    credit: { author: "Weekend Wayfarers", license: "CC BY 2.0", source: commons("Vieux Lyon (25667252093).jpg") },
  },
  {
    id: "presquile",
    name: { fr: "Presqu'île", en: "Presqu'île" },
    description: { fr: "La rue Mercière et ses terrasses", en: "Rue Mercière and its terraces" },
    arrondissement: "2e",
    alt: { fr: "Terrasses de la rue Mercière le soir", en: "Terraces on Rue Mercière in the evening" },
    credit: { author: "Arnaud 25", license: "CC BY-SA 4.0", source: commons("Rue Mercière (Lyon) 004.jpg") },
  },
  {
    id: "confluence",
    name: { fr: "Confluence", en: "Confluence" },
    description: { fr: "Les quais de la Saône, au sud du 2e", en: "The Saône docks, south of the 2nd" },
    arrondissement: "2e",
    alt: { fr: "Place nautique de la Confluence", en: "The Confluence marina" },
    credit: { author: "Tibidibtibo", license: "CC BY-SA 3.0", source: commons("BassinNautique Confluence Lyon.jpg") },
  },
  {
    id: "guillotiere",
    name: { fr: "Guillotière", en: "Guillotière" },
    description: { fr: "Bars de quartier autour de la place du Pont", en: "Local bars around Place du Pont" },
    arrondissement: "7e",
    alt: { fr: "Place Gabriel-Péri, à la Guillotière", en: "Place Gabriel-Péri in Guillotière" },
    credit: { author: "Chabe01", license: "CC BY-SA 4.0", source: commons("Place Gabriel Péri - Lyon VII (FR69) - 2026-03-07 - 1.jpg") },
  },
  {
    id: "terreaux",
    name: { fr: "Terreaux", en: "Terreaux" },
    description: { fr: "Entre l'hôtel de ville et les Pentes", en: "Between the city hall and the Pentes" },
    arrondissement: "1er",
    alt: { fr: "Place des Terreaux de nuit", en: "Place des Terreaux at night" },
    credit: { author: "Gonedelyon", license: "CC BY-SA 3.0", source: commons("La Place des Terreaux de nuit.JPG") },
  },
  {
    id: "part-dieu",
    name: { fr: "Part-Dieu", en: "Part-Dieu" },
    description: { fr: "Les tours, la gare et les bars d'hôtel", en: "The towers, the station and hotel bars" },
    arrondissement: "3e",
    alt: { fr: "Tours de la Part-Dieu vues de Fourvière", en: "Part-Dieu towers seen from Fourvière" },
    credit: { author: "Aldg692VX", license: "CC BY-SA 4.0", source: commons("Lyon-part-dieu-2023.jpg") },
  },
];
