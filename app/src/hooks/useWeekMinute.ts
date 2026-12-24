"use client";

import { useSyncExternalStore } from "react";
import { isEve, isHoliday, lyonDate, weekMinute } from "@/lib/guide/hours";

export interface LyonClock {
  /** Minutes since Monday 00:00 in Lyon */
  readonly minute: number;
  /** YYYY-MM-DD in Lyon */
  readonly date: string;
  /** A public holiday: the usual hours may not hold. */
  readonly holiday: boolean;
  /** Christmas Eve or New Year's Eve, from six in the morning. */
  readonly eve: boolean;
}

/* One clock for the page, however many rows read it. */
let current: LyonClock | null = null;
let timer: ReturnType<typeof setInterval> | undefined;
const listeners = new Set<() => void>();

const at = (minute: number): LyonClock => {
  const date = lyonDate();
  return { minute, date, holiday: isHoliday(date), eve: isEve(date) && minute % 1440 >= 360 };
};

const tick = () => {
  const minute = weekMinute();
  if (current?.minute === minute) return;
  current = at(minute);
  listeners.forEach((notify) => notify());
};

function subscribe(notify: () => void) {
  if (listeners.size === 0) timer = setInterval(tick, 15_000);
  listeners.add(notify);
  return () => {
    listeners.delete(notify);
    if (listeners.size === 0) clearInterval(timer);
  };
}

const read = () => {
  return (current ??= at(weekMinute()));
};

/** The time in Lyon, minute by minute; null on the server, which does not share the visitor's clock. */
export const useWeekMinute = (): LyonClock | null => useSyncExternalStore(subscribe, read, () => null);
