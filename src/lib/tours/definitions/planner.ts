import type { TourDefinition } from "../types";

export const plannerTour: TourDefinition = {
  id: "planner",
  name: "Memorization Planner Tour",
  description: "Master daily Sabaq, recent Sabqi revision, cumulative Manzil cycles, pace forecast dates, and your 604-page progress grid.",
  route: "/planner",
  steps: [
    {
      id: "planner-intro",
      title: "Hifz & Muraja'ah Planner",
      body: "Welcome to your personal Quran memorization dashboard. Organize your daily journey through the traditional three tasks: Sabaq (new lesson), Sabqi (recent revision), and Manzil (long-term cycle).",
    },
    {
      id: "planner-sabaq",
      target: '[data-tour="planner-sabaq"]',
      title: "1. Sabaq (New Lesson)",
      body: "Your daily portion to memorize. Tap headphones to open Practice Mode (repeat verses 3–20x with audio and hide Arabic text for self-testing), open the exact Mushaf page, or mark today's lesson done.",
      side: "bottom",
      align: "center",
    },
    {
      id: "planner-sabqi",
      target: '[data-tour="planner-sabqi"]',
      title: "2. Sabqi (Recent Revision)",
      body: "Revisit lessons learned over your recent Sabqi window to lock them into memory. Rate each portion Strong, Okay, or Weak to adapt your spaced repetition intervals.",
      side: "bottom",
      align: "center",
    },
    {
      id: "planner-manzil",
      target: '[data-tour="planner-manzil"]',
      title: "3. Manzil (Cumulative Cycle)",
      body: "A daily slice rotating through everything you have already memorized across your chosen cycle (e.g., 30 days) so nothing you learned is forgotten.",
      side: "bottom",
      align: "center",
    },
    {
      id: "planner-forecast",
      target: '[data-tour="planner-forecast"]',
      title: "Pace Forecast & Key Dates",
      body: "Track when your plan started, your estimated Hifz completion date, and when your current Muraja'ah cycle finishes — plus one-tap audio practice and quick links.",
      side: "left",
      align: "center",
    },
    {
      id: "planner-progress",
      target: '[data-tour="planner-progress-link"]',
      title: "604-Page Progress Grid",
      body: "Open Progress & Grid to inspect all 604 Madani Mushaf pages color-coded by status (New, Learning, Memorized, Weak), filter by Juz, and review retention stats.",
      side: "bottom",
      align: "end",
    },
    {
      id: "planner-settings",
      target: '[data-tour="planner-settings-link"]',
      title: "Pace & Settings",
      body: "Adjust daily line count, custom pace name, study days, Sabqi/Manzil windows, reminder times, preferred reciter, and JSON backups anytime.",
      side: "bottom",
      align: "end",
    },
  ],
};
