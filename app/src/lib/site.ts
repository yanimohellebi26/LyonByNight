/** Address of the site as the visitor sees it, behind Vercel's proxy as on a laptop. */
export function siteOrigin(request: { readonly headers: Headers }): string {
  const host = request.headers.get("x-forwarded-host") ?? request.headers.get("host") ?? "lyon-inky.vercel.app";
  const local = /^(localhost|127\.|\[::1\]|192\.168\.|10\.)/.test(host);
  return `${request.headers.get("x-forwarded-proto")?.split(",")[0] ?? (local ? "http" : "https")}://${host}`;
}
