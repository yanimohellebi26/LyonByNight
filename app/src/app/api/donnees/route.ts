import { readFileSync } from "fs";
import { NextResponse } from "next/server";
import { getDataFilePath } from "@/lib/utils/data-path";

/** Written once, at the build: it tells which data this deployment holds. */
export const dynamic = "force-static";

const lu = (fichier: string): string => (JSON.parse(readFileSync(getDataFilePath(fichier), "utf-8")) as { genere_le: string }).genere_le;

/** When the data online were collected: scripts/en-ligne.ts compares it with what the workflow has just published. */
export function GET() {
  return NextResponse.json({ agenda: lu("etat-agenda.json"), lieux: lu("etat-lieux.json") });
}
