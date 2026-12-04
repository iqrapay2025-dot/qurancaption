"use client";

import React, { useEffect, useState, useCallback } from "react";
import Link from "next/link";
import {
  CalendarCheck,
  Sun,
  Flame,
  BookOpen,
  Calendar,
  Bookmark,
  HardDrive,
  Headphones,
  Search,
  Video,
  Check,
  ArrowRight,
  Sunrise,
  Sunset,
  Clock,
  Moon,
  RotateCcw,
  Mail,
} from "lucide-react";
import { SiteHeader } from "@/components/SiteHeader";
import { RamadanBanner } from "@/components/ramadan/RamadanBanner";
import { ContinueCard } from "@/components/quran/ContinueCard";
import { DailyAyahCard } from "@/components/DailyAyahCard";
import { SocialLinks } from "@/components/SocialLinks";
import { TourReplayButton } from "@/components/tour/TourReplayButton";
import { EditorialEyebrow } from "@/components/ui/EditorialPrimitives";
import { REDESIGN_PHOTOS } from "@/components/illustrations/RedesignMedia";
import { useSession, appFetch, type AppUser } from "@/lib/app/client";
import { useWeeklyScheduleTime } from "@/components/useWeeklyScheduleTime";
import { pickDailyKey, parseDailyKey } from "@/lib/daily-ayah";
import { buildEditorLink } from "@/lib/editor-link";
import { getAdhkarByCategory } from "@/lib/adhkar/data";
import {
  getCategoryProgress,
  calculateStreak as calculateAdhkarStreak,
} from "@/lib/adhkar/storage";
import {
  loadPlan,
  loadRecords,
  calculatePlannerStats,
} from "@/lib/planner/storage";
import { generateMushafUnits } from "@/lib/planner/mushaf-grid";
import { generateToday } from "@/lib/planner/scheduler";
import type { DailySchedule, PlannerPlan, PlannerProgressStats } from "@/lib/planner/types";
import {
  getLibrary,
  subscribeLibrary,
  type LibraryState,
} from "@/lib/library/storage";
import {
  getOfflineOverview,
  subscribeOfflineStorage,
  formatBytes,
  type StorageUsageSummary,
} from "@/lib/offline/db";
import {
  getTodayDateKey,
  isFriday,
  getTimeOfDayWindow,
  wasActiveOnLocalDate,
  markDayActive,
  loadTodayCheckin,
  toggleTodayCheckinFlag,
  getDailyStreakSummary,
  clearTodayHabitData,
  type TodayCheckin,
  type DailyStreakSummary,
  type TimeOfDayWindowInfo,
} from "@/lib/today/routine";

const EMPTY_STORAGE: StorageUsageSummary = {
  totalBytes: 0,
  textBytes: 0,
  audioBytes: 0,
  mushafBytes: 0,
  adhkarTextBytes: 0,
  adhkarBytes: 0,
  surahsCount: 0,
  mushafPagesCount: 0,
  adhkarCategoriesCount: 0,
};

const EMPTY_STREAK: DailyStreakSummary = {
  currentStreak: 0,
  bestStreak: 0,
  activeToday: false,
  last7Days: [],
};

function renderWindowIcon(windowType: TimeOfDayWindowInfo["window"]) {
  switch (windowType) {
    case "morning":
      return <Sunrise size={18} className="text-amber-500" aria-hidden="true" />;
    case "afternoon":
      return <Clock size={18} className="text-emerald-600 dark:text-emerald-400" aria-hidden="true" />;
    case "evening":
      return <Sunset size={18} className="text-orange-500" aria-hidden="true" />;
    case "night":
      return <Moon size={18} className="text-indigo-500 dark:text-indigo-300" aria-hidden="true" />;
  }
}

