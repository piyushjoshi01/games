import type { Metadata, Viewport } from "next";
import { Chakra_Petch, Geist, Geist_Mono } from "next/font/google";
import "./globals.css";
import { ClickSounds } from "@/components/ui";
import { OG_BASE, SITE_NAME, SITE_URL } from "@/lib/site";

const geistSans = Geist({ variable: "--font-geist-sans", subsets: ["latin"] });
const geistMono = Geist_Mono({ variable: "--font-geist-mono", subsets: ["latin"] });
const display = Chakra_Petch({ variable: "--font-display-face", subsets: ["latin"], weight: ["500", "600", "700"] });

const description = "Free two-player online games for long-distance couples and friends: word ladder, cards and a how-well-do-you-know-me quiz. No download.";

export const metadata: Metadata = {
  metadataBase: new URL(SITE_URL),
  title: { default: "Closer – online games for two, for long-distance couples & friends", template: "%s | Closer" },
  description,
  applicationName: SITE_NAME,
  openGraph: { ...OG_BASE, title: "Closer – online games for two", description },
  twitter: { card: "summary_large_image" },
  // proves ownership to Google Search Console; removing it un-verifies the site
  verification: { google: "cLt9kqbQxgm3sr1XoNd6xPmGIbs48p8RhopqusutwH0" },
};
export const viewport: Viewport = { width: "device-width", initialScale: 1, themeColor: "#0b1020" };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className={`${geistSans.variable} ${geistMono.variable} ${display.variable} h-full antialiased`}>
      <body className="min-h-full flex flex-col">
        <ClickSounds />
        {children}
      </body>
    </html>
  );
}
