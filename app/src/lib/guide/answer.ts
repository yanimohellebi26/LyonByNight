import { getGuide } from "@/lib/data/guide";
import type { LieuListe } from "@/types/guide";
import { SORTS, filterGuide, parseFilters, toListe, type GuideResults, type Sort } from "./filters";
import { isEve, isHoliday, lyonDate, weekMinute } from "./hours";

export interface GuideAnswer {
  readonly data: readonly LieuListe[];
  readonly meta: Omit<GuideResults, "lieux"> & {
    readonly total: number;
    readonly page: number;
    readonly pages: number;
    /** Whether some guide names a place: sorting by guides would mean nothing otherwise. */
    readonly guides: boolean;
    /** The hours are those of an ordinary week. */
    readonly ferie: boolean;
    readonly veille: boolean;
  };
}

/** One page of the guide, for the parameters of an address: what /api/guide gives, and what a page is first drawn with. */
export function guideAnswer(params: Pick<URLSearchParams, "get">, limit: number): GuideAnswer {
  const page = Math.max(1, Math.floor(Number(params.get("page"))) || 1);
  const tri = (SORTS as readonly string[]).includes(params.get("tri") ?? "") ? (params.get("tri") as Sort) : "guides";
  const guide = getGuide();
  const filters = parseFilters(params);
  const { lieux, ...meta } = filterGuide(guide, filters, weekMinute(), tri);
  return {
    data: lieux
      .slice((page - 1) * limit, page * limit)
      .map(({ lieu, distance }) => toListe(lieu, distance, filters.visite)),
    meta: {
      ...meta,
      total: lieux.length,
      page,
      pages: Math.ceil(lieux.length / limit),
      guides: guide.some((l) => l.guides.length > 0),
      ferie: isHoliday(lyonDate()),
      veille: isEve(lyonDate()),
    },
  };
}

export type SearchParams = Promise<Record<string, string | string[] | undefined>>;

/** The parameters of a page as an address holds them; the first of each when repeated. */
export async function addressOf(searchParams: SearchParams): Promise<URLSearchParams> {
  return new URLSearchParams(
    Object.entries(await searchParams).flatMap(([key, value]) => {
      const first = [value].flat()[0];
      return first === undefined ? [] : [[key, first]];
    }),
  );
}
