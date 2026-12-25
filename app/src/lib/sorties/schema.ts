import { z } from "zod";
import { isDay } from "@/lib/calendar/paris";
import { hasRefusedLink, shortenMaps } from "./liens";
import { cleanLine, cleanText, hasContact, hasLink } from "./texte";
import { FORMULES, LIMITS, REPONSES } from "./types";

const noLink = (text: string) => !hasLink(text);
/** A message or a note: a few sites pass (liens.ts). A name, a title or a place never holds a link: they go in the preview. */
const free = (max: number, min: number) =>
  z
    .string()
    .max(max * 4)
    .transform((text) => shortenMaps(cleanText(text)))
    .pipe(z.string().min(min).max(max).refine((text) => !hasRefusedLink(text), "lien_site"));

const line = (max: number, min = 1) =>
  z.string().max(max * 4).transform(cleanLine).pipe(z.string().min(min).max(max).refine(noLink, "lien"));

export const prenomSchema = line(LIMITS.prenom)
  .refine((s) => !hasContact(s), "contact")
  .refine((s) => /[\p{L}\p{N}\p{Extended_Pictographic}]/u.test(s), "invalide");
const titreSchema = line(LIMITS.titre);
const motSchema = free(LIMITS.mot, 0);

const unique = <T>(list: readonly T[]) => [...new Set(list)];
const day = z.string().refine(isDay, "invalide");
const days = z.array(day).min(1).max(LIMITS.dates).transform((list) => unique(list).sort());
const hour = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/).nullable();

/** A venue of the guide or an event by its id, or a place typed by hand. Never a position: the server knows them. */
const lieuInput = z.union([
  z.strictObject({ ref: z.string().min(1).max(80) }),
  z.strictObject({ nom: line(LIMITS.lieu), adresse: line(LIMITS.adresse, 0).optional() }),
]);
export type LieuInput = z.infer<typeof lieuInput>;
const lieux = z.array(lieuInput).max(LIMITS.lieux);

const voteDates = z.array(day).max(LIMITS.dates).transform(unique);
const voteLieux = z.array(z.string().max(80)).max(LIMITS.lieux).transform(unique);

export const creationSchema = z.strictObject({
  titre: titreSchema,
  mot: motSchema.default(""),
  prenom: prenomSchema,
  heure: hour,
  dates: days,
  lieux,
  evenement: z.string().max(80).nullable().default(null),
  formule: z.enum(FORMULES).nullable().default(null),
});
export type Creation = z.input<typeof creationSchema>;

export const gestionSchema = z
  .strictObject({
    titre: titreSchema,
    mot: motSchema,
    heure: hour,
    dates: days,
    lieux,
    dateRetenue: day.nullable(),
    lieuRetenu: z.string().max(80).nullable(),
    close: z.boolean(),
  })
  .partial();
export type Gestion = z.input<typeof gestionSchema>;

export const reponseSchema = z.strictObject({
  prenom: prenomSchema,
  reponse: z.enum(REPONSES),
  dates: voteDates.default([]),
  lieux: voteLieux.default([]),
});
export type ReponseInput = z.input<typeof reponseSchema>;

export const modificationSchema = z
  .strictObject({ prenom: prenomSchema, reponse: z.enum(REPONSES), dates: voteDates, lieux: voteLieux })
  .partial();
export type Modification = z.input<typeof modificationSchema>;

export const messageSchema = z.strictObject({
  auteur: z.uuid(),
  texte: free(LIMITS.message, 1),
});

export const apportSchema = z.strictObject({
  auteur: z.uuid(),
  nom: line(LIMITS.article),
  /** Whether the person adding it brings it too */
  jApporte: z.boolean().default(false),
});
export const priseSchema = z.strictObject({ auteur: z.uuid(), jApporte: z.boolean() });

const people = z.array(z.uuid()).max(LIMITS.participants);
const centimes = z.int().min(1).max(LIMITS.centimes);
export const depenseSchema = z.strictObject({
  auteur: z.uuid(),
  libelle: line(LIMITS.article),
  centimes,
  /** A discount is a negative line */
  articles: z
    .array(z.strictObject({ nom: line(LIMITS.article), centimes: z.int().min(-LIMITS.centimes).max(LIMITS.centimes) }))
    .max(LIMITS.articles)
    .default([]),
  /** Those who share it; without it, everyone who is coming */
  pour: people.min(1).optional(),
});
export const partSchema = z.strictObject({ pour: people.min(1) });
export const remboursementSchema = z.strictObject({ de: z.uuid(), a: z.uuid(), centimes });
export type DepenseInput = Omit<z.input<typeof depenseSchema>, "auteur">;
