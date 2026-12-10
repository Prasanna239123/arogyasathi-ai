import type { Metadata, Viewport } from "next";
import type { ReactNode } from "react";
import { Inter, Noto_Sans_Telugu, Noto_Sans_Devanagari } from "next/font/google";
import "./globals.css";
import { LanguageProvider } from "@/i18n";

const inter = Inter({
  subsets: ["latin"],
  variable: "--font-inter",
  display: "swap",
});

const notoTelugu = Noto_Sans_Telugu({
  subsets: ["telugu"],
  weight: ["400", "500", "600", "700"],
  variable: "--font-telugu",
  display: "swap",
});

const notoDevanagari = Noto_Sans_Devanagari({
  subsets: ["devanagari"],
  weight: ["400", "500", "600", "700"],
  variable: "--font-devanagari",
  display: "swap",
});

export const metadata: Metadata = {
  title: "ArogyaSathi AI — Frontline Health-Worker Companion",
  description:
    "When the Network Fails, Healthcare Support Doesn't. Offline-first multilingual (English, Telugu, Hindi) AI companion for frontline health workers. Hackathon synthetic demo.",
  manifest: "/manifest.json",
  icons: {
    icon: "/icons/arogyasathi-icon.svg",
    apple: "/icons/arogyasathi-icon.svg",
  },
};

export const viewport: Viewport = {
  themeColor: "#064E3B",
  width: "device-width",
  initialScale: 1,
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html
      lang="en"
      className={`${inter.variable} ${notoTelugu.variable} ${notoDevanagari.variable}`}
    >
      <body className="bg-slate-50 text-slate-900 antialiased font-sans">
        <LanguageProvider>{children}</LanguageProvider>
      </body>
    </html>
  );
}
