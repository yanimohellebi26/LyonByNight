import type { Metadata } from "next";

/** The one address of a page, whatever filters follow it. The other language is in the headers and in the sitemap. */
export const canonical = (locale: string, path: string): Pick<Metadata, "alternates"> => ({
  alternates: { canonical: `/${locale}${path}` },
});
