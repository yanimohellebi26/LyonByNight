import { morceaux } from "@/lib/sorties/liens";

/** Long addresses are cut after the site's name, which always shows. */
const SHOWN = 44;

/** A message or a note, with the addresses of the few allowed sites as links. */
export function FreeText({ children }: { readonly children: string }) {
  return morceaux(children).map(({ texte, href, site }, i) => {
    if (!href || !site) return texte;
    // As the browser writes it: decoded, an address can hide characters that turn the line around.
    const { pathname, search } = new URL(href);
    const label = site + (pathname === "/" ? "" : pathname + search);
    return (
      <a key={i} href={href} title={href} target="_blank" rel="noopener noreferrer nofollow ugc" className="underline underline-offset-4">
        {label.length > SHOWN ? `${label.slice(0, SHOWN - 1)}…` : label}
      </a>
    );
  });
}
