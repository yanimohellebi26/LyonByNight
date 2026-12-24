import {
  BookOpen,
  Dices,
  Dumbbell,
  Landmark,
  Martini,
  Palette,
  ShoppingBag,
  Trees,
  Utensils,
  type LucideIcon,
} from "lucide-react";
import type { Univers } from "@/types/guide";

/** One colour and one drawing per section: the drawing alone is enough to tell them apart. */
export const UNIVERS_ICONS: Record<Univers, LucideIcon> = {
  sortir: Martini,
  manger: Utensils,
  culture: Palette,
  patrimoine: Landmark,
  sport: Dumbbell,
  nature: Trees,
  loisirs: Dices,
  etudier: BookOpen,
  shopping: ShoppingBag,
};

interface PlaceSymbolProps {
  readonly univers: Univers;
  /** The place looked at: a ring around the mark. */
  readonly active?: boolean;
  readonly className?: string;
  /** Position and size inside another svg. */
  readonly x?: number;
  readonly y?: number;
  readonly size?: number;
}

export function PlaceSymbol({ univers, active = false, className = "", x, y, size }: PlaceSymbolProps) {
  const Icon = UNIVERS_ICONS[univers];

  return (
    <svg
      viewBox="-3 -3 38 38"
      x={x}
      y={y}
      width={size}
      height={size}
      aria-hidden="true"
      className={`block shrink-0 ${className}`}
    >
      {/* The ring keeps the mark readable over streets and water. */}
      {active && <circle cx={16} cy={16} r={18.5} className="fill-foreground" />}
      <circle cx={16} cy={16} r={16.5} className="fill-card" />
      <circle cx={16} cy={16} r={14.5} style={{ fill: `var(--univers-${univers})` }} />
      <Icon x={7.5} y={7.5} width={17} height={17} strokeWidth={2.3} className="text-white" />
    </svg>
  );
}
