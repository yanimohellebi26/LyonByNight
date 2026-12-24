import { readFile } from "fs/promises";
import { join } from "path";
import { ImageResponse } from "next/og";
import { DISTRICTS, isPlaced, project, RIVERS } from "@/lib/geo/lyon-plan";
import type { Coordonnees } from "@/types";

export const OG_SIZE = { width: 1200, height: 630 };

/** The night sheet of globals.css (.night): the image generator reads no stylesheet. */
const INK = { paper: "#18226F", text: "#EDEFEE", quiet: "#BAC3F0", red: "#FF5F5A", land: "#212D90", line: "#4655BF", water: "#7F8CE2" };

/* Static cuts of the site's two typefaces (SIL Open Font License), which the generator needs as WOFF. */
const font = (file: string) => readFile(join(process.cwd(), "assets/fonts", file));

interface Affiche {
  readonly lead?: string;
  readonly title: string;
  /** Day of the month, in large type; without it `when` stands alone */
  readonly day?: string;
  readonly when: readonly string[];
  readonly place?: string;
  readonly coordinates?: Coordonnees | null;
}

const clip = (text: string, max: number) => (text.length > max ? `${text.slice(0, max - 1).trimEnd()}…` : text);

/** Preview image of a shared link: the poster of the evening, and the plan of the city with its dot. */
export async function affiche({ lead, title, day, when, place, coordinates }: Affiche): Promise<ImageResponse> {
  const [display, text] = await Promise.all([
    font("sofia-sans-extra-condensed-latin-800-normal.woff"),
    font("sofia-sans-latin-600-normal.woff"),
  ]);
  const shown = clip(title, 90);
  const size = shown.length > 55 ? 76 : shown.length > 28 ? 100 : shown.length > 14 ? 132 : 168;
  const dot = isPlaced(coordinates ?? null) ? project(coordinates!) : null;

  return new ImageResponse(
    (
      <div style={{ display: "flex", width: "100%", height: "100%", background: INK.paper, color: INK.text, fontFamily: "Text" }}>
        <div style={{ display: "flex", flexDirection: "column", justifyContent: "space-between", width: 760, padding: "52px 0 48px 60px" }}>
          <div style={{ display: "flex", flexDirection: "column" }}>
            {lead && <div style={{ display: "flex", fontSize: 32, marginBottom: 14 }}>{clip(lead, 44)}</div>}
            <div style={{ display: "flex", fontFamily: "Display", fontSize: size, lineHeight: 0.92 }}>{shown}</div>
          </div>
          <div style={{ display: "flex", alignItems: "flex-end" }}>
            {day && (
              <div
                style={{
                  display: "flex",
                  fontFamily: "Display",
                  fontSize: 170,
                  lineHeight: 0.8,
                  marginRight: 24,
                  marginBottom: 6,
                }}
              >
                {day}
              </div>
            )}
            <div style={{ display: "flex", flexDirection: "column", fontSize: 32, lineHeight: 1.25 }}>
              {when.map((line) => (
                <div key={line} style={{ display: "flex" }}>
                  {line}
                </div>
              ))}
              {place && <div style={{ display: "flex", color: INK.quiet }}>{clip(place, 38)}</div>}
            </div>
          </div>
        </div>
        <div style={{ display: "flex", flexDirection: "column", width: 440, position: "relative" }}>
          <svg width="440" height="630" viewBox={dot ? "120 -25 734 1050" : "70 -25 734 1050"}>
            {DISTRICTS.map((d) => (
              <path key={d.id} d={d.d} fill={INK.land} stroke={INK.line} strokeWidth="3" />
            ))}
            <path d={RIVERS} fill={INK.water} />
            {dot && <circle cx={dot.x} cy={dot.y} r="26" fill={INK.red} stroke={INK.paper} strokeWidth="8" />}
          </svg>
          <div
            style={{ display: "flex", position: "absolute", right: 40, bottom: 40, fontFamily: "Display", fontSize: 40, lineHeight: 1 }}
          >
            Lyon Night Guide
          </div>
        </div>
      </div>
    ),
    {
      ...OG_SIZE,
      fonts: [
        { name: "Display", data: display, weight: 800, style: "normal" },
        { name: "Text", data: text, weight: 600, style: "normal" },
      ],
    }
  );
}
