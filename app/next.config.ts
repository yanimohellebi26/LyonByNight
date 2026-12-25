import type { NextConfig } from "next";
import createNextIntlPlugin from "next-intl/plugin";

const withNextIntl = createNextIntlPlugin({
  requestConfig: "./src/i18n/request.ts",
  // The texts are parsed by the build: the browser does not receive the parser.
  experimental: { messages: { path: "./messages", format: "json", locales: ["fr", "en"], precompile: true } },
});

const nextConfig: NextConfig = {
  // The repository has a second lockfile, for the scripts: the site is this folder only.
  turbopack: { root: __dirname },
  images: {
    // The free plan counts every picture × size × format it resizes, and again when the cache ends:
    // one format, few sizes and a month of cache keep some 250 photos well under its limit.
    formats: ["image/webp"],
    imageSizes: [96, 192, 384],
    deviceSizes: [640, 1080, 1600, 2400],
    minimumCacheTTL: 2678400,
  },
  // The accounts and the groups are gone (December 2026): their addresses may still be in a message or a bookmark.
  async redirects() {
    const moved = { groupes: "/sortie", "evenements/creer": "/sortie", login: "", register: "", profil: "" };
    return [
      ...Object.entries(moved).flatMap(([from, to]) => {
        // Only the groups had pages below them.
        const source = from === "groupes" ? `${from}/:path*` : from;
        return [
          { source: `/:locale(fr|en)/${source}`, destination: `/:locale${to}`, permanent: false },
          { source: `/${source}`, destination: to || "/", permanent: false },
        ];
      }),
      { source: "/auth/:path*", destination: "/", permanent: false },
    ];
  },
  async headers() {
    return [
      {
        source: "/sw.js",
        headers: [
          { key: "Cache-Control", value: "public, max-age=0, must-revalidate" },
        ],
      },
      {
        // Public reads only: the other routes answer one person, or must never be kept.
        source: "/api/:path(events|guide)",
        headers: [
          { key: "Cache-Control", value: "s-maxage=60, stale-while-revalidate=300" },
        ],
      },
      // Pages alike for everyone, kept a few minutes by Vercel's network, so that few visitors wait for a server
      // to start. What is open at this minute is worked out in the browser. Left out: /ce-soir, the agenda, the
      // map and the explorer, which depend on the hour, and the outings, which are private.
      ...["", "/visiter", "/rencontrer", "/photos", "/mentions-legales", "/guide/:path*", "/lieu/:slug"].map((page) => ({
        source: `/:locale(fr|en)${page}`,
        headers: [{ key: "Vercel-CDN-Cache-Control", value: "s-maxage=300, stale-while-revalidate=1800" }],
      })),
      // Outings are private to whoever holds the link: never in a shared cache.
      {
        source: "/api/sorties/:path*",
        headers: [
          { key: "Cache-Control", value: "private, no-store" },
          { key: "X-Robots-Tag", value: "noindex, nofollow" },
        ],
      },
      {
        source: "/:locale/sortie/:code",
        headers: [{ key: "X-Robots-Tag", value: "noindex, nofollow" }],
      },
      {
        source: "/:path*",
        headers: [
          { key: "X-Content-Type-Options", value: "nosniff" },
          { key: "X-Frame-Options", value: "DENY" },
          { key: "X-XSS-Protection", value: "1; mode=block" },
          { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
          {
            key: "Permissions-Policy",
            value: "camera=(), microphone=(), geolocation=(self)",
          },
        ],
      },
    ];
  },
};

export default withNextIntl(nextConfig);
