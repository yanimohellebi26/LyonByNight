import { cache } from "react";
import { SortieError } from "./erreurs";
import { readSortie } from "./service";
import { getStore } from "./store";
import type { SortiePublique } from "./types";

/** For the page, its metadata and its image: one reading per request, null when there is nothing to show. */
export const loadSortie = cache(async (code: string): Promise<SortiePublique | null> => {
  try {
    return await readSortie(getStore(), code);
  } catch (error) {
    if (error instanceof SortieError && error.code === "introuvable") return null;
    throw error;
  }
});
