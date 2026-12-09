import type { Metadata, Viewport } from "next";
import { Analytics } from "@vercel/analytics/next";
import { SpeedInsights } from "@vercel/speed-insights/next";
import "./styles/tokens.css";
import { SITE_UNDER_MAINTENANCE } from "@/lib/maintenance";
import { MaintenanceNotice } from "./portal-sync/MaintenanceNotice";
import { SiteHeader } from "./SiteHeader";
import { schemeScript } from "@/lib/scheme";
import { dialogScrollbarScript } from "@/lib/dialog-scrollbar";
import { TabIcon } from "./TabIcon";

// The site is the portal-sync app; the earlier section-picker calculator and
// admin panel live on the improved-main and portal branches.
// The card and the icons (the tab's night and day pair, the home-screen ones) are drawn by scripts/brand-assets.mjs;
// rerun it after changing the mark or the palette. TabIcon swaps the tab icon to the day pair while the sun is up.
const OG_IMAGE_ALT =
  "dontbunk. Can I bunk today? Check your safe bunk count in seconds. Beside it, an example result: 79 periods you can bunk.";

export const metadata: Metadata = {
  metadataBase: new URL(process.env.NEXT_PUBLIC_SITE_URL ?? "https://dontbunk.vercel.app"),
  title: "dontbunk — Can I bunk today?",
  description: "Can I bunk today? Check your safe bunk count in seconds.",
  // The link preview (WhatsApp, Telegram, X, …) reads these.
  openGraph: {
    title: "Can I bunk today?",
    description: "Check your safe bunk count in seconds.",
    // Declared dimensions let a scraper lay the large card out on first fetch
    // instead of waiting for the image itself. Next only infers these for the
    // `opengraph-image` file convention, not for a path like this one.
    images: [{ url: "/og-card.png", width: 1200, height: 630, alt: OG_IMAGE_ALT }],
    siteName: "dontbunk",
    type: "website",
  },
  twitter: {
    card: "summary_large_image",
    title: "Can I bunk today?",
    description: "Check your safe bunk count in seconds.",
    images: [{ url: "/og-card.png", width: 1200, height: 630, alt: OG_IMAGE_ALT }],
  },
};

// The browser bar matches the ink header in both schemes.
export const viewport: Viewport = {
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#111111" },
    { media: "(prefers-color-scheme: dark)", color: "#000000" },
  ],
  colorScheme: "light dark",
};

import { Anton, Inter, JetBrains_Mono } from 'next/font/google';

// next/font exposes each face under its own variable; tokens.css maps them onto
// the --font-display / --font-sans / --font-mono theme keys the utilities use.
// Mono is only for small machine facts (the roll number, the stamp), so it isn't preloaded.
const fontDisplay = Anton({ subsets: ['latin'], weight: '400', variable: '--font-anton' });
const fontSans = Inter({ subsets: ['latin'], variable: '--font-inter' });
const fontMono = JetBrains_Mono({ subsets: ['latin'], variable: '--font-jetbrains', preload: false });

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    // The script below sets data-scheme on <html> before React reads it: a picked light or dark, before the first paint.
    <html lang="en-GB" className={`${fontDisplay.variable} ${fontSans.variable} ${fontMono.variable}`} suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: schemeScript }} />
        {/* Keeps a classic scrollbar's width while a dialog holds the page, so the page doesn't move sideways. */}
        <script dangerouslySetInnerHTML={{ __html: dialogScrollbarScript }} />
      </head>
      <body>
        {SITE_UNDER_MAINTENANCE ? (
          <>
            <SiteHeader />
            <MaintenanceNotice reason="planned" />
          </>
        ) : (
          children
        )}
        <TabIcon />
        <Analytics />
        <SpeedInsights />
      </body>
    </html>
  );
}
