import type { Metadata } from "next";
import { Cormorant_Garamond, IBM_Plex_Mono, Inter } from "next/font/google";

import { UrlaachApp } from "@/openhiggsfield/urlaach-app";

import "@/openhiggsfield/openhiggsfield.css";
import "@/openhiggsfield/urlaach-studio.css";
import "@/openhiggsfield/theme-monograph.css";
import "@/openhiggsfield/theme-kling.css";

const inter = Inter({
  subsets: ["latin", "cyrillic", "cyrillic-ext"],
  variable: "--font-ohf-inter",
  display: "swap",
});

const cormorant = Cormorant_Garamond({
  subsets: ["latin", "cyrillic", "cyrillic-ext"],
  weight: ["400", "500", "600", "700"],
  variable: "--font-cm-display",
  display: "swap",
});

const plexMono = IBM_Plex_Mono({
  subsets: ["latin", "cyrillic", "cyrillic-ext"],
  weight: ["400", "500", "600"],
  variable: "--font-cm-mono",
  display: "swap",
});

export const metadata: Metadata = {
  alternates: { canonical: "/" },
};

export default function UrlaachStudioPage() {
  return (
    <UrlaachApp
      fontClassName={`${inter.variable} ${cormorant.variable} ${plexMono.variable}`}
    />
  );
}
