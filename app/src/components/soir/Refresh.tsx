"use client";

import { useEffect } from "react";
import { useRouter } from "@/i18n/navigation";

const FIVE_MINUTES = 5 * 60_000;

/** A page about "now" left open in a tab asks for a new one every five minutes, and when it is looked at again. */
export function Refresh() {
  const router = useRouter();
  useEffect(() => {
    let last = Date.now();
    const check = () => {
      if (document.visibilityState !== "visible" || Date.now() - last < FIVE_MINUTES) return;
      last = Date.now();
      router.refresh();
    };
    const timer = setInterval(check, 30_000);
    document.addEventListener("visibilitychange", check);
    return () => {
      clearInterval(timer);
      document.removeEventListener("visibilitychange", check);
    };
  }, [router]);
  return null;
}
