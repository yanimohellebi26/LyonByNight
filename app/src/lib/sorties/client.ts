import { ERREURS, type Erreur } from "./erreurs";
import type { Creation, Gestion, Modification, ReponseInput } from "./schema";
import type { SortiePublique } from "./types";

export type Result<T> = { readonly ok: true; readonly data: T } | { readonly ok: false; readonly error: Erreur | "reseau" };

export interface Keys {
  readonly id: string;
  readonly cle: string;
}

async function call<T>(method: string, path: string, { body, key }: { body?: unknown; key?: string } = {}): Promise<Result<T>> {
  try {
    const res = await fetch(`/api/sorties${path}`, {
      method,
      cache: "no-store",
      headers: {
        ...(body !== undefined && { "Content-Type": "application/json" }),
        ...(key && { Authorization: `Bearer ${key}` }),
      },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
    const json = await res.json();
    if (json.success) return { ok: true, data: json.data as T };
    return { ok: false, error: json.error in ERREURS ? (json.error as Erreur) : "indisponible" };
  } catch {
    return { ok: false, error: "reseau" };
  }
}

export const sortiesApi = {
  create: (body: Creation) => call<{ code: string; cle: string }>("POST", "", { body }),
  read: (code: string, key?: string) => call<SortiePublique>("GET", `/${code}`, { key }),
  manage: (code: string, key: string, body: Gestion) => call<SortiePublique>("PATCH", `/${code}`, { body, key }),
  remove: (code: string, key: string) => call<null>("DELETE", `/${code}`, { key }),
  answer: (code: string, body: ReponseInput) =>
    call<{ participant: Keys; sortie: SortiePublique }>("POST", `/${code}/reponses`, { body }),
  change: (code: string, { id, cle }: Keys, body: Modification) =>
    call<SortiePublique>("PATCH", `/${code}/reponses/${id}`, { body, key: cle }),
  withdraw: (code: string, id: string, key: string) => call<SortiePublique>("DELETE", `/${code}/reponses/${id}`, { key }),
};
