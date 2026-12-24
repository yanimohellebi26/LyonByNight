import type { Source } from "../types";
import { associations } from "./associations";
import { aaaLyon, aldil, asvel, lyonTechHub } from "./calendriers";
import { crous } from "./crous";
import { lyonFr } from "./lyon-fr";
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
 */
export const SOURCES: readonly Source[] = [
  crous,
  associations,
  aldil,
  asvel,
  aaaLyon,
  ...villeurbanne,
  lyonTechHub,
  lyonFr,
  visiterLyon,
];
