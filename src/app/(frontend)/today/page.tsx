import type { Metadata } from "next";
import { TodayHub } from "@/components/today/TodayHub";

export const metadata: Metadata = {
  title: "Today — Daily Quran & Adhkar Routine",
  description:
    "Your daily check-in for Ayah of the Day, Continue Reading, Morning & Evening Adhkar, Hifz revision, and Friday Surah Al-Kahf.",
  alternates: { canonical: "/today" },
};

export default function TodayPage() {
  return <TodayHub />;
}
