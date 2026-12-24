/** The site's inks for Mapbox's light and dark styles, which are drawn in greys. */
const INKS = {
  light: {
    land: "#F6F7F6",
    park: "#E3E7EC",
    water: "#4A57B4",
    road: "#D3D8EA",
    building: "#E8EBF0",
    text: "#23309E",
    halo: "#F6F7F6",
  },
  dark: {
    land: "#131942",
    park: "#1A2150",
    water: "#5464C8",
    road: "#2C3569",
    building: "#1A2150",
    text: "#D6DCFA",
    halo: "#131942",
  },
} as const;

type Theme = keyof typeof INKS;
type Paint = readonly [property: string, colour: string];

/** Colours to put on a layer of the street map, by its type and its name; none for what is left as it is. */
export function inkFor({ id, type }: { readonly id: string; readonly type: string }, theme: Theme): readonly Paint[] {
  const ink = INKS[theme];
  switch (type) {
    case "background":
      return [["background-color", ink.land]];
    case "fill":
      if (/shadow/.test(id)) return [];
      if (/water/.test(id)) return [["fill-color", ink.water]];
      if (/building/.test(id)) return [["fill-color", ink.building]];
      if (/land|park/.test(id)) return [["fill-color", ink.park]];
      return [];
    case "line":
      if (/water/.test(id)) return [["line-color", ink.water]];
      if (/road|bridge|tunnel/.test(id)) return [["line-color", ink.road]];
      return [];
    case "symbol":
      return /water/.test(id)
        ? [
            ["text-color", theme === "light" ? "#EDEFEE" : "#0F1330"],
            ["text-halo-color", ink.water],
          ]
        : [
            ["text-color", ink.text],
            ["text-halo-color", ink.halo],
          ];
    default:
      return [];
  }
}
