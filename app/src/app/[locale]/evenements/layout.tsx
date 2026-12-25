import type { ReactNode } from "react";
import { NuqsAdapter } from "nuqs/adapters/next/app";
import { PageMessages } from "@/i18n/PageMessages";

export default function Layout({ children }: { readonly children: ReactNode }) {
  return (
    <PageMessages names={["events", "agenda", "calendar", "propose_event"]}>
      <NuqsAdapter>{children}</NuqsAdapter>
    </PageMessages>
  );
}
