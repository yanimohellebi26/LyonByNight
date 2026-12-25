import type { Lieu, Source } from "@/types/guide";

type Links = {
  readonly site_web?: string | null;
  readonly sources: readonly Source[];
  readonly guides?: readonly Source[];
  readonly visite?: { readonly sources: readonly string[] | null } | null;
};
type Watched = Links & {
  /** Written by the collector when the link no longer leads to the place (scripts/lieux/liens.ts) */
  readonly site_masque?: string;
  readonly horaires_a_verifier?: boolean;
  readonly horaires_site?: Lieu["horaires_site"];
};

const host = (url: string): string => {
  try {
    return new URL(url).hostname.replace(/^www\./, "").toLowerCase();
  } catch {
    return "";
  }
};

/** A record as the site may show it: no link to a domain that was sold or lost, wherever the record names it. */
export function visible<T extends Watched>(raw: T): T {
  const flagged = raw.horaires_a_verifier || raw.horaires_site !== undefined;
  const checked = flagged ? { ...raw, horaires_a_verifier: true } : raw;
  if (!raw.site_masque || !raw.site_web) return checked;
  const lost = host(raw.site_web);
  const kept = (list: readonly Source[]) => list.filter((s) => host(s.url) !== lost);
  const { visite } = raw;
  return {
    ...checked,
    site_web: null,
    sources: kept(raw.sources),
    ...(raw.guides && { guides: kept(raw.guides) }),
    ...(visite?.sources && { visite: { ...visite, sources: visite.sources.filter((url) => host(url) !== lost) } }),
  };
}
