import type { Metadata } from "next";
import { KhatamPlanner } from "@/components/ramadan/KhatamPlanner";

export const metadata: Metadata = {
  title: "Ramadan Khatam Planner — Daily & Per-Prayer Quran Schedule",
  description:
    "Plan 1, 2, or 3 Quran Khatams across Ramadan with daily or 5-prayer breakdowns, Juz labels, catch-up pacing, and direct Mushaf reader links.",
  alternates: { canonical: "/ramadan/khatam" },
  openGraph: {
    title: "Ramadan Khatam Planner | Aayah Studio",
    description:
      "Divide the 604-page Madani Mushaf across Ramadan by day or by each of the 5 daily prayers.",
    url: "/ramadan/khatam",
    type: "website",
  },
};

export default function RamadanKhatamPage() {
  return <KhatamPlanner />;
}
