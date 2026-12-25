import localFont from "next/font/local";

/*
 * Sofia Sans (OFL) ships with the site: the build does not depend on Google Fonts. The latin files are
 * asked for with the page, and until they come the text stands in Arial drawn to their proportions:
 * no line changes height. The other latin letters are only loaded by the pages that have some.
 */
const sans = localFont({
  src: "../../node_modules/@fontsource-variable/sofia-sans/files/sofia-sans-latin-wght-normal.woff2",
  variable: "--font-sofia",
  weight: "1 1000",
  display: "swap",
});
const sansExtended = localFont({
  src: "../../node_modules/@fontsource-variable/sofia-sans/files/sofia-sans-latin-ext-wght-normal.woff2",
  variable: "--font-sofia-ext",
  weight: "1 1000",
  display: "swap",
  preload: false,
  adjustFontFallback: false,
  declarations: [
    {
      prop: "unicode-range",
      value:
        "U+0100-0130, U+0132-0151, U+0154-02BA, U+02BD-02C5, U+02C7-02CC, U+02CE-02D7, U+02DD-02FF, U+1D00-1DBF, U+1E00-1E9F, U+1EF2-1EFF, U+2C60-2C7F, U+A720-A7FF",
    },
  ],
});
const condensed = localFont({
  src: "../../node_modules/@fontsource-variable/sofia-sans-condensed/files/sofia-sans-condensed-latin-wght-normal.woff2",
  variable: "--font-sofia-condensed",
  weight: "1 1000",
  display: "swap",
});
const condensedExtended = localFont({
  src: "../../node_modules/@fontsource-variable/sofia-sans-condensed/files/sofia-sans-condensed-latin-ext-wght-normal.woff2",
  variable: "--font-sofia-condensed-ext",
  weight: "1 1000",
  display: "swap",
  preload: false,
  adjustFontFallback: false,
  declarations: [
    {
      prop: "unicode-range",
      value:
        "U+0100-0130, U+0132-0151, U+0154-02BA, U+02BD-02C5, U+02C7-02CC, U+02CE-02D7, U+02DD-02FF, U+1D00-1DBF, U+1E00-1E9F, U+1EF2-1EFF, U+2C60-2C7F, U+A720-A7FF",
    },
  ],
});

/** To put on <html>: globals.css reads these variables. */
export const FONTS = [sans, sansExtended, condensed, condensedExtended].map((f) => f.variable).join(" ");
