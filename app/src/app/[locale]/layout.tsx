import type { Metadata } from "next";
import { NextIntlClientProvider, hasLocale } from "next-intl";
import { getTranslations } from "next-intl/server";
import { notFound } from "next/navigation";
import { NuqsAdapter } from "nuqs/adapters/next/app";
import { routing } from "@/i18n/routing";
import { Header } from "@/components/layout/Header";
import { Footer } from "@/components/layout/Footer";
import { BottomNav } from "@/components/layout/BottomNav";
import { ChatPanel } from "@/components/chat/ChatPanel";
import { ChatProvider } from "@/components/chat/ChatProvider";
import { ThemeSync } from "@/components/layout/ThemeSync";
import { ServiceWorkerRegister } from "@/components/shared/ServiceWorkerRegister";
import { InstallPrompt } from "@/components/pwa/InstallPrompt";
// Sofia Sans (OFL) ships with the site: the build does not depend on Google Fonts.
import "@fontsource-variable/sofia-sans";
import "@fontsource-variable/sofia-sans-condensed";
import "../globals.css";

const THEME_SCRIPT = `try{if(localStorage.getItem("lng-theme")==="dark")document.documentElement.classList.add("dark")}catch{}`;

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("meta");
  return {
    title: t("title"),
    description: t("description"),
    metadataBase: new URL("https://lyon-inky.vercel.app"),
    openGraph: { type: "website", images: [{ url: "/partage.jpg", width: 1200, height: 630 }] },
    twitter: { card: "summary_large_image" },
  };
}

export default async function LocaleLayout({
  children,
  params,
}: {
  children: React.ReactNode;
  params: Promise<{ locale: string }>;
}) {
  const { locale } = await params;

  if (!hasLocale(routing.locales, locale)) {
    notFound();
  }

  // The names of the lists by kind are only read on the server.
  const messages = { ...(await import(`../../../messages/${locale}.json`)).default, listing: undefined };
  const t = await getTranslations("common");

  return (
    <html lang={locale} suppressHydrationWarning>
      <head>
        <link rel="manifest" href="/manifest.json" />
        <meta name="theme-color" content="#EDEFEE" />
        {/* Before the first paint, so that a saved night theme does not flash white */}
        <script dangerouslySetInnerHTML={{ __html: THEME_SCRIPT }} />
        <meta name="mobile-web-app-capable" content="yes" />
        <meta name="apple-mobile-web-app-status-bar-style" content="default" />
        <meta name="apple-mobile-web-app-title" content="LyonNight" />
        <link rel="apple-touch-icon" href="/icons/icon-180.png" />
      </head>
      <body
        className="font-sans antialiased bg-background text-foreground"
      >
        <NextIntlClientProvider locale={locale} messages={messages}>
          <NuqsAdapter>
          <ChatProvider>
            <ThemeSync />
            <a
              href="#main-content"
              className="sr-only focus:not-sr-only focus:fixed focus:top-4 focus:left-4 focus:z-[9999] focus:rounded focus:bg-primary focus:px-4 focus:py-2 focus:text-primary-foreground"
            >
              {t("skip_to_content")}
            </a>
            <Header />
            <main id="main-content" className="min-h-screen pb-16 md:pb-0">{children}</main>
            <Footer />
            <BottomNav />
            <ChatPanel />
            <ServiceWorkerRegister />
            <InstallPrompt />
          </ChatProvider>
          </NuqsAdapter>
        </NextIntlClientProvider>
      </body>
    </html>
  );
}
