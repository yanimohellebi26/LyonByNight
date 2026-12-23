/**
 * Prints the district photographs as a one-ink dot screen, one set per theme.
 *
 *   node scripts/halftone-quartiers.mjs
 *
 * Reads data/quartiers/*.webp (960 x 640, credited in app/src/lib/quartiers.ts)
 * and writes app/public/images/quartiers/<id>-{jour,nuit}.webp: dots of ink on
 * a transparent ground, so the paper shows through. By day the ink draws the
 * shadows; at night the light ink draws the lights.
 */
import { createRequire } from "node:module";
import { mkdirSync, readdirSync } from "node:fs";
import { basename, join } from "node:path";
import { fileURLToPath } from "node:url";

const root = fileURLToPath(new URL("..", import.meta.url));
const sharp = createRequire(join(root, "app/package.json"))("sharp");
const IN = join(root, "data/quartiers");
const OUT = join(root, "app/public/images/quartiers");
mkdirSync(OUT, { recursive: true });

const WIDTH = 960;
const HEIGHT = 640;
const PITCH = 9; // distance between two dots, in pixels
const ANGLE = Math.PI / 4;
const INKS = { jour: { rgb: [0x23, 0x30, 0x9e], lights: false }, nuit: { rgb: [0xaa, 0xb6, 0xff], lights: true } };

const cos = Math.cos(ANGLE);
const sin = Math.sin(ANGLE);

for (const file of readdirSync(IN).filter((f) => f.endsWith(".webp"))) {
  const grey = await sharp(join(IN, file))
    .resize(WIDTH, HEIGHT, { fit: "cover" })
    .greyscale()
    .normalise()
    .sharpen()
    .raw()
    .toBuffer();
  for (const [name, { rgb, lights }] of Object.entries(INKS)) {
    const out = Buffer.alloc(WIDTH * HEIGHT * 4);
    for (let y = 0; y < HEIGHT; y++) {
      for (let x = 0; x < WIDTH; x++) {
        const i = y * WIDTH + x;
        const level = grey[i] / 255;
        const ink = 0.04 + 0.86 * (lights ? level ** 1.15 : 1 - level ** 0.85);
        // Rotated cosine screen: 0 at the centre of a dot, 1 between dots.
        const u = ((x * cos + y * sin) / PITCH) * 2 * Math.PI;
        const v = ((-x * sin + y * cos) / PITCH) * 2 * Math.PI;
        const screen = 0.5 - (Math.cos(u) + Math.cos(v)) / 4;
        const alpha = Math.max(0, Math.min(1, (ink - screen) * 5 + 0.5));
        out.set([...rgb, Math.round(alpha * 255)], i * 4);
      }
    }
    const target = join(OUT, `${basename(file, ".webp")}-${name}.webp`);
    const { size } = await sharp(out, { raw: { width: WIDTH, height: HEIGHT, channels: 4 } })
      .webp({ quality: 60, alphaQuality: 60, effort: 5 })
      .toFile(target);
    console.log(target.slice(root.length), `${Math.round(size / 1024)} Ko`);
  }
}
