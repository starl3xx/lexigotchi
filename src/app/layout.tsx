import type { Metadata, Viewport } from "next";
import "./globals.css";
import "@/styles/icon-motion.css";
import "@/styles/wordmark-motion.css";
import { SITE_CARD_IMAGE } from "@/lib/site";
import { SITE_URL } from "@/lib/site";
import { THEME_INIT_SCRIPT } from "@/lib/themeInit";
import { RefCapture } from "@/components/RefCapture";

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  // Required for env(safe-area-inset-*) padding in BottomNav and Sheet footers on iOS Safari / standalone PWA.
  viewportFit: "cover",
};

export const metadata: Metadata = {
  metadataBase: new URL(SITE_URL),
  // The messaging guide's title and share description (docs/messaging.md, decisions.md #24).
  title: "Lexigotchi: a word-pet game on Base",
  description: "Collect letters, raise them, and spell words only you can own.",
  // Tab icon + Home Screen icon. There was no favicon at all (every page load 404'd /favicon.ico).
  icons: { icon: "/icon-192.png", apple: "/icon-192.png" },
  // iPhone/iPad: a Home Screen launch opens full-screen, which is where iOS allows browser push.
  appleWebApp: { capable: true, title: "Lexigotchi", statusBarStyle: "default" },
  openGraph: {
    type: "website",
    locale: "en_US",
    title: "Lexigotchi: a word-pet game on Base",
    description: "Collect letters, raise them, and spell words only you can own.",
    url: SITE_URL,
    siteName: "Lexigotchi",
    // The game's own link picture, by the address that names its look (lib/site SITE_CARD_LOOK): the
    // 1200×800 PNG the mini-app embed uses too (og:image must be PNG/JPG).
    images: [SITE_CARD_IMAGE],
  },
  twitter: { card: "summary_large_image", site: "@lexigotchi", creator: "@lexigotchi" },
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className="motion-safe:scroll-smooth" suppressHydrationWarning>
      <head>
        <link rel="preload" href="/fonts/soehne-buch.woff2" as="font" type="font/woff2" crossOrigin="anonymous" />
        <link rel="preload" href="/fonts/soehne-kraftig.woff2" as="font" type="font/woff2" crossOrigin="anonymous" />
        <link rel="preload" href="/fonts/soehne-fett.woff2" as="font" type="font/woff2" crossOrigin="anonymous" />
        <script dangerouslySetInnerHTML={{ __html: THEME_INIT_SCRIPT }} />
      </head>
      <body className="font-body min-h-screen min-h-[100dvh]">
        <RefCapture />
        {children}
      </body>
    </html>
  );
}
