/** Codes the pages turn into sentences (messages: sortie.erreurs). */
export const ERREURS = {
  invalide: 400,
  lien: 400,
  lien_site: 400,
  contact: 400,
  date_passee: 400,
  cle: 403,
  introuvable: 404,
  prenom_pris: 409,
  close: 409,
  complet: 409,
  discussion_pleine: 409,
  liste_pleine: 409,
  deja_pris: 409,
  a_paye: 409,
  partage_depense: 409,
  comptes_changes: 409,
  passee: 409,
  ticket_illisible: 422,
  trop_long: 413,
  trop: 429,
  indisponible: 503,
} as const;
export type Erreur = keyof typeof ERREURS;

export class SortieError extends Error {
  constructor(
    readonly code: Erreur,
    readonly retryAfter?: number
  ) {
    super(code);
    this.name = "SortieError";
  }
}
