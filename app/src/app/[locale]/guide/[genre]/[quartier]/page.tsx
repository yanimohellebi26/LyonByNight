import type { Metadata } from "next";
import { KindListing, kindMetadata, pageOf } from "@/components/guide/KindListing";
import type { SearchParams } from "@/lib/guide/answer";

interface PageProps {
  readonly params: Promise<{ genre: string; quartier: string }>;
  readonly searchParams: SearchParams;
}

const asked = async ({ params, searchParams }: PageProps) => {
  const { genre, quartier } = await params;
  return { genre, zone: quartier, page: pageOf((await searchParams).page) };
};

export const generateMetadata = async (props: PageProps): Promise<Metadata> => kindMetadata(await asked(props));

export default async function KindInDistrictPage(props: PageProps) {
  return <KindListing {...await asked(props)} />;
}
