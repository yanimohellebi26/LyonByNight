import { defineConfig } from "vitest/config";
import { resolve } from "path";

export default defineConfig({
  test: {
    environment: "node",
    globals: true,
    // ../scripts holds the data pipeline (scraper helpers) run from the repo root.
    include: ["src/**/*.test.ts", "src/**/*.test.tsx", "../scripts/**/*.test.ts"],
  },
  resolve: {
    alias: {
      "@": resolve(import.meta.dirname, "./src"),
      // The scraper sits outside app/ and has its own install; its tests use this one.
      cheerio: resolve(import.meta.dirname, "node_modules/cheerio"),
      "ical.js": resolve(import.meta.dirname, "node_modules/ical.js"),
    },
  },
});
