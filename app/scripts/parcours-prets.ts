/** Writes the trips /visiter opens with into app/data, after copy-data.mjs and before `next build`. */
import { writeFileSync } from "fs";
import { join } from "path";
import { routing } from "../src/i18n/routing";
import { READY_FILE, makeReadyTrips } from "../src/lib/visite/ready";

const trips = Object.fromEntries(routing.locales.map((locale) => [locale, makeReadyTrips(locale)]));
writeFileSync(join(process.cwd(), "data", READY_FILE), JSON.stringify(trips));
console.log(`[parcours-prets] ${routing.locales.length} × ${trips.fr.presets.length + 1} trips written`);
