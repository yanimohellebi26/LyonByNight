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
      "@": resolve(__dirname, "./src"),
      // The scraper sits outside app/ and has its own install; its tests use this one.
      cheerio: resolve(__dirname, "node_modules/cheerio"),
      "ical.js": resolve(__dirname, "node_modules/ical.js"),
    },
  },
});
