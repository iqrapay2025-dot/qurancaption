import type { TourDefinition } from "../types";

export const todayTour: TourDefinition = {
  id: "today",
  name: "Daily Routine Tour",
  description:
    "Explore your daily check-in, 7-day consistency streak, time-of-day Adhkar, Hifz snapshot, Daily Ayah reflection, and Friday Surah Al-Kahf reminders.",
  route: "/today",
  steps: [
    {
      id: "today-intro",
      title: "Your Daily Routine Hub",
      body: "A single calm dashboard bringing together your Daily Ayah reflection, Quran reading, time-of-day Adhkar, and Hifz revision for the day.",
    },
    {
      id: "today-streak",
      target: '[data-tour="today-streak"]',
      title: "Daily Check-in & 7-Day Streak",
      body: "Track your 4 daily worship habits and build consistency across a 7-day rolling streak stored privately on your device.",
      side: "left",
      align: "center",
    },
    {
      id: "today-adhkar",
      target: '[data-tour="today-adhkar"]',
      title: "Time-of-Day Adhkar",
      body: "Automatically highlights Morning, After-Salah, Evening, or Sleep Adhkar based on your local time, with one-tap access to counters.",
      side: "top",
      align: "center",
    },
    {
      id: "today-planner",
      target: '[data-tour="today-planner"]',
      title: "Hifz & Revision Snapshot",
      body: "See today's Sabaq, Sabqi, and Manzil counts at a glance and jump straight into your Madani Mushaf memorization schedule.",
      side: "top",
      align: "center",
    },
    {
      id: "today-ayah",
      target: '[data-tour="today-ayah"]',
      title: "Daily Ayah Reflection & Studio",
      body: "Read and listen to today's Ayah, mark it reflected for your daily check-in, or open it directly in Caption Studio to create a reel.",
      side: "top",
      align: "center",
    },
    {
      id: "today-friday-email",
      target: '[data-tour="today-friday-email"]',
      title: "Friday Surah Al-Kahf Reminder",
      body: "Opt in for a gentle weekly Friday email with direct Surah Al-Kahf links and an Ayah of the Day so you never miss the Jumu'ah Sunnah.",
      side: "top",
      align: "center",
    },
  ],
};
