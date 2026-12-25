"use client";

import { useEffect, useRef, useState } from "react";
import { useLocale, useTranslations } from "next-intl";
import { Search, X } from "lucide-react";
import { AskAssistant } from "@/components/shared/AskAssistant";
import { useDebounce } from "@/hooks/useDebounce";
import { fetchPages } from "@/hooks/usePages";
import { Link, useRouter } from "@/i18n/navigation";
import { useLabels } from "@/components/guide/useLabels";
import { placeLine } from "@/lib/guide/line";
import type { PageResult, PageResults } from "@/lib/search/pages";
import type { Evenement } from "@/types";
import type { LieuListe } from "@/types/guide";

const STORAGE_KEY = "lyon-night-recent-searches";
const MAX_RECENT = 5;
const MAX_RESULTS = 5;

function loadRecent(): string[] {
  try {
    const parsed = JSON.parse(localStorage.getItem(STORAGE_KEY) ?? "[]");
    return Array.isArray(parsed) ? parsed.slice(0, MAX_RECENT) : [];
  } catch {
    return [];
  }
}

function saveRecent(query: string) {
  const term = query.trim();
  if (!term) return;
  try {
    localStorage.setItem(
      STORAGE_KEY,
      JSON.stringify([term, ...loadRecent().filter((s) => s !== term)].slice(0, MAX_RECENT))
    );
  } catch {
    // localStorage might be full or unavailable
  }
}

interface SearchOverlayProps {
  readonly open: boolean;
  readonly onClose: () => void;
}

type Result = PageResult;

interface Found {
  readonly query: string;
  readonly venues: readonly Result[];
  readonly events: readonly Result[];
  readonly pages: PageResults | null;
  /** The metro station the words name */
  readonly station: string | null;
}

/** Search over the whole site (Ctrl+K). Mounted only while open, so it starts empty each time. */
export function SearchOverlay({ open, onClose }: SearchOverlayProps) {
  return open ? <SearchDialog onClose={onClose} /> : null;
}

