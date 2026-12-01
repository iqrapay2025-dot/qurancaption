import type { Metadata } from "next";
import { RamadanTracker } from "@/components/ramadan/RamadanTracker";

export const metadata: Metadata = {
  title: "Ramadan Daily Tracker — Fasting, Worship & Journal",
  description:
    "Track daily fasting, suhoor, taraweeh, Quran pages, sadaqah, excused days, qada counter, and Last 10 Nights devotions privately on your device.",
  alternates: { canonical: "/ramadan/tracker" },
  openGraph: {
    title: "Ramadan Daily Tracker | Aayah Studio",
    description:
      "Calm privacy-first Ramadan tracker for fasting, Quran reading, taraweeh, sadaqah, and the Last 10 Nights.",
    url: "/ramadan/tracker",
    type: "website",
  },
};

export default function RamadanTrackerPage() {
  return <RamadanTracker />;
}
