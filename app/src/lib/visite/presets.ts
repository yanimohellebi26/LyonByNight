import { DEFAULTS } from "./address";
import type { Choices } from "./types";

/** Ready-made trips: settings for the generator, nothing written in advance. */
export const PRESETS = [
  { id: "premier", choices: { ...DEFAULTS, wishes: ["patrimoine", "vues", "manger"] } },
  { id: "gourmand", choices: { ...DEFAULTS, duration: "weekend", wishes: ["manger", "patrimoine"], pace: "doux" } },
  { id: "gratuit", choices: { ...DEFAULTS, wishes: ["gratuit", "patrimoine", "vues", "culture"], student: true } },
  { id: "pluie", choices: { ...DEFAULTS, wishes: ["pluie", "culture", "manger"] } },
  { id: "sport", choices: { ...DEFAULTS, duration: "weekend", wishes: ["sport", "vues"], pace: "dense" } },
  {
    id: "erasmus",
    choices: { ...DEFAULTS, duration: "semaine", wishes: ["fetes", "culture", "patrimoine", "manger"], student: true },
  },
] as const satisfies readonly { id: string; choices: Choices }[];

export type PresetId = (typeof PRESETS)[number]["id"];
