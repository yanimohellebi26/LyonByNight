import { normalizeText } from "@/lib/search/keywords";

/** What an answer may recommend: the mark it carries ("id:x", "event:x", "asso:x") and the name that goes with it */
export interface Ref {
  readonly mark: string;
  readonly name: string;
}

export interface GuardRules {
  readonly refs: readonly Ref[];
  /** Said when every place of the answer had to be taken out */
  readonly fallback: string;
}

export interface Guard {
  /** Takes a piece of the answer, gives back what can already be shown */
  readonly push: (delta: string) => string;
  /** The rest, once the model has finished */
  readonly end: () => string;
  /** Recommendations taken out so far */
  readonly removed: () => number;
}

const MARK = /\[(id|event|asso):([^\]\n]*)\]/;
const MARKS = new RegExp(MARK.source, "g");
/** What starts a line that recommends something: a bullet, a mark or a name in bold */
const LEAD = /^\s*(?:[-•–]|\d{1,2}[.)])?\s*(?:\[(?:id|event|asso):|\*\*)/;
/** Enough of a line to tell whether it starts that way */
const MAY_LEAD = /^\s*(?:(?:[-•–]|\d{1,2}[.)]?)?\s*(?:\[[a-z]{0,5}|\*)?)?$/;
/** The bold words that are no name: "Étape 1", "Métro", "Step 2" */
const LABEL = /^(?:etapes?|steps?|stops?|metro|bus|vers|around|puis|then|\d)/;

const key = (name: string) =>
  normalizeText(name)
    .replace(/[^a-z0-9]+/g, " ")
    .replace(/^(?:le|la|les|l|the) /, "")
    .trim();
/** The same name, or one written shorter: "Muses de l'Opéra (Les)", "Ninkasi" for "Ninkasi Gerland" */
const alike = (a: string, b: string) => a !== "" && b !== "" && (a === b || (Math.min(a.length, b.length) > 3 && (a.includes(b) || b.includes(a))));

/**
 * Lets through only what the guide gave. The model sometimes writes a place of
 * its own memory with an id it made up: the line is taken out, or its id put
 * right when the name is one of those given. The text runs through as it comes;
 * only a line that recommends something waits for its name.
 */
export function createGuard({ refs, fallback }: GuardRules): Guard {
  const byMark = new Map(refs.map((r) => [r.mark, key(r.name)]));
  const names = refs.map((r) => ({ mark: r.mark, name: key(r.name) }));
  let held = "";
  let mode: "start" | "pass" | "drop" = "start";
  let removed = 0;
  let kept = 0;
  let shown = "";

  const refNamed = (name: string) => names.find((r) => r.name === name) ?? names.find((r) => alike(r.name, name));

  /** The start of a recommendation, put right; null when it is not one of ours. */
  function checked(text: string): string | null {
    const marks = [...text.matchAll(MARKS)].map((m) => `${m[1]}:${m[2].trim()}`);
    const bold = /\*\*([^*\n]+)\*\*/.exec(text)?.[1];
    const name = bold ? key(bold) : "";
    const known = marks.filter((m) => byMark.has(m));
    // A title may be translated, a place keeps its name.
    if (known.some((m) => !name || !m.startsWith("id:") || alike(byMark.get(m)!, name))) {
      return text.replace(MARKS, (all, kind: string, id: string) => (byMark.has(`${kind}:${id.trim()}`) ? all : ""));
    }
    const meant = name && refNamed(name);
    if (meant) {
      const mark = `[${meant.mark}] `;
      const plain = text.replace(/\[(?:id|event|asso):[^\]\n]*\]\s*/g, "");
      return plain.replace("**", `${mark}**`);
    }
    if (marks.length === 0 && LABEL.test(name)) return text;
    return null;
  }

  const out = (text: string): string => {
    // A line taken out leaves its blank lines behind.
    let clean = text;
    const trail = /\n*$/.exec(shown)![0].length;
    clean = clean.replace(/^\n+/, (n) => "\n".repeat(Math.max(0, Math.min(n.length, 2 - trail))));
    if (shown === "") clean = clean.trimStart();
    shown += clean;
    return clean;
  };

  /** Goes on with the current line; `whole` when nothing more will come on it. */
  function line(whole: boolean): string {
    if (mode === "drop") {
      held = "";
      return "";
    }
    if (mode === "start") {
      if (!whole && MAY_LEAD.test(held)) return "";
      if (LEAD.test(held)) {
        const named = /\*\*[^*\n]+\*\*/.test(held);
        if (!whole && !named) return "";
        const text = checked(held);
        held = "";
        if (text === null) {
          removed++;
          mode = "drop";
          return "";
        }
        if (MARK.test(text)) kept++;
        mode = "pass";
        return out(text);
      }
      mode = "pass";
    }
    // Inside a sentence: a mark waits for the name that follows it.
    const open = held.indexOf("[");
    if (open < 0) {
      const text = held;
      held = "";
      return out(text);
    }
    const before = held.slice(0, open);
    const after = held.slice(open);
    if (!/^\[(?:$|i|e|a)/.test(after) || (/^\[[^\]]*\]/.test(after) && !/^\[(?:id|event|asso):/.test(after)) || (whole && !MARK.test(after))) {
      // An unfinished mark at the end of an answer is not text.
      const text = whole && /^\[(?:id|event|asso):/.test(after) ? before : held;
      held = "";
      return out(text);
    }
    const mark = MARK.exec(after);
    const rest = mark ? after.slice(mark.index + mark[0].length) : "";
    const complete = mark && (whole || /\*\*[^*\n]+\*\*/.test(rest) || (rest.trim() !== "" && !rest.trimStart().startsWith("*")));
    if (!complete) {
      held = after;
      return out(before);
    }
    const bold = /^\s*\*\*[^*\n]+\*\*/.exec(rest)?.[0] ?? "";
    // "**Le Sucre** [id:x]": the name came first.
    const text = checked(mark![0] + bold);
    if (text === null) {
      removed++;
      mode = "drop";
      held = "";
      return out(before);
    }
    kept++;
    held = rest.slice(bold.length);
    return out(before + text) + line(whole);
  }

  function push(delta: string): string {
    let result = "";
    for (const [i, part] of delta.split("\n").entries()) {
      if (i > 0) {
        result += line(true);
        const dropped = mode === "drop";
        mode = "start";
        held = "";
        if (!dropped) result += out("\n");
      }
      held += part;
      result += line(false);
    }
    return result;
  }

  function end(): string {
    let result = line(true);
    if (removed > 0 && kept === 0 && fallback) result += out(`${shown === "" ? "" : "\n\n"}${fallback}`);
    return result;
  }

  return { push, end, removed: () => removed };
}
