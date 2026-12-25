import { ERREURS, type Erreur } from "./erreurs";
import type { Creation, Gestion, Modification, ReponseInput, DepenseInput } from "./schema";
import type { Remboursement, Ticket } from "./partage";
import type { SortiePublique } from "./types";

export type Result<T> = { readonly ok: true; readonly data: T } | { readonly ok: false; readonly error: Erreur | "reseau" };

export interface Keys {
  readonly id: string;
  readonly cle: string;
}

async function call<T>(method: string, path: string, { body, photo, key }: { body?: unknown; photo?: Blob; key?: string } = {}): Promise<Result<T>> {
  try {
    const res = await fetch(`/api/sorties${path}`, {
      method,
      cache: "no-store",
      headers: {
        ...(body !== undefined && { "Content-Type": "application/json" }),
        ...(photo && { "Content-Type": photo.type }),
        ...(key && { Authorization: `Bearer ${key}` }),
      },
      body: photo ?? (body === undefined ? undefined : JSON.stringify(body)),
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
  /** With the organiser's key: for someone who cannot answer themselves */
  answer: (code: string, body: ReponseInput, key?: string) =>
    call<{ participant: Keys; sortie: SortiePublique }>("POST", `/${code}/reponses`, { body, key }),
  whoHolds: (code: string, key: string) => call<{ id: string; sortie: SortiePublique }>("GET", `/${code}/reponses`, { key }),
  renewKey: (code: string, id: string, key: string) => call<Keys>("POST", `/${code}/reponses/${id}/cle`, { key }),
  change: (code: string, { id, cle }: Keys, body: Modification) =>
    call<SortiePublique>("PATCH", `/${code}/reponses/${id}`, { body, key: cle }),
  write: (code: string, { id, cle }: Keys, texte: string) =>
    call<SortiePublique>("POST", `/${code}/messages`, { body: { auteur: id, texte }, key: cle }),
  unwrite: (code: string, id: string, key: string) => call<SortiePublique>("DELETE", `/${code}/messages/${id}`, { key }),
  bring: (code: string, { id, cle }: Keys, nom: string, jApporte: boolean) =>
    call<SortiePublique>("POST", `/${code}/apports`, { body: { auteur: id, nom, jApporte }, key: cle }),
  take: (code: string, { id, cle }: Keys, apport: string, jApporte: boolean) =>
    call<SortiePublique>("PATCH", `/${code}/apports/${apport}`, { body: { auteur: id, jApporte }, key: cle }),
  unbring: (code: string, apport: string, key: string) =>
    call<SortiePublique>("DELETE", `/${code}/apports/${apport}`, { key }),
  /** The photo is read, never kept: what comes back is a proposal to check. */
  scan: (code: string, { id, cle }: Keys, photo: Blob) =>
    call<Ticket>("POST", `/${code}/ticket?auteur=${id}`, { photo, key: cle }),
  spend: (code: string, { id, cle }: Keys, depense: DepenseInput) =>
    call<SortiePublique>("POST", `/${code}/depenses`, { body: { auteur: id, ...depense }, key: cle }),
  /** Who shares an expense already written */
  shareSpend: (code: string, depense: string, key: string, pour: string[]) =>
    call<SortiePublique>("PATCH", `/${code}/depenses/${depense}`, { body: { pour }, key }),
  payBack: (code: string, key: string, refund: Remboursement) =>
    call<SortiePublique>("POST", `/${code}/remboursements`, { body: refund, key }),
  unspend: (code: string, depense: string, key: string) =>
    call<SortiePublique>("DELETE", `/${code}/depenses/${depense}`, { key }),
  withdraw: (code: string, id: string, key: string) => call<SortiePublique>("DELETE", `/${code}/reponses/${id}`, { key }),
};
