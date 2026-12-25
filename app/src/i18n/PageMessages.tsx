import { NextIntlClientProvider } from "next-intl";
import { getMessages } from "next-intl/server";
import type { ReactNode } from "react";
import { EVERYWHERE, pick, type Section } from "./client-messages";

interface PageMessagesProps {
  /** Texts of messages/*.json its components ask for in the browser, beside those of every page. */
  readonly names: readonly Section[];
  readonly children: ReactNode;
}

/** A provider replaces the one above it: the texts of every page are given again, by reference. */
export async function PageMessages({ names, children }: PageMessagesProps) {
  return (
    <NextIntlClientProvider messages={pick(await getMessages(), [...EVERYWHERE, ...names])}>
      {children}
    </NextIntlClientProvider>
  );
}
