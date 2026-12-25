import type { Metadata } from "next";
import { ArrowLeft } from "lucide-react";
import { getLocale } from "next-intl/server";
import { Link } from "@/i18n/navigation";
import { canonical } from "@/lib/seo";
import { MentionsEn } from "./en";
import { MentionsFr } from "./fr";

const TEXTS = {
  fr: {
    home: "Accueil",
    title: "Mentions légales",
    description: "Mentions légales, données personnelles et stockage local du Lyon Night Guide.",
    updated: "Dernière mise à jour : décembre 2026",
  },
  en: {
    home: "Home",
    title: "Legal notice",
    description: "Legal notice, personal data and local storage of Lyon Night Guide.",
    updated: "Last updated: December 2026",
  },
} as const;

const language = async () => ((await getLocale()) === "en" ? "en" : "fr");

export async function generateMetadata(): Promise<Metadata> {
  const { title, description } = TEXTS[await language()];
  return { title: `${title}, Lyon Night Guide`, description, ...canonical(await language(), "/mentions-legales") };
}

export default async function LegalPage() {
  const lang = await language();
  const t = TEXTS[lang];
  return (
    <div className="mx-auto max-w-3xl px-4 pb-24 pt-8 md:pt-10">
      <Link href="/" className="mb-6 flex min-h-9 items-center gap-1.5 underline underline-offset-4 hover:no-underline">
        <ArrowLeft className="h-4 w-4" />
        {t.home}
      </Link>

      <h1 className="mb-8 text-5xl md:text-6xl">{t.title}</h1>

      <div className="space-y-9 text-lg leading-relaxed">
        {lang === "en" ? <MentionsEn /> : <MentionsFr />}
        <p className="border-t pt-4 text-base text-muted-foreground">{t.updated}</p>
      </div>
    </div>
  );
}
