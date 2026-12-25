import type { Article, DepensePublique } from "./types";

/**
 * The `articles` column of an expense: its lines, then one last entry that says
 * who shares it. In the same column, so that the tables of migration 012 are
 * enough. Its check allows 60 entries and 8,000 characters: ids are cut to 12,
 * which stay distinct among the 60 people of a page at most.
 */
interface Mark {
  readonly pour: readonly string[];
  readonly hors?: readonly string[];
  readonly rembourse?: true;
}

const SHORT = 12;
const short = (ids: readonly string[]) => ids.map((id) => id.slice(0, SHORT));

type Kept = Pick<DepensePublique, "articles" | "pour" | "hors" | "remboursement">;

export function packExpense({ articles, pour, hors, remboursement }: Kept): readonly (Article | Mark)[] {
  if (!pour) return articles;
  return [
    ...articles,
    { pour: short(pour), ...(hors.length > 0 && { hors: short(hors) }), ...(remboursement && { rembourse: true as const }) },
  ];
}

/** Without the last entry, the expense was saved before it existed: `pour` is null. */
export function unpackExpense(json: readonly (Article | Mark)[], people: readonly string[]): Kept {
  const mark = json.find((entry): entry is Mark => "pour" in entry);
  const full = (ids: readonly string[]) => people.filter((id) => ids.includes(id.slice(0, SHORT)));
  return {
    articles: json.filter((entry): entry is Article => !("pour" in entry)),
    pour: mark ? full(mark.pour) : null,
    hors: full(mark?.hors ?? []),
    remboursement: mark?.rembourse === true,
  };
}
