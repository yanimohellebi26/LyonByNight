import { hasLink } from "./texte";

/**
 * The few sites a group needs in a message: a map, the transport, music, a
 * shared pot. Exact names, never "anything ending in": and no page of theirs
 * that sends the visitor on to an address of someone's choice.
 */
const SITES: Readonly<Record<string, RegExp>> = {
  "maps.app.goo.gl": /^\/[\w-]+$/,
  "google.com": /^\/maps(?:\/|$)/,
  "google.fr": /^\/maps(?:\/|$)/,
  "maps.google.com": /^\/(?:maps(?:\/|$))?$/,
  "maps.apple.com": /^\//,
  "maps.apple": /^\/p\//,
  "openstreetmap.org": /^\//,
  "citymapper.com": /^\//,
  "tcl.fr": /^\//,
  "open.spotify.com": /^\//,
  "deezer.com": /^\//,
  "link.deezer.com": /^\/s\//,
  "music.apple.com": /^\//,
  "youtube.com": /^\/(?:watch|playlist|shorts\/[\w-]+)$/,
  "music.youtube.com": /^\/(?:watch|playlist)$/,
  "youtu.be": /^\/[\w-]+$/,
  "soundcloud.com": /^\//,
  "tricount.com": /^\//,
  "leetchi.com": /^\//,
  "lyon-inky.vercel.app": /^\//,
};
/** Enough for a place and a playlist, not for a wall of links. */
const MAX = 3;

const ADDRESS = /https:\/\/[^\s<>"“”«»]+/giu;
/** The full stop or the bracket after an address belongs to the sentence. */
const TAIL = /[.,;:!?)\]}'’…]+$/u;

export interface Morceau {
  readonly texte: string;
  /** Set for an address of one of the sites above, in the form the browser reads */
  readonly href?: string;
  readonly site?: string;
}

function allowed(address: string): { href: string; site: string } | null {
  let url: URL;
  try {
    url = new URL(address);
  } catch {
    return null;
  }
  const site = url.hostname.replace(/^(?:www|m)\./, "");
  const path = Object.hasOwn(SITES, site) ? SITES[site] : null;
  if (url.protocol !== "https:" || url.username || url.password || url.port || !path?.test(url.pathname)) return null;
  return { href: url.href, site };
}

/** The text cut into sentences and addresses, for the page to show. What is not allowed stays plain text. */
export function morceaux(text: string): Morceau[] {
  const parts: Morceau[] = [];
  let end = 0;
  const push = (texte: string) => texte && parts.push({ texte });
  for (const { 0: raw, index } of text.matchAll(ADDRESS)) {
    const address = raw.replace(TAIL, "");
    const link = allowed(address);
    if (!link) continue;
    push(text.slice(end, index));
    parts.push({ texte: address, ...link });
    end = index + address.length;
  }
  push(text.slice(end));
  return parts;
}

/** Whether a message holds an address that does not pass, or too many that do. */
export function hasRefusedLink(text: string): boolean {
  const parts = morceaux(text);
  return parts.filter((p) => p.href).length > MAX || parts.some((p) => !p.href && hasLink(p.texte));
}

/** The address bar of Google Maps gives 300 characters where a third is enough: what follows the place is dropped. */
export const shortenMaps = (text: string): string =>
  text.replace(/(https:\/\/(?:www\.)?google\.(?:com|fr)\/maps\/place\/[^\s/]+(?:\/@[\d.,\-a-z]+)?)\/data=\S*/giu, "$1");
