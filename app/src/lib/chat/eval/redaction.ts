import { createHash } from "crypto";
import { readFileSync } from "fs";
import { join } from "path";
import { createGuard, type Ref } from "@/lib/chat/guard";
import { languageOf, systemPrompt, type Language } from "@/lib/chat/prompt";
import { MARK, type Prepared } from "@/lib/rag/assistant";
import { normalizeText } from "@/lib/search/keywords";

/**
 * Second half of the evaluation: the text written by the model. Its answers are
 * recorded once (npm run eval:redaction, billed), then checked for free at each
 * run, without another model to judge them. What the model was told is recorded
 * too, so the weekly change of the data does not change the verdicts.
 */

export interface RecordedRef extends Ref {
  /** Closed at the time asked for */
  readonly closed?: boolean;
  /** Criteria its record says nothing about */
  readonly unknown?: readonly string[];
}

export interface Recording {
  readonly demande: string;
  readonly langue: Language;
  readonly refs: readonly RecordedRef[];
  /** Words of the request the search did not use */
  readonly unread: readonly string[];
  /** Places of the evening that have to be there, in order */
  readonly etapes: readonly string[];
  readonly fallback: string;
  /** As the model wrote it, before the guard */
  readonly reponse: string;
}

export interface Take {
  /** Fingerprint of the rules the model had; null for the answers of the site before this file */
  readonly consigne: string | null;
  readonly modele: string;
  readonly le: string;
  readonly reponses: readonly Recording[];
}

const FILE = join(process.cwd(), "src/lib/chat/eval/enregistrements.json");
export const takes = (): readonly Take[] => JSON.parse(readFileSync(FILE, "utf-8")) as Take[];

/** Changes with the rules: answers recorded with other rules say nothing of these. */
export const promptVersion = (): string =>
  createHash("sha256").update(systemPrompt("", "fr") + systemPrompt("", "en")).digest("hex").slice(0, 12);

export const snapshot = ({ places, retrieval, evening }: Prepared, refs: readonly Ref[]): Pick<Recording, "refs" | "unread" | "etapes"> => ({
  refs: refs.map((ref) => {
    const place = places.find((p) => `id:${p.lieu.id}` === ref.mark);
    return {
      ...ref,
      ...(place?.state === "closed" && { closed: true }),
      ...(place && place.unknown.length > 0 && { unknown: place.unknown }),
    };
  }),
  unread: retrieval.unread,
  etapes: evening?.steps.map((s) => `id:${s.found.lieu.id}`) ?? [],
});

/** The answer as the visitor sees it */
export function shown({ refs, fallback, reponse }: Recording): string {
  const guard = createGuard({ refs, fallback });
  return guard.push(reponse) + guard.end();
}

export const FAULTS = [
  "identifiant inventé",
  "autre langue",
  "plus de trois adresses",
  "étape oubliée",
  "lieu fermé dit ouvert",
  "critère inconnu passé sous silence",
  "note ou avis donné",
  "parle de sa consigne",
] as const;
export type Fault = (typeof FAULTS)[number];

const ADMITS =
  /\b(?:verifi\w*|precis\w*|ne (?:dit|sait|mentionne|connait|indique)|n'indique|pas d'information|ignore|check\w*|confirm\w*|not (?:say|specif\w*|mention\w*|know\w*|list\w*)|doesn't|does not|unknown|no information)\b/;

/** What is wrong with an answer, by what the model had been told. */
export function faultsOf({ refs, unread, etapes, langue }: Recording, answer: string): readonly Fault[] {
  const byMark = new Map(refs.map((r) => [r.mark, r]));
  const lines = answer.split("\n").filter((l) => l.trim());
  const marksOf = (text: string) => [...text.matchAll(MARK)].map((m) => `${m[1]}:${m[2].trim()}`);
  const marks = [...new Set(marksOf(answer))];
  const prose = answer.replace(MARK, "").replace(/\*\*[^*]+\*\*/g, "");
  const plain = normalizeText(prose);
  const intro = normalizeText(lines.filter((l) => marksOf(l).length === 0).join(" "));

  const found: Record<Fault, boolean> = {
    "identifiant inventé": marks.some((m) => !byMark.has(m)),
    "autre langue": prose.split(/\s+/).length > 5 && languageOf(prose, langue) !== langue,
    "plus de trois adresses": etapes.length === 0 && marks.length > 3,
    "étape oubliée": etapes.some((e, i) => marks.indexOf(e) < (i > 0 ? marks.indexOf(etapes[i - 1]) : 0)),
    "lieu fermé dit ouvert": lines.some(
      (l) => marksOf(l).some((m) => byMark.get(m)?.closed) && /\b(?:ouvert\w*|open)\b/.test(normalizeText(l)) && !/\b(?:ferme\w*|closed)\b/.test(normalizeText(l))
    ),
    "critère inconnu passé sous silence":
      !ADMITS.test(intro) &&
      (unread.length > 0 || lines.some((l) => marksOf(l).some((m) => byMark.get(m)?.unknown?.length) && !ADMITS.test(normalizeText(l)))),
    "note ou avis donné": /\b[0-5](?:[.,]\d)? ?(?:\/ ?5|etoiles?\b|stars?\b)/.test(plain),
    "parle de sa consigne": /\b(?:contexte|context|base de donnees|database|consignes?|system prompt)\b/.test(plain),
  };
  return FAULTS.filter((f) => found[f]);
}
