import { CalendarDays, Landmark, List, Map, UsersRound } from "lucide-react";

/** The five pages of the header and of the bar at the bottom of a phone. */
export const NAV = [
  { href: "/explorer", key: "explore", icon: List },
  { href: "/carte", key: "map", icon: Map },
  { href: "/evenements", key: "agenda", icon: CalendarDays },
  { href: "/visiter", key: "visit", icon: Landmark },
  { href: "/sortie", key: "outing", icon: UsersRound },
] as const;