export function TodayHub() {
  const [mounted, setMounted] = useState(false);
  const [formattedDate, setFormattedDate] = useState("");
  const [fridayMode, setFridayMode] = useState(false);
  const [timeWindow, setTimeWindow] = useState<TimeOfDayWindowInfo>(() =>
    getTimeOfDayWindow(new Date(2026, 0, 1, 9, 0))
  );
  const [checkin, setCheckin] = useState<TodayCheckin>({});
  const [streak, setStreak] = useState<DailyStreakSummary>(EMPTY_STREAK);
  const [library, setLibrary] = useState<LibraryState | null>(null);
  const [adhkarProgress, setAdhkarProgress] = useState({
    completed: 0,
    total: 0,
    percentage: 0,
    isFullyCompleted: false,
  });
  const [adhkarStreakDays, setAdhkarStreakDays] = useState(0);
  const [plannerPlan, setPlannerPlan] = useState<PlannerPlan | null>(null);
  const [plannerSchedule, setPlannerSchedule] = useState<DailySchedule | null>(null);
  const [plannerStats, setPlannerStats] = useState<PlannerProgressStats | null>(null);
  const [offlineSummary, setOfflineSummary] = useState<StorageUsageSummary>(EMPTY_STORAGE);
  const [editorHref, setEditorHref] = useState("/#/editor");
  const [quranActiveToday, setQuranActiveToday] = useState(false);
  const [plannerDoneToday, setPlannerDoneToday] = useState(false);
  const session = useSession();
  const [fridayBusy, setFridayBusy] = useState(false);
  const [fridayFeedback, setFridayFeedback] = useState<string | null>(null);
  const fridayTime = useWeeklyScheduleTime("friday");

  const refreshState = useCallback(() => {
    const now = new Date();
    const todayKey = getTodayDateKey(now);
    const windowInfo = getTimeOfDayWindow(now);

    setFormattedDate(
      now.toLocaleDateString(undefined, {
        weekday: "long",
        month: "long",
        day: "numeric",
      })
    );
    setFridayMode(isFriday(now));
    setTimeWindow(windowInfo);

    const parsedDaily = parseDailyKey(pickDailyKey(now));
    if (parsedDaily) {
      setEditorHref(
        buildEditorLink({
          surah: parsedDaily.surah,
          from: parsedDaily.ayah,
          to: parsedDaily.ayah,
        })
      );
    }

    const lib = getLibrary();
    setLibrary(lib);
    const readToday =
      wasActiveOnLocalDate(lib.reading?.timestamp, todayKey) ||
      wasActiveOnLocalDate(lib.listening?.timestamp, todayKey);
    setQuranActiveToday(readToday);

    const items = getAdhkarByCategory(windowInfo.suggestedAdhkar.slug);
    const catProgress = getCategoryProgress(windowInfo.suggestedAdhkar.slug, items);
    setAdhkarProgress(catProgress);
    const aStreak = calculateAdhkarStreak();
    setAdhkarStreakDays(aStreak.currentStreak);

    const plan = loadPlan();
    setPlannerPlan(plan);
    let planActivityToday = false;
    if (plan) {
      const records = loadRecords();
      const units = generateMushafUnits(plan.dailyLessonSize, plan.direction);
      const schedule = generateToday(plan, units, todayKey, records);
      const stats = calculatePlannerStats(plan, units, records, todayKey);
      setPlannerSchedule(schedule);
      setPlannerStats(stats);
      planActivityToday =
        schedule.completedIds.length > 0 ||
        Object.values(records).some((r) => r.history.some((h) => h.date === todayKey));
      setPlannerDoneToday(schedule.allCompleted || planActivityToday);
    } else {
      setPlannerSchedule(null);
      setPlannerStats(null);
      setPlannerDoneToday(false);
    }

    const currentCheckin = loadTodayCheckin(now);
    setCheckin(currentCheckin);

    if (
      readToday ||
      catProgress.completed > 0 ||
      aStreak.todayActive ||
      planActivityToday ||
      currentCheckin.ayahReflected ||
      currentCheckin.kahfRead ||
      currentCheckin.surahMulkRead
    ) {
      markDayActive(now);
    }

    setStreak(getDailyStreakSummary(now));
  }, []);

  const refreshOffline = useCallback(async () => {
    try {
      const overview = await getOfflineOverview();
      setOfflineSummary(overview.storageSummary);
    } catch {}
  }, []);

  useEffect(() => {
    setMounted(true);
    refreshState();
    refreshOffline();

    const unsubLib = subscribeLibrary(() => refreshState());
    const unsubOffline = subscribeOfflineStorage(() => refreshOffline());
    const onFocus = () => {
      refreshState();
      refreshOffline();
    };
    window.addEventListener("focus", onFocus);

    return () => {
      unsubLib();
      unsubOffline();
      window.removeEventListener("focus", onFocus);
    };
  }, [refreshState, refreshOffline]);

  const handleToggleFlag = (flag: keyof TodayCheckin) => {
    const next = toggleTodayCheckinFlag(flag, new Date());
    setCheckin(next);
    setStreak(getDailyStreakSummary(new Date()));
  };

  const handleToggleFridayEmail = async () => {
    if (!session.user) return;
    const next = !session.user.fridayReminderEnabled;
    setFridayBusy(true);
    setFridayFeedback(null);
    const res = await appFetch<{ user: AppUser }>("/api/app/account", {
      method: "PATCH",
      body: { fridayReminderEnabled: next },
    });
    setFridayBusy(false);
    if (!res.ok) {
      setFridayFeedback(res.error);
    } else {
      await session.refresh();
      setFridayFeedback(next ? "Friday reminder enabled." : "Friday reminder turned off.");
    }
  };

  const handleResetHabits = () => {
    if (
      window.confirm(
        "Reset your daily check-in flags and /today consistency streak stored on this device?"
      )
    ) {
      clearTodayHabitData();
      setCheckin({});
      setStreak(getDailyStreakSummary(new Date()));
    }
  };

  const adhkarDoneToday = adhkarProgress.completed > 0;
  const completedHabitsCount =
    Number(Boolean(checkin.ayahReflected)) +
    Number(adhkarDoneToday) +
    Number(quranActiveToday) +
    Number(plannerDoneToday);
  const habitPct = Math.round((completedHabitsCount / 4) * 100);

  const hasContinue = Boolean(library?.reading || library?.listening);
  const bookmarksCount = library?.bookmarks.length ?? 0;

  return (
    <div className="min-h-screen flex flex-col bg-background text-foreground overflow-x-clip">
      <SiteHeader />

      <main className="flex-1 mx-auto w-full max-w-6xl px-3.5 sm:px-6 lg:px-8 py-6 sm:py-10 space-y-5 sm:space-y-6">
        {/* Top Greeting & 7-Day Streak Card */}
        <section className="editorial-arrive relative overflow-hidden rounded-2xl border border-[#263662] bg-[#0c1329] p-4 sm:p-7 text-white shadow-xl">
          <img
            src={REDESIGN_PHOTOS.madinahDawn}
            alt="Masjid an-Nabawi Green Dome in Madinah at sunrise"
            className="pointer-events-none absolute inset-0 h-full w-full object-cover opacity-30"
          />
          <div className="pointer-events-none absolute inset-0 bg-gradient-to-r from-[#0c1329]/95 via-[#0c1329]/82 to-[#0c1329]/55" />
          <div className="relative z-10 flex flex-col lg:flex-row lg:items-center lg:justify-between gap-5 sm:gap-6">
            <div className="space-y-2 min-w-0">
              <EditorialEyebrow darkSurface>DAILY WORSHIP SANCTUARY</EditorialEyebrow>
              <div className="flex flex-wrap items-center gap-2">
                <div className="inline-flex flex-wrap items-center gap-x-1.5 gap-y-0.5 rounded-xl sm:rounded-full bg-[#2ebd6e]/20 px-3 py-1 text-xs font-semibold text-[#4cd68a] max-w-full">
                  <span className="inline-flex items-center gap-1.5 whitespace-nowrap">
                    <CalendarCheck size={13} aria-hidden="true" />
                    <span>Daily Routine</span>
                  </span>
                  {mounted && formattedDate && (
                    <span className="text-[#9aa6c4] font-normal">· {formattedDate}</span>
                  )}
                </div>
                <TourReplayButton tourId="today" label="Take Tour" />
              </div>
              <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight text-white">
                {mounted ? `${timeWindow.greeting}, welcome back` : "Your daily check-in"}
              </h1>
              <p className="text-sm text-[#9aa6c4] max-w-xl">
                One calm place for your daily Ayah, Quran reading, time-of-day Adhkar, and Hifz revision.
              </p>

              {/* Daily habit bar */}
              <div className="pt-2 max-w-md space-y-1.5">
                <div className="flex items-center justify-between text-xs font-medium">
                  <span className="text-[#9aa6c4]">Today&apos;s check-in</span>
                  <span className="text-white font-semibold">
                    {mounted ? `${completedHabitsCount} of 4 completed` : "Loading…"}
                  </span>
                </div>
                <div className="h-2 w-full rounded-full bg-white/10 overflow-hidden">
                  <div
                    className="h-full rounded-full bg-[#2ebd6e] transition-all duration-300"
                    style={{ width: `${mounted ? habitPct : 0}%` }}
                  />
                </div>
              </div>
            </div>

            {/* 7-Day Consistency Streak */}
            <div
              data-tour="today-streak"
              className="rounded-xl border border-[#263662] bg-[#141e3d]/88 backdrop-blur-sm p-3.5 sm:p-5 w-full lg:w-auto lg:min-w-[260px] lg:shrink-0 space-y-3 text-[#eef2fb]"
            >
              <div className="flex flex-wrap items-center justify-between gap-2 sm:gap-4">
                <div className="flex items-center gap-2 min-w-0">
                  <div className="grid size-9 shrink-0 place-items-center rounded-lg bg-amber-500/15 text-amber-600 dark:text-amber-400">
                    <Flame size={18} aria-hidden="true" />
                  </div>
                  <div className="min-w-0">
                    <div className="text-sm font-bold">
                      {mounted ? `${streak.currentStreak}-day streak` : "Streak"}
                    </div>
                    <div className="text-[11px] text-muted-foreground">
                      Best: {mounted ? streak.bestStreak : 0}{" "}
                      {mounted && streak.bestStreak === 1 ? "day" : "days"}
                    </div>
                  </div>
                </div>
                <span
                  className={`rounded-full px-2.5 py-0.5 text-[11px] font-semibold whitespace-nowrap ${
                    mounted && streak.activeToday
                      ? "bg-emerald-500/15 text-emerald-700 dark:text-emerald-300"
                      : "bg-muted text-muted-foreground"
                  }`}
                >
                  {mounted && streak.activeToday ? "Checked in" : "Open today"}
                </span>
              </div>

              <div className="grid grid-cols-7 gap-1 sm:gap-1.5 pt-1">
                {mounted && streak.last7Days.length > 0
                  ? streak.last7Days.map((day) => (
                      <div key={day.dateKey} className="flex flex-col items-center gap-1 min-w-0">
                        <div
                          title={`${day.dateKey}${day.active ? " · Active" : ""}`}
                          className={`grid size-6 sm:size-7 place-items-center rounded-full text-[10px] sm:text-[11px] font-bold transition-colors ${
                            day.active
                              ? "bg-emerald-600 text-white"
                              : day.isToday
                              ? "border-2 border-dashed border-primary/60 text-muted-foreground"
                              : "bg-muted text-muted-foreground"
                          }`}
                        >
                          {day.active ? <Check size={12} aria-hidden="true" /> : day.shortDay[0]}
                        </div>
                        <span
                          className={`text-[10px] ${
                            day.isToday ? "font-bold text-foreground" : "text-muted-foreground"
                          }`}
                        >
                          {day.shortDay}
                        </span>
                      </div>
                    ))
                  : Array.from({ length: 7 }, (_, i) => (
                      <div key={i} className="flex flex-col items-center gap-1 min-w-0">
                        <div className="size-6 sm:size-7 rounded-full bg-muted animate-pulse" />
                        <span className="text-[10px] text-muted-foreground">·</span>
                      </div>
                    ))}
              </div>
            </div>
          </div>
        </section>

        {/* Automatic Ramadan Seasonal Banner (30 days before through Eid) */}
        <RamadanBanner />

        {/* Automatic Friday Sunnah Card (Surah Al-Kahf) */}
        {mounted && fridayMode && (
          <section className="rounded-2xl border border-emerald-500/30 bg-emerald-500/10 p-5 sm:p-6 flex flex-col md:flex-row md:items-center md:justify-between gap-4">
            <div className="space-y-1">
              <div className="inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-emerald-700 dark:text-emerald-300">
                <Sun size={14} aria-hidden="true" />
                It is Friday, the best day of the week · Friday Sunnah
              </div>
              <h2 className="text-lg sm:text-xl font-bold">Surah Al-Kahf &amp; Salawat</h2>
              <p className="text-xs sm:text-sm text-muted-foreground">
                Read Surah Al-Kahf (Surah 18 · starts on Mushaf page 293) and send abundant blessings upon the Prophet (SAW).
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2.5 shrink-0">
              <Link
                href="/quran/18"
                className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 px-3.5 py-2 text-xs font-semibold text-white transition-colors"
              >
                <BookOpen size={14} /> Read Al-Kahf
              </Link>
              <Link
                href="/mushaf/293"
                className="inline-flex items-center gap-1.5 rounded-lg border border-border bg-card hover:bg-muted px-3 py-2 text-xs font-semibold transition-colors"
              >
                Mushaf p. 293
              </Link>
              <Link
                href="/listen?surah=18"
                className="inline-flex items-center gap-1.5 rounded-lg border border-border bg-card hover:bg-muted px-3 py-2 text-xs font-semibold transition-colors"
              >
                <Headphones size={14} /> Listen
              </Link>
              <button
                type="button"
                onClick={() => handleToggleFlag("kahfRead")}
                className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-2 text-xs font-semibold transition-colors ${
                  checkin.kahfRead
                    ? "border-emerald-600 bg-emerald-600 text-white"
                    : "border-emerald-600/40 bg-card text-emerald-700 dark:text-emerald-300 hover:bg-emerald-500/10"
                }`}
              >
                <Check size={14} /> {checkin.kahfRead ? "Al-Kahf Completed" : "Mark Read"}
              </button>
            </div>
          </section>
        )}

        {/* Automatic Night Sunnah Card (Surah Al-Mulk) */}
        {mounted && !fridayMode && timeWindow.window === "night" && (
          <section className="rounded-2xl border border-indigo-500/25 bg-indigo-500/5 p-5 flex flex-col md:flex-row md:items-center md:justify-between gap-4">
            <div className="space-y-1">
              <div className="inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-indigo-600 dark:text-indigo-300">
                <Moon size={14} aria-hidden="true" />
                Evening &amp; Night Sunnah
              </div>
              <h2 className="text-base sm:text-lg font-bold">Surah Al-Mulk before sleep</h2>
              <p className="text-xs sm:text-sm text-muted-foreground">
                Recite Surah Al-Mulk (Surah 67 · Mushaf page 562) and complete your sleep adhkar.
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2.5 shrink-0">
              <Link
                href="/quran/67"
                className="inline-flex items-center gap-1.5 rounded-lg bg-indigo-600 hover:bg-indigo-700 px-3.5 py-2 text-xs font-semibold text-white transition-colors"
              >
                <BookOpen size={14} /> Read Al-Mulk
              </Link>
              <Link
                href="/mushaf/562"
                className="inline-flex items-center gap-1.5 rounded-lg border border-border bg-card hover:bg-muted px-3 py-2 text-xs font-semibold transition-colors"
              >
                Mushaf p. 562
              </Link>
              <button
                type="button"
                onClick={() => handleToggleFlag("surahMulkRead")}
                className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-2 text-xs font-semibold transition-colors ${
                  checkin.surahMulkRead
                    ? "border-indigo-600 bg-indigo-600 text-white"
                    : "border-border bg-card hover:bg-muted"
                }`}
              >
                <Check size={14} /> {checkin.surahMulkRead ? "Completed" : "Mark Read"}
              </button>
            </div>
          </section>
        )}

        {/* Continue Reading / Listening (or Starter Shortcuts) */}
        {mounted && hasContinue ? (
          <ContinueCard />
        ) : (
          <section className="rounded-xl border border-border bg-card p-5 shadow-xs flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
            <div className="space-y-1">
              <h2 className="text-sm font-bold">Start today&apos;s Quran reading</h2>
              <p className="text-xs text-muted-foreground">
                Pick up any surah, open the Madani Mushaf, or listen with a reciter — your place is saved automatically.
              </p>
            </div>
            <div className="flex flex-wrap gap-2 shrink-0">
              <Link
                href="/quran/1"
                className="inline-flex items-center gap-1.5 rounded-lg border border-border bg-background hover:bg-muted px-3 py-2 text-xs font-semibold transition-colors"
              >
                <BookOpen size={14} /> Al-Fatihah
              </Link>
              <Link
                href="/quran/36"
                className="inline-flex items-center gap-1.5 rounded-lg border border-border bg-background hover:bg-muted px-3 py-2 text-xs font-semibold transition-colors"
              >
                Surah Yasin
              </Link>
              <Link
                href="/mushaf/1"
                className="inline-flex items-center gap-1.5 rounded-lg border border-border bg-background hover:bg-muted px-3 py-2 text-xs font-semibold transition-colors"
              >
                Madani Mushaf
              </Link>
              <Link
                href="/listen"
                className="inline-flex items-center gap-1.5 rounded-lg border border-border bg-background hover:bg-muted px-3 py-2 text-xs font-semibold transition-colors"
              >
                <Headphones size={14} /> Listen
              </Link>
            </div>
          </section>
        )}

        {/* 3-Column Daily Routine Grid */}
        <section className="grid gap-5 md:grid-cols-3">
          {/* Card 1: Adhkar for Now */}
          <div
            data-tour="today-adhkar"
            className="min-w-0 rounded-xl border border-border bg-card p-4 sm:p-5 shadow-xs flex flex-col justify-between gap-4"
          >
            <div className="space-y-3">
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold uppercase tracking-wider text-muted-foreground">
                  Adhkar for now
                </span>
                {renderWindowIcon(timeWindow.window)}
              </div>

              <div>
                <h2 className="text-lg font-bold">{timeWindow.suggestedAdhkar.title}</h2>
                <p className="text-xs text-muted-foreground mt-0.5">
                  {timeWindow.suggestedAdhkar.subtitle}
                </p>
              </div>

              <div className="space-y-1.5">
                <div className="flex items-center justify-between text-xs">
                  <span className="text-muted-foreground">
                    {mounted
                      ? `${adhkarProgress.completed}/${adhkarProgress.total} completed today`
                      : "Loading progress…"}
                  </span>
                  {mounted && adhkarStreakDays > 0 && (
                    <span className="font-semibold text-amber-600 dark:text-amber-400">
                      {adhkarStreakDays}d streak
                    </span>
                  )}
                </div>
                <div className="h-2 w-full rounded-full bg-muted overflow-hidden">
                  <div
                    className="h-full rounded-full bg-emerald-600 transition-all duration-300"
                    style={{ width: `${mounted ? adhkarProgress.percentage : 0}%` }}
                  />
                </div>
              </div>

              <div className="flex flex-wrap gap-1.5 pt-1">
                {[
                  { label: "Morning", href: "/adhkar/morning" },
                  { label: "Evening", href: "/adhkar/evening" },
                  { label: "After Salah", href: "/adhkar/after-salah" },
                  { label: "Sleep", href: "/adhkar/sleep" },
                ].map((cat) => (
                  <Link
                    key={cat.href}
                    href={cat.href}
                    className="rounded-md border border-border bg-background hover:bg-muted px-2 py-1 text-[11px] font-medium transition-colors"
                  >
                    {cat.label}
                  </Link>
                ))}
              </div>
            </div>

            <Link
              href={timeWindow.suggestedAdhkar.href}
              className="inline-flex items-center justify-center gap-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 px-4 py-2.5 text-xs font-semibold text-white transition-colors"
            >
              Open {timeWindow.suggestedAdhkar.title} <ArrowRight size={14} />
            </Link>
          </div>

          {/* Card 2: Hifz & Revision Today */}
          <div
            data-tour="today-planner"
            className="min-w-0 rounded-xl border border-border bg-card p-4 sm:p-5 shadow-xs flex flex-col justify-between gap-4"
          >
            <div className="space-y-3">
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold uppercase tracking-wider text-muted-foreground">
                  Hifz &amp; revision
                </span>
                <Calendar size={18} className="text-primary" aria-hidden="true" />
              </div>

              {mounted && plannerPlan && plannerSchedule ? (
                <>
                  <div>
                    <h2 className="text-lg font-bold truncate">{plannerPlan.name || "Your Hifz Plan"}</h2>
                    <p className="text-xs text-muted-foreground mt-0.5">
                      {plannerSchedule.isPaused
                        ? "Plan is currently paused"
                        : plannerSchedule.allCompleted
                        ? "All lessons completed for today!"
                        : plannerSchedule.sabaq
                        ? `Today's Sabaq: ${plannerSchedule.sabaq.label}`
                        : "Revision day schedule"}
                    </p>
                  </div>

                  <div className="grid grid-cols-3 gap-2 text-center">
                    <div className="rounded-lg bg-background border border-border/60 p-2">
                      <div className="text-xs font-bold">
                        {plannerSchedule.sabaq ? `p.${plannerSchedule.sabaq.startPage}` : "—"}
                      </div>
                      <div className="text-[10px] text-muted-foreground">Sabaq</div>
                    </div>
                    <div className="rounded-lg bg-background border border-border/60 p-2">
                      <div className="text-xs font-bold">{plannerSchedule.sabqi.length}</div>
                      <div className="text-[10px] text-muted-foreground">Sabqi</div>
                    </div>
                    <div className="rounded-lg bg-background border border-border/60 p-2">
                      <div className="text-xs font-bold">{plannerSchedule.manzil.length}</div>
                      <div className="text-[10px] text-muted-foreground">Manzil</div>
                    </div>
                  </div>

                  {plannerStats && (
                    <p className="text-xs text-muted-foreground">
                      {plannerStats.pagesMemorized}/{plannerStats.totalPages} pages memorized ·{" "}
                      {plannerStats.currentStreak}d planner streak
                    </p>
                  )}
                </>
              ) : (
                <div>
                  <h2 className="text-lg font-bold">Start a Hifz Routine</h2>
                  <p className="text-xs text-muted-foreground mt-1 leading-relaxed">
                    Build a structured Sabaq, Sabqi, and Manzil schedule aligned with the 604-page Madani Mushaf.
                  </p>
                </div>
              )}
            </div>

            <Link
              href={mounted && plannerPlan ? "/planner" : "/planner/setup"}
              className="inline-flex items-center justify-center gap-1.5 rounded-lg border border-border bg-background hover:bg-muted px-4 py-2.5 text-xs font-semibold transition-colors"
            >
              {mounted && plannerPlan ? "Open Today's Schedule" : "Set Up Hifz Planner"}{" "}
              <ArrowRight size={14} />
            </Link>
          </div>

          {/* Card 3: Library, Offline & Studio */}
          <div className="min-w-0 rounded-xl border border-border bg-card p-4 sm:p-5 shadow-xs flex flex-col justify-between gap-4">
            <div className="space-y-3">
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold uppercase tracking-wider text-muted-foreground">
                  Library &amp; tools
                </span>
                <HardDrive size={18} className="text-emerald-600 dark:text-emerald-400" aria-hidden="true" />
              </div>

              <div>
                <h2 className="text-lg font-bold">Saved &amp; offline ready</h2>
                <p className="text-xs text-muted-foreground mt-0.5">
                  Access your bookmarks, downloaded Surahs, or open Caption Studio directly.
                </p>
              </div>

              <div className="space-y-2 text-xs">
                <Link
                  href="/quran/bookmarks"
                  className="flex items-center justify-between gap-2 rounded-lg border border-border/70 bg-background px-3 py-2 hover:bg-muted transition-colors"
                >
                  <span className="inline-flex items-center gap-2 font-medium">
                    <Bookmark size={14} className="text-primary shrink-0" /> Saved Bookmarks
                  </span>
                  <span className="font-bold tabular-nums shrink-0">
                    {mounted ? bookmarksCount : "·"}
                  </span>
                </Link>

                <Link
                  href="/offline"
                  className="flex flex-wrap items-center justify-between gap-x-2 gap-y-1 rounded-lg border border-border/70 bg-background px-3 py-2 hover:bg-muted transition-colors"
                >
                  <span className="inline-flex items-center gap-2 font-medium shrink-0">
                    <HardDrive size={14} className="text-emerald-600 dark:text-emerald-400 shrink-0" /> Offline Library
                  </span>
                  <span className="text-[11px] sm:text-xs text-muted-foreground font-medium">
                    {mounted
                      ? `${offlineSummary.surahsCount} surahs · ${offlineSummary.mushafPagesCount} pp (${formatBytes(offlineSummary.totalBytes)})`
                      : "·"}
                  </span>
                </Link>

                <Link
                  href="/quran/search"
                  className="flex items-center justify-between gap-2 rounded-lg border border-border/70 bg-background px-3 py-2 hover:bg-muted transition-colors"
                >
                  <span className="inline-flex items-center gap-2 font-medium">
                    <Search size={14} className="text-muted-foreground shrink-0" /> Search the Quran
                  </span>
                  <ArrowRight size={13} className="text-muted-foreground shrink-0" />
                </Link>
              </div>
            </div>

            <Link
              href={editorHref}
              className="inline-flex items-center justify-center gap-1.5 rounded-lg border border-border bg-background hover:bg-muted px-4 py-2.5 text-xs font-semibold transition-colors"
            >
              <Video size={14} /> Open Today&apos;s Ayah in Studio
            </Link>
          </div>
        </section>

        {/* Ayah of the Day Section */}
        <section data-tour="today-ayah" className="space-y-3 min-w-0">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h2 className="text-lg font-bold tracking-tight">Reflect on today&apos;s Ayah</h2>
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => handleToggleFlag("ayahReflected")}
                className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-semibold transition-colors ${
                  mounted && checkin.ayahReflected
                    ? "border-emerald-600 bg-emerald-600 text-white"
                    : "border-border bg-card hover:bg-muted"
                }`}
              >
                <Check size={14} />{" "}
                {mounted && checkin.ayahReflected ? "Reflected Today" : "Mark Reflected"}
              </button>
              <Link
                href={editorHref}
                className="inline-flex items-center gap-1.5 rounded-lg border border-border bg-card hover:bg-muted px-3 py-1.5 text-xs font-semibold transition-colors"
              >
                <Video size={14} /> Create Reel in Studio
              </Link>
            </div>
          </div>

          <DailyAyahCard />
        </section>

        {/* Opt-in Friday Email Reminder Bar */}
        <section
          data-tour="today-friday-email"
          className="rounded-xl border border-border bg-card p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4"
        >
          <div className="flex items-start gap-3 min-w-0 flex-1">
            <div className="grid size-9 shrink-0 place-items-center rounded-lg bg-emerald-500/10 text-emerald-700 dark:text-emerald-300">
              <Mail size={17} aria-hidden="true" />
            </div>
            <div className="min-w-0">
              <h2 className="text-sm font-bold">Friday Surah Al-Kahf Reminder Email</h2>
              <p className="text-xs text-muted-foreground mt-0.5">
                {mounted && session.user
                  ? session.user.fridayReminderEnabled
                    ? `Subscribed · Sent every ${fridayTime}.`
                    : "Opt in for a gentle weekly email with Surah Al-Kahf links and an Ayah of the Day."
                  : "Get a gentle weekly Friday email with Surah Al-Kahf links and an Ayah of the Day."}
              </p>
              {mounted && session.user && session.user.emailVerified === false && (
                <p className="text-xs text-amber-600 dark:text-amber-400 mt-1">
                  Verify your email address first so we can deliver your Friday reminder.
                </p>
              )}
              {fridayFeedback && (
                <p className="text-xs text-emerald-700 dark:text-emerald-300 mt-1">{fridayFeedback}</p>
              )}
            </div>
          </div>

          <div className="w-full sm:w-auto shrink-0">
            {mounted && session.user ? (
              <button
                type="button"
                disabled={fridayBusy}
                onClick={handleToggleFridayEmail}
                className={`w-full sm:w-auto justify-center rounded-lg px-4 py-2 text-xs font-semibold text-white transition-colors disabled:opacity-60 cursor-pointer ${
                  session.user.fridayReminderEnabled
                    ? "bg-red-600 hover:bg-red-700"
                    : "bg-emerald-600 hover:bg-emerald-700"
                }`}
              >
                {fridayBusy
                  ? "Saving…"
                  : session.user.fridayReminderEnabled
                  ? "Unsubscribe"
                  : "Subscribe"}
              </button>
            ) : (
              <Link
                href="/#/settings"
                className="w-full sm:w-auto justify-center inline-flex items-center gap-1.5 rounded-lg border border-border bg-background hover:bg-muted px-4 py-2 text-xs font-semibold transition-colors"
              >
                Sign in to opt in <ArrowRight size={13} />
              </Link>
            )}
          </div>
        </section>

        {/* Privacy & Device-Only Note */}
        <footer className="pt-4 pb-16 sm:pb-6 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 text-xs text-muted-foreground border-t border-border/60">
          <p>
            Your daily check-ins and streaks are saved privately in your browser on this device.
          </p>
          <div className="flex flex-wrap items-center justify-between sm:justify-end gap-3">
            <button
              type="button"
              onClick={handleResetHabits}
              className="inline-flex items-center gap-1.5 text-xs text-muted-foreground hover:text-foreground transition-colors"
            >
              <RotateCcw size={12} /> Reset daily check-in &amp; streak
            </button>
            <SocialLinks className="justify-start sm:justify-end" />
          </div>
        </footer>
      </main>
    </div>
  );
}
