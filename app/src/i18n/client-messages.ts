import type fr from "../../messages/fr.json";

export type Section = keyof typeof fr;

/**
 * The texts the browser needs on every page: header, assistant, search, error page. A page whose
 * components ask for others adds them with <PageMessages>; client-messages.test.ts checks that none is missing.
 */
export const EVERYWHERE = ["nav", "common", "chat", "pwa", "guide", "genres", "cuisine", "error_page", "not_found_page"] as const satisfies readonly Section[];

export function pick(messages: Record<string, unknown>, names: readonly Section[]): Record<string, unknown> {
  return Object.fromEntries(names.map((name) => [name, messages[name]]));
}
