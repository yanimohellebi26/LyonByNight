import type { ComponentProps } from "react";

/** Square icon button of the header. */
export function HeaderButton({ className = "", ...props }: ComponentProps<"button">) {
  return (
    <button
      type="button"
      className={`grid size-10 shrink-0 place-items-center rounded-sm hover:bg-secondary ${className}`}
      {...props}
    />
  );
}
