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

type Shape = "circle" | "square" | "hexagon";

/**
 * Nine marks out of two inks: the drawing says what the place is, and no two
 * share the same shape, ink and fill, so that they differ even when tiny or
 * for someone who does not tell the red from the blue.
 */
const MARKS: Record<Univers, { icon: LucideIcon; shape: Shape; red?: boolean; hollow?: boolean }> = {
  sortir: { icon: Martini, shape: "circle", red: true },
  manger: { icon: Utensils, shape: "circle", red: true, hollow: true },
  culture: { icon: Palette, shape: "square" },
  patrimoine: { icon: Landmark, shape: "square", hollow: true },
  sport: { icon: Dumbbell, shape: "hexagon" },
  nature: { icon: Trees, shape: "hexagon", hollow: true },
  loisirs: { icon: Dices, shape: "circle" },
  etudier: { icon: BookOpen, shape: "circle", hollow: true },
  shopping: { icon: ShoppingBag, shape: "square", red: true, hollow: true },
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
  const { icon: Icon, shape, red, hollow } = MARKS[univers];
  const ink = red ? "stroke-signal" : "stroke-primary";
  const fill = hollow ? "fill-background" : red ? "fill-signal" : "fill-primary";
  const line = hollow
    ? red
      ? "text-signal"
      : "text-primary"
    : red
      ? "text-signal-foreground"
      : "text-primary-foreground";
  const outline = (inset: number) =>
    shape === "circle" ? (
      <circle cx={16} cy={16} r={16 - inset} />
    ) : shape === "square" ? (
      <rect x={inset + 1} y={inset + 1} width={30 - 2 * inset} height={30 - 2 * inset} rx={1.5} />
    ) : (
      <path
        d={[0, 60, 120, 180, 240, 300]
          .map((deg, i) => {
            const a = (deg * Math.PI) / 180;
            const r = 16.5 - inset;
            return `${i ? "L" : "M"}${(16 + r * Math.cos(a)).toFixed(2)} ${(16 + r * Math.sin(a)).toFixed(2)}`;
          })
          .join("")
          .concat("Z")}
        strokeLinejoin="round"
      />
    );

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
      {/* The paper around the mark keeps it readable over streets and water. */}
      <g className="fill-background stroke-background" strokeWidth={4}>
        {outline(2)}
      </g>
      <g className={`${fill} ${ink}`} strokeWidth={2.5}>
        {outline(3)}
      </g>
      {active && (
        <g className="fill-none stroke-foreground" strokeWidth={3}>
          {outline(-1)}
        </g>
      )}
      <Icon x={7.5} y={7.5} width={17} height={17} strokeWidth={2.3} className={line} />
    </svg>
  );
}
