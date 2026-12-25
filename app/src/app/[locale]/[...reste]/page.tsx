import { notFound } from "next/navigation";

/** An address the site does not have: its own "not found" page, in the language of the address. */
export default function UnknownPage() {
  notFound();
}
