import type { LieuType } from "@/types";

/** Map pin: blue for a bar, blue with a red heart for a club, all red when it is the one looked at. */
export function MapPinShape({ type, active }: { readonly type: LieuType; readonly active?: boolean }) {
  return (
    <svg
      width="28"
      height="36"
      viewBox="-1 -1 30 38"
      aria-hidden="true"
      className={`transition-transform ${active ? "scale-125 fill-signal" : "fill-primary"}`}
      style={{ transformOrigin: "50% 100%" }}
    >
      <path d="M14 0C6.268 0 0 6.268 0 14c0 10.5 14 22 14 22s14-11.5 14-22C28 6.268 21.732 0 14 0z" className="stroke-background" strokeWidth="1.5" />
      <circle cx="14" cy="13" r={type === "club" ? 6 : 4.5} className={type === "club" && !active ? "fill-signal" : "fill-background"} />
    </svg>
  );
}
