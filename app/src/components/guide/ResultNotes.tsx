"use client";

import { useTranslations } from "next-intl";
import { AskAssistant } from "@/components/shared/AskAssistant";
import type { GuideFiltersState } from "@/hooks/useGuideFilters";
import { usePages } from "@/hooks/usePages";
import { Link } from "@/i18n/navigation";
import { zoneName } from "@/lib/guide/line";
import type { Criterion, GuideResults } from "@/lib/guide/filters";

const LINK =
  "min-h-9 text-left font-semibold underline decoration-signal decoration-[3px] underline-offset-4 hover:decoration-primary";

/** What the page says about a filter: "Terrasse", "Lyon 7e", « jazz ». */
function useCriterion(state: GuideFiltersState) {
  const t = useTranslations("guide");
  const { filters } = state;
  return (key: Criterion): string => {
    switch (key) {
      case "ouvert":
        return t(filters.ouvert === "tard" ? "open_tard" : "open_maintenant");
      case "arrondissement":
        return zoneName(filters.arrondissement ?? "");
      case "q":
        return t("quoted", { text: filters.q });
      case "univers":
        return t("univers");
      case "genre":
        return t("genres");
      case "rayon":
        return t("radius");
      case "ids":
        return t("favorites");
      default:
        return t(`filter_${key}`);
    }
  };
}

interface Props {
  readonly state: GuideFiltersState;
  readonly results: Pick<GuideResults, "inconnus" | "elargir">;
}

/** How many places are left out only because they do not say, and a way to see them. */
export function UnknownNote({ state, results: { inconnus } }: Props) {
  const t = useTranslations("guide");
  const name = useCriterion(state);
  if (inconnus.total === 0) return null;
  const parts = Object.entries(inconnus.par).map(([key, count]) => `${name(key as Criterion)} : ${count}`);

  return (
    <p className="mb-3 text-[0.95rem]" data-testid="unknown-note">
      {t(state.filters.inconnus ? "unknown_shown" : "unknown_hidden", { count: inconnus.total })}
      {parts.length > 1 && ` (${parts.join(", ")})`}{" "}
      <button
        type="button"
        onClick={() => state.set({ inconnus: state.filters.inconnus ? null : "1" })}
        className={LINK}
      >
        {t(state.filters.inconnus ? "unknown_hide" : "unknown_show")}
      </button>
    </p>
  );
}

/** Kinds offered when the words typed find nothing, whatever the other filters. */
const NEAR_KINDS = [
  ["sortir", "bar"],
  ["sortir", "club"],
  ["manger", "restaurant"],
  ["culture", "musee"],
  ["nature", "parc"],
] as const;

/** Nothing matches: each filter that would bring places back, with how many. */
export function EmptyResults({ state, results: { elargir } }: Props) {
  const t = useTranslations("guide");
  const tGenres = useTranslations("genres");
  const tCommon = useTranslations("common");
  const { groups, practical } = usePages(state.filters.q);
  const pages = [...groups, ...practical];
  const name = useCriterion(state);
  const ways = (Object.entries(elargir) as [Criterion, number][]).sort((a, b) => b[1] - a[1]);

  return (
    <div className="border-t border-border py-6" data-testid="empty-results">
      <p className="mb-2 text-lg">{t("no_match")}</p>
      {pages.length > 0 && (
        <section className="mb-5" data-testid="elsewhere">
          <h2 className="mb-1 font-sans text-base font-normal text-muted-foreground">{tCommon("answers_elsewhere")}</h2>
          <ul>
            {pages.map((p) => (
              <li key={p.id} className="border-b py-2">
                <Link href={p.href} className={LINK}>
                  {p.title}
                </Link>
                <span className="block text-[0.95rem] text-muted-foreground">{p.detail}</span>
              </li>
            ))}
          </ul>
        </section>
      )}
      {ways.length > 0 ? (
        <ul>
          {ways.map(([key, count]) => (
            <li key={key}>
              <button type="button" onClick={() => state.drop(key)} className={LINK}>
                {t("without", { filter: name(key), count })}
              </button>
            </li>
          ))}
        </ul>
      ) : (
        <button type="button" onClick={state.clear} className={LINK}>
          {t("clear")}
        </button>
      )}
      {state.filters.q && (
        <>
          <div className="mt-3">
            <AskAssistant question={state.filters.q} />
          </div>
          <p className="mb-1 mt-5">{t("near_kinds")}</p>
          <ul className="flex flex-wrap gap-x-5">
            {NEAR_KINDS.map(([univers, genre]) => (
              <li key={genre}>
                <button
                  type="button"
                  onClick={() => {
                    state.clear();
                    state.set({ univers, genre });
                  }}
                  className={LINK}
                >
                  {tGenres(genre)}
                </button>
              </li>
            ))}
          </ul>
        </>
      )}
    </div>
  );
}
