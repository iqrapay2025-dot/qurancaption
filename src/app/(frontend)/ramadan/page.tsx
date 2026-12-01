import type { Metadata } from "next";
import { RamadanHub } from "@/components/ramadan/RamadanHub";

export const metadata: Metadata = {
  title: "Ramadan Hub — Suhoor, Iftar & Countdown",
  description:
    "Track Ramadan days, live Suhoor & Iftar times with optional Imsak buffer, moon-sighting offset, and quick links to Quran reading, Mushaf, and Adhkar.",
  alternates: { canonical: "/ramadan" },
  openGraph: {
    title: "Ramadan Hub — Suhoor, Iftar & Countdown | Aayah Studio",
    description:
      "Track Ramadan days, live Suhoor & Iftar countdowns, and daily Quran & Adhkar routines.",
    url: "/ramadan",
    type: "website",
  },
};

export default function RamadanPage() {
  return <RamadanHub />;
}
