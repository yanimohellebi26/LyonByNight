/** Shared by the outing pages: fields of 48 px, one look for what is chosen. */
export const FIELD =
  "scroll-my-24 min-h-12 w-full rounded-sm border border-input bg-card px-3 text-lg placeholder:text-muted-foreground aria-invalid:border-2 aria-invalid:border-destructive";
export const LABEL = "mb-2 block text-lg font-semibold";
export const CHOSEN = "border-signal bg-signal text-signal-foreground";
export const UNCHOSEN = "border-input hover:bg-secondary";
export const LINK =
  "inline-flex min-h-11 items-center text-left font-semibold underline decoration-signal decoration-[3px] underline-offset-4 hover:decoration-primary";
/** Links that look like the large buttons: buttonVariants cannot be called from a server page. */
const ACTION = "inline-flex min-h-12 items-center justify-center gap-2 rounded-sm px-6 text-lg font-semibold transition-colors";
export const ACTION_MAIN = `${ACTION} bg-primary text-primary-foreground hover:bg-primary/80`;
export const ACTION_SECOND = `${ACTION} border border-input hover:bg-secondary`;
/** Page columns, aligned on the header whatever the width. */
export const LEFT_EDGE = "px-4 md:px-8 lg:pl-[max(2rem,calc((100vw-84rem)/2+2rem))] lg:pr-10";
