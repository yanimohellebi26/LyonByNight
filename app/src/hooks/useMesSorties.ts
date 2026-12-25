"use client";

import { useSyncExternalStore } from "react";
import { parisToday } from "@/lib/calendar/paris";
import type { Keys } from "@/lib/sorties/client";
import { decided, type SortiePublique } from "@/lib/sorties/types";

/** An outing created or joined in this browser. The keys are the only proof of who may change what. */
export interface SortieLocale {
  readonly code: string;
  readonly titre: string;
  readonly organisateur: string;
  /** The settled day, or null while it is open */
  readonly date: string | null;
  readonly heure: string | null;
  /** The first proposed day, to sort the list */
  readonly premiere: string;
  readonly expireLe: string;
  /** Organiser's key */
  readonly cle?: string;
  readonly participant?: Keys;
  /** The organiser's key came by a link: the person here may be someone who helps, with their own answer */
  readonly parLien?: boolean;
}

const STORAGE_KEY = "lyon-night-sorties";
const NAME_KEY = "lyon-night-prenom";
const MAX = 60;
const NONE: readonly SortieLocale[] = [];

let list: readonly SortieLocale[] | null = null;
const listeners = new Set<() => void>();

function load(): readonly SortieLocale[] {
  try {
    const parsed: unknown = JSON.parse(localStorage.getItem(STORAGE_KEY) ?? "[]");
    if (!Array.isArray(parsed)) return NONE;
    const today = parisToday();
    // The server forgets an outing on that day: so does the browser.
    return (parsed as SortieLocale[]).filter((s) => typeof s?.code === "string" && s.expireLe >= today);
  } catch {
    return NONE;
  }
}

const read = () => (list ??= load());

function write(next: readonly SortieLocale[]) {
  list = next;
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
  } catch {
    // Storage full or unavailable: kept until the page is closed.
  }
  listeners.forEach((notify) => notify());
}

function handleStorage(e: StorageEvent) {
  if (e.key !== STORAGE_KEY && e.key !== null) return;
  list = load();
  listeners.forEach((notify) => notify());
}

function subscribe(notify: () => void) {
  if (listeners.size === 0) window.addEventListener("storage", handleStorage);
  listeners.add(notify);
  return () => {
    listeners.delete(notify);
    if (listeners.size === 0) window.removeEventListener("storage", handleStorage);
  };
}

/** What this browser holds for an outing, outside of a render. */
export const sortieLocale = (code: string): SortieLocale | undefined => read().find((s) => s.code === code);

export function useMesSorties(): readonly SortieLocale[] {
  return useSyncExternalStore(subscribe, read, () => NONE);
}

const never = () => () => {};

/** False on the server and for the first render, when the list of this browser is not known yet. */
export const useInBrowser = (): boolean =>
  useSyncExternalStore(
    never,
    () => true,
    () => false
  );

const summary = (sortie: SortiePublique) => ({
  code: sortie.code,
  titre: sortie.titre,
  organisateur: sortie.organisateur,
  date: decided(sortie).date,
  heure: sortie.heure,
  premiere: sortie.dates[0],
  expireLe: sortie.expireLe,
});

/** Adds the outing, or brings it up to date with the keys it already had. */
export function rememberSortie(
  sortie: SortiePublique,
  keys: Partial<Pick<SortieLocale, "cle" | "participant" | "parLien">> = {}
): void {
  const known = read().find((s) => s.code === sortie.code);
  const next: SortieLocale = { ...known, ...summary(sortie), ...keys };
  if (known && JSON.stringify(known) === JSON.stringify(next)) return;
  write([next, ...read().filter((s) => s.code !== sortie.code)].slice(0, MAX));
}

/** Whose answer this browser gives: its own, else the organiser's on the device where the outing was made. */
export function identityOf(local: SortieLocale | undefined, organisateurId: string): Keys | null {
  if (local?.participant) return local.participant;
  return local?.cle && !local.parLien ? { id: organisateurId, cle: local.cle } : null;
}

export function forgetSortie(code: string): void {
  if (read().some((s) => s.code === code)) write(read().filter((s) => s.code !== code));
}

/** The first name typed last time, so that the next answer takes one tap. */
export function lastName(): string {
  try {
    return localStorage.getItem(NAME_KEY) ?? "";
  } catch {
    return "";
  }
}

export function rememberName(name: string): void {
  try {
    localStorage.setItem(NAME_KEY, name);
  } catch {
    // Typed again next time.
  }
}