function SearchDialog({ onClose }: { readonly onClose: () => void }) {
  const t = useTranslations("common");
  const labels = useLabels();
  const locale = useLocale();
  const router = useRouter();
  const [query, setQuery] = useState("");
  const [found, setFound] = useState<Found | null>(null);
  const [recent] = useState(loadRecent);
  const [active, setActive] = useState(-1);
  const resultsRef = useRef<HTMLDivElement>(null);
  const debounced = useDebounce(query, 300).trim();
  const searching = debounced.length >= 2;

  useEffect(() => {
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = "";
    };
  }, []);

  const kindRef = useRef(labels.kind);
  useEffect(() => {
    if (debounced.length < 2) return;
    const kind = kindRef.current;
    const controller = new AbortController();
    const get = (path: string) =>
      fetch(`${path}?limit=${MAX_RESULTS}&q=${encodeURIComponent(debounced)}`, { signal: controller.signal })
        .then((r) => r.json())
        .then((json) => ({
          data: json.success ? json.data.slice(0, MAX_RESULTS) : [],
          station: (json.meta?.station as string | undefined) ?? null,
        }));

    Promise.all([
      get("/api/guide") as Promise<{ data: LieuListe[]; station: string | null }>,
      get("/api/events") as Promise<{ data: Evenement[] }>,
      fetchPages(debounced, locale, controller.signal),
    ])
      .then(([{ data: venues, station }, { data: events }, pages]) => {
        setActive(-1);
        setFound({
          query: debounced,
          station,
          pages,
          venues: venues.map((v) => ({
            id: v.id,
            href: `/lieu/${v.slug}`,
            title: v.nom,
            detail: [kind(v), placeLine(v)].filter(Boolean).join(", "),
          })),
          events: events.map((e) => ({
            id: e.id,
            href: `/evenement/${encodeURIComponent(e.id)}`,
            title: e.titre,
            detail: [
              new Date(`${e.date}T12:00:00Z`).toLocaleDateString(locale === "en" ? "en-GB" : "fr-FR", {
                weekday: "long",
                day: "numeric",
                month: "long",
                timeZone: "UTC",
              }),
              e.lieu_nom,
            ]
              .filter(Boolean)
              .join(", "),
          })),
        });
      })
      .catch(() => {
        if (!controller.signal.aborted) setFound({ query: debounced, venues: [], events: [], pages: null, station: null });
      });
    return () => controller.abort();
  }, [debounced, locale]);

  const current = searching && found?.query === debounced ? found : null;
  const places = current && {
    title: current.station ? t("search_around", { station: current.station }) : t("search_venues"),
    results: current.venues,
  };
  const pages = [
    { title: t("search_groups"), results: current?.pages?.groups ?? [] },
    { title: t("search_practical"), results: current?.pages?.practical ?? [] },
  ];
  const events = { title: t("search_events"), results: current?.events ?? [] };
  // Words that name a page of the site ("language exchange") are answered by it first.
  const groups = !places ? [] : current.pages?.sure ? [...pages, places, events] : [places, events, ...pages];
  const all = groups.flatMap((g) => g.results);

  const listHref = `/explorer?q=${encodeURIComponent(query.trim())}`;

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === "Escape") onClose();
    if (e.key === "ArrowDown" || e.key === "ArrowUp") {
      e.preventDefault();
      setActive((prev) => Math.max(-1, Math.min(all.length - 1, prev + (e.key === "ArrowDown" ? 1 : -1))));
    }
    if (e.key === "Enter" && active >= 0) {
      e.preventDefault();
      resultsRef.current?.querySelectorAll("a")[active]?.click();
    } else if (e.key === "Enter" && e.target instanceof HTMLInputElement && query.trim()) {
      e.preventDefault();
      saveRecent(query);
      // The list of places would be empty: the first page found answers.
      const page = current && current.venues.length === 0 ? all[0] : undefined;
      router.push(page?.href ?? listHref);
      onClose();
    }
  };

  const terms = (title: string, list: readonly string[]) => (
    <section className="border-t p-4">
      <h2 className="mb-1 font-sans text-base font-normal text-muted-foreground">{title}</h2>
      <ul className="flex flex-wrap gap-x-5">
        {list.map((term) => (
          <li key={term}>
            <button
              type="button"
              onClick={() => setQuery(term)}
              className="min-h-10 underline decoration-border decoration-2 underline-offset-4 hover:decoration-signal"
            >
              {term}
            </button>
          </li>
        ))}
      </ul>
    </section>
  );

  const group = (title: string, results: readonly Result[], offset: number) =>
    results.length > 0 && (
      <section key={title} className="border-t pt-3">
        <h2 className="px-4 font-sans text-base font-normal text-muted-foreground">{title}</h2>
        <ul>
          {results.map((r, i) => (
            <li key={r.id}>
              <Link
                href={r.href}
                onClick={() => {
                  saveRecent(query);
                  onClose();
                }}
                className={`block border-l-4 px-3 py-2 ${
                  offset + i === active ? "border-signal bg-secondary" : "border-transparent hover:bg-secondary"
                }`}
              >
                <span className="block font-display text-2xl font-extrabold leading-none">{r.title}</span>
                <span className="block text-[0.95rem] text-muted-foreground">{r.detail}</span>
              </Link>
            </li>
          ))}
        </ul>
      </section>
    );

  return (
    <div
      className="fixed inset-0 z-[100] flex items-start justify-center bg-foreground/30 px-4 pt-[8vh] dark:bg-background/80"
      onClick={(e) => e.target === e.currentTarget && onClose()}
      onKeyDown={handleKeyDown}
      role="dialog"
      aria-modal="true"
      aria-label={t("search_placeholder")}
    >
      <div className="w-full max-w-2xl rounded-sm border-2 border-primary bg-background">
        <div className="flex items-center">
          <Search className="ml-4 size-5 shrink-0" aria-hidden="true" />
          <input
            autoFocus
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder={t("search_placeholder")}
            aria-label={t("search_placeholder")}
            autoComplete="off"
            spellCheck={false}
            className="h-14 min-w-0 flex-1 bg-transparent px-3 text-lg outline-none placeholder:text-muted-foreground"
          />
          <button
            type="button"
            onClick={onClose}
            aria-label={t("close")}
            className="grid size-14 place-items-center hover:bg-secondary"
          >
            <X className="size-5" />
          </button>
        </div>
        <div ref={resultsRef} className="max-h-[65vh] overflow-y-auto">
          {!searching && recent.length > 0 && terms(t("search_recent"), recent)}
          {!searching && terms(t("search_suggestions"), t("search_examples").split("|"))}
          {searching && !current && <p className="border-t p-4 text-muted-foreground">{t("loading")}</p>}
          {current && all.length === 0 && <p className="border-t px-4 pt-4">{t("no_results")}</p>}
          {groups.map((g, i) =>
            group(
              g.title,
              g.results,
              groups.slice(0, i).reduce((n, before) => n + before.results.length, 0),
            ),
          )}
          {current && current.venues.length === 0 && (
            <div className="px-4 py-2">
              <AskAssistant question={debounced} onAsk={onClose} />
            </div>
          )}
          {current && current.venues.length > 0 && (
            <Link
              href={listHref}
              onClick={() => {
                saveRecent(query);
                onClose();
              }}
              className="flex min-h-11 items-center border-t px-4 font-semibold underline underline-offset-4"
            >
              {t("search_all")}
            </Link>
          )}
        </div>
      </div>
    </div>
  );
}
