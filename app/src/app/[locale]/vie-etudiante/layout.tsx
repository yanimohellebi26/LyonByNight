import type { ReactNode } from "react";
import { NuqsAdapter } from "nuqs/adapters/next/app";
import { PageMessages } from "@/i18n/PageMessages";

export default function Layout({ children }: { readonly children: ReactNode }) {
  return (
    <PageMessages names={["student_life"]}>
      <NuqsAdapter>{children}</NuqsAdapter>
    </PageMessages>
  );
}
