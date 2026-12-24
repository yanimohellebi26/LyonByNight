import type { Source } from "../types";
import { associations } from "./associations";
import { aaaLyon, aldil, asvel, lyonTechHub } from "./calendriers";
import { crous } from "./crous";
import { lyonFr } from "./lyon-fr";
import { clefDeVoute, paddysCorner, petitSalon, rayonne } from "./soirees";
import { villeurbanne } from "./villeurbanne";
import { visiterLyon } from "./visiter-lyon";

/**
 * In order of trust: when two sources announce the same event, the first keeps
 * its title, time and link. The organisers come before those who relay them.
 *
 * Left out on purpose, because their terms ask for an agreement or could not be
 * read: Eventbrite, Erasmus Place, universities and schools, musée des
 * Confluences, macLYON, Le Petit Bulletin, ESN CosmoLyon (its dates come from
 * data/associations.json, checked by hand), MJC Jean Macé, Toï Toï le Zinc.
 * Same for the nights out: Shotgun, Le Sucre, Le Transbordeur, Ninkasi, Marché
 * Gare, Groom, Le Périscope, Hot Club, Halle Tony-Garnier, L'Épicerie Moderne,
 * La Barge, Livestation, À Thou Bout d'Chant and Le Sonic forbid it in their
 * terms or in robots.txt.
 */
export const SOURCES: readonly Source[] = [
  crous,
  associations,
  aldil,
  asvel,
  aaaLyon,
  petitSalon,
  rayonne,
  clefDeVoute,
  paddysCorner,
  ...villeurbanne,
  lyonTechHub,
  lyonFr,
  visiterLyon,
];
