import type { PlacePhoto } from "@/types/guide";
import type { Coordonnees } from "@/types";
import type { Closures } from "./closures";

export const DURATIONS = { jour: 1, weekend: 2, trois: 3, semaine: 7 } as const;
export type Duration = keyof typeof DURATIONS;

/** What a place is about; the last two wishes are conditions put on every place. */
export const THEMES = ["manger", "culture", "patrimoine", "vues", "sport", "fetes"] as const;
export type Theme = (typeof THEMES)[number];
export const WISHES = [...THEMES, "gratuit", "pluie"] as const;
export type Wish = (typeof WISHES)[number];

export const PACES = ["doux", "normal", "dense"] as const;
export type Pace = (typeof PACES)[number];

export interface Choices {
  readonly duration: Duration;
  readonly wishes: readonly Wish[];
  readonly pace: Pace;
  readonly student: boolean;
  /** First day, "2027-05-14". */
  readonly date: string | null;
  readonly start: string | null;
  /** Another trip for the same choices: 0, 1, 2… */
  readonly variant: number;
}

export type Role = "visit" | "meal" | "bar";

export interface Source {
  readonly nom: string;
  readonly url: string;
  readonly date: string | null;
}

/** A place as the generator and the page need it, texts already in the reader's language. */
export interface Place {
  readonly id: string;
  /** Four characters, for the address of a trip. */
  readonly code: string;
  readonly nom: string;
  readonly slug: string;
  readonly photo?: PlacePhoto;
  /** What it can be in a day: a covered market is a visit or a meal. */
  readonly roles: readonly Role[];
  /** Main theme first. */
  readonly themes: readonly Theme[];
  readonly genre: string;
  readonly coordonnees: Coordonnees;
  readonly adresse: string | null;
  readonly arrondissement: string | null;
  /** 1 to 3 for the selection of the guide, 4 for the addresses that complete it. */
  readonly priority: 1 | 2 | 3 | 4;
  readonly minutes: number;
  /** False when the length of the visit is ours, not a source's. */
  readonly minutesKnown: boolean;
  readonly moments: readonly Moment[];
  readonly interior: boolean | null;
  /** [start, end] in minutes since Monday midnight; null when no source gives them. */
  readonly hours: readonly (readonly [number, number])[] | null;
  readonly hoursText: string | null;
  /** The hours above have to be confirmed with the place. */
  readonly disputed?: boolean;
  readonly closed: Closures;
  /** The sentence of the source, in French. */
  readonly closures: string | null;
  readonly season: string | null;
  /** Months it runs, 1 to 12; null all year or unknown. */
  readonly months: readonly number[] | null;
  readonly free: boolean | null;
  readonly price: number | null;
  readonly studentPrice: number | null;
  readonly priceNote: string | null;
  readonly priceRange: readonly [number, number] | null;
  readonly booking: string | null;
  readonly transport: string | null;
  readonly why: string | null;
  readonly tip: string | null;
  readonly website: string | null;
  /** Funicular lines that climb to the place, with the works that stop them. */
  readonly funicular: readonly Funicular[];
  /** False for what the generator does not choose by itself: festivals, outings beyond the city. */
  readonly auto: boolean;
  readonly sources: readonly Source[];
}

export interface Funicular {
  readonly line: string;
  /** Days without trains, both included; replacement buses run. */
  readonly works: { readonly from: string; readonly to: string } | null;
}

export const MOMENTS = ["matin", "midi", "apres-midi", "coucher", "soir", "nuit"] as const;
export type Moment = (typeof MOMENTS)[number];

/** A stop as the visitor holds it: everything else is worked out from the order. */
export interface Stop {
  readonly id: string;
  readonly locked: boolean;
}

export type Issue =
  | "closed" // closed at that time, by the hours we know
  | "short" // closes before the end of the visit
  | "unknown" // no source gives its hours
  | "some-days" // no date: closed at that time on some days of the week
  | "disputed" // two sources give other hours, or its own site does
  | "holiday" // public holiday: the usual hours may not apply
  | "dark" // outdoors, after sunset
  | "works" // the funicular that climbs there is stopped that day
  | "season"; // outside the months it runs

export interface Leg {
  /** Estimated length on foot, in metres. */
  readonly meters: number;
  readonly minutes: number;
  readonly mode: "walk" | "transit";
  readonly climb: boolean;
}

export type Meal = "lunch" | "dinner";

/** A stop placed on the clock. Times are minutes since midnight of the day, beyond 1440 after midnight. */
export interface TimedStop {
  readonly place: Place;
  readonly leg: Leg | null;
  readonly arrive: number;
  readonly start: number;
  readonly end: number;
  readonly meal: Meal | null;
  readonly issues: readonly Issue[];
}

export interface DayContext {
  /** 0 = Monday; null when the trip has no date. */
  readonly weekday: number | null;
  readonly date: string | null;
  readonly startsAt: number;
  readonly from: Coordonnees | null;
  readonly sunset: number;
  readonly holiday: boolean;
}
