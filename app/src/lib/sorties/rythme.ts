/** Short enough for a discussion. */
const LIVELY_MS = 10_000;
/** Once nothing has moved for a while: a page left open costs three times less. */
const QUIET_MS = 30_000;
const QUIET_AFTER_MS = 2 * 60_000;

/** How long to wait before reading the outing again, from the time of the last change seen. */
export const nextReading = (lastChange: number, now = Date.now()): number =>
  now - lastChange < QUIET_AFTER_MS ? LIVELY_MS : QUIET_MS;
