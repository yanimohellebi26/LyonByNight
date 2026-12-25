import type { Metadata } from "next";
import { KindListing, kindMetadata, pageOf } from "@/components/guide/KindListing";
import type { SearchParams } from "@/lib/guide/answer";

interface PageProps {
  readonly params: Promise<{ genre: string }>;
  readonly searchParams: SearchParams;
}

const asked = async ({ params, searchParams }: PageProps) => ({
  genre: (await params).genre,
  zone: null,
  page: pageOf((await searchParams).page),
});

export const generateMetadata = async (props: PageProps): Promise<Metadata> => kindMetadata(await asked(props));

export default async function KindPage(props: PageProps) {
  return <KindListing {...await asked(props)} />;
}
