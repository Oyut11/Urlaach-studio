import type { Metadata } from "next";
import { Inter } from "next/font/google";

import { UrlaachApp } from "@/openhiggsfield/urlaach-app";

import "@/openhiggsfield/openhiggsfield.css";
import "@/openhiggsfield/urlaach-studio.css";

const inter = Inter({
  subsets: ["latin", "cyrillic", "cyrillic-ext"],
  variable: "--font-ohf-inter",
  display: "swap",
});

export const metadata: Metadata = {
  alternates: { canonical: "/" },
};

export default function UrlaachStudioPage() {
  return <UrlaachApp fontClassName={inter.variable} />;
}
