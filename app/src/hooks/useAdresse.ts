"use client";

import { useTransition } from "react";
import { parseAsString, useQueryStates } from "nuqs";

/** Filters kept in the address and read by the server: a change asks for the page again, without a jump. */
export function useAdresse<Cle extends string>(cles: readonly Cle[]) {
  const [enAttente, startTransition] = useTransition();
  const parsers = Object.fromEntries(cles.map((c) => [c, parseAsString])) as Record<Cle, typeof parseAsString>;
  const [params, setParams] = useQueryStates(parsers, { shallow: false, scroll: false, history: "replace", startTransition });
  return {
    params: params as Record<Cle, string | null>,
    changer: (valeurs: Partial<Record<Cle, string | null>>) => void setParams(valeurs as Parameters<typeof setParams>[0]),
    effacer: () => void setParams(null),
    enAttente,
  };
}
