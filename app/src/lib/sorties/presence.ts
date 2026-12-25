import { parisToday } from "@/lib/calendar/paris";
import { decided, type ParticipantPublic, type SortiePublique, type Votes } from "./types";

type Days = Pick<SortiePublique, "dates" | "dateRetenue" | "lieux" | "lieuRetenu">;

/**
 * A "yes" that does not hold for the settled day: the person had not picked it.
 * `votes` are those stored, with the days since taken away. Outings with one
 * day from the start may hold no vote at all: their "yes" was for that day.
 */
export function mustReconfirm({ reponse, votes }: Pick<ParticipantPublic, "reponse"> & { votes: Votes }, sortie: Days): boolean {
  const { date } = decided(sortie);
  if (reponse !== "oui" || !date || votes.dates.includes(date)) return false;
  return sortie.dateRetenue !== null || votes.dates.length > 0;
}

/** Those who come: a "yes" that holds for the settled day, if there is one. */
export const presents = <T extends Pick<ParticipantPublic, "reponse" | "aReconfirmer">>(participants: readonly T[]): T[] =>
  participants.filter((p) => p.reponse === "oui" && !p.aReconfirmer);

/** An evening goes on past midnight: it is over at six the next morning. */
const NIGHT_MS = 6 * 3_600_000;

export const isOver = (sortie: Pick<SortiePublique, "dates" | "dateRetenue">, now = Date.now()): boolean =>
  (sortie.dateRetenue ?? [...sortie.dates].sort().at(-1)!) < parisToday(new Date(now - NIGHT_MS));

