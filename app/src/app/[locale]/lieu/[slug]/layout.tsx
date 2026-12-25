import type { ReactNode } from "react";
import { PageMessages } from "@/i18n/PageMessages";

export default function Layout({ children }: { readonly children: ReactNode }) {
  return <PageMessages names={["events", "agenda", "calendar", "lieu", "transport"]}>{children}</PageMessages>;
}
